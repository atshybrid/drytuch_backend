import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  CafeOrderStatus,
  CafeOrderType,
  CafePaymentMethod,
  CafeVoiceCartSessionStatus,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { CafeCashService } from './cafe-cash.service';
import { CafeOrderService } from './cafe-order.service';
import { CafeVoiceFinalizeDto, CafeVoiceSettleDto } from './dto/cafe-voice-finalize.dto';
import { repriceVoiceDraftLines, toCreateOrderDto } from './cafe-voice-reprice.util';

export type CafeVoiceFinalizeResponse = {
  sessionId: string;
  orderId: string;
  orderNo: string;
  tokenNo: string | null;
  orderType: CafeOrderType;
  status: CafeOrderStatus;
  subtotal: number;
  tax: number;
  total: number;
  lines: Array<{
    menuItemId: string;
    itemName: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;
  kots: Array<{ id: string; kotNo: string; station: string }>;
  idempotentReplay?: boolean;
  paymentRequired: boolean;
};

@Injectable()
export class CafeVoiceCheckoutService {
  private readonly logger = new Logger(CafeVoiceCheckoutService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly orders: CafeOrderService,
    private readonly cash: CafeCashService,
  ) {}

  async finalize(
    tenantId: string,
    userId: string,
    sessionId: string,
    dto: CafeVoiceFinalizeDto,
  ): Promise<CafeVoiceFinalizeResponse> {
    const started = Date.now();
    await this.cash.assertCounterOpen(tenantId, userId);

    const existingReceipt = await this.prisma.cafeVoiceFinalizeReceipt.findFirst({
      where: {
        sessionId,
        tenantId,
        finalizeCommandId: dto.finalizeCommandId,
      },
    });
    if (existingReceipt) {
      const cached = existingReceipt.responseJson as CafeVoiceFinalizeResponse;
      return { ...cached, idempotentReplay: true };
    }

    const session = await this.prisma.cafeVoiceCartSession.findFirst({
      where: { id: sessionId, tenantId },
      include: { lines: true, finalize: true },
    });
    if (!session) throw new NotFoundException('Voice cart session not found');
    if (session.userId !== userId) throw new ForbiddenException('Not your voice cart session');

    if (session.orderId) {
      return this.buildFinalizeResponseFromOrder(
        sessionId,
        session.orderId,
        tenantId,
        true,
      );
    }

    if (session.status !== CafeVoiceCartSessionStatus.ACTIVE) {
      throw new BadRequestException('Voice cart session is not active');
    }

    const menuIds = session.lines.map((l) => l.menuItemId);
    const menuItems = await this.prisma.cafeMenuItem.findMany({
      where: { tenantId, id: { in: menuIds }, deletedAt: null },
    });

    const { repricedLines } = repriceVoiceDraftLines(
      session.lines.map((l) => ({
        menuItemId: l.menuItemId,
        quantity: Number(l.quantity),
      })),
      menuItems,
    );

    const createDto = toCreateOrderDto(dto.orderType, repricedLines, {
      tableId: dto.tableId,
      deliveryLocationId: dto.deliveryLocationId,
      customerName: dto.customerName,
      deliveryNote: dto.deliveryNote ?? dto.customerPhone,
    });

    const created = await this.orders.createOrder(tenantId, createDto, userId);
    const order = created.order;

    const claimed = await this.prisma.cafeVoiceCartSession.updateMany({
      where: {
        id: sessionId,
        tenantId,
        userId,
        orderId: null,
        status: CafeVoiceCartSessionStatus.ACTIVE,
      },
      data: {
        orderId: order.id,
        status: CafeVoiceCartSessionStatus.FINALIZED,
        finalizedAt: new Date(),
        version: { increment: 1 },
      },
    });

    if (claimed.count === 0) {
      await this.prisma.cafeOrder.update({
        where: { id: order.id },
        data: { status: CafeOrderStatus.CANCELLED },
      });
      const existing = await this.prisma.cafeVoiceCartSession.findFirst({
        where: { id: sessionId, tenantId },
      });
      if (existing?.orderId) {
        return this.buildFinalizeResponseFromOrder(sessionId, existing.orderId, tenantId, true);
      }
      throw new BadRequestException('Could not finalize voice session');
    }

    const response = await this.buildFinalizeResponseFromOrder(
      sessionId,
      order.id,
      tenantId,
      false,
      created.kots,
    );

    try {
      await this.prisma.cafeVoiceFinalizeReceipt.create({
        data: {
          tenantId,
          sessionId,
          finalizeCommandId: dto.finalizeCommandId,
          orderId: order.id,
          responseJson: response as unknown as Prisma.InputJsonValue,
        },
      });
    } catch (e) {
      this.logger.warn(`Finalize receipt insert: ${String(e)}`);
    }

    this.logger.log(
      JSON.stringify({
        event: 'cafe_voice_finalize',
        sessionId,
        finalizeCommandId: dto.finalizeCommandId,
        tenantId,
        operatorUserId: userId,
        orderId: order.id,
        durationMs: Date.now() - started,
        result: 'ok',
      }),
    );

    return response;
  }

  async settleSession(
    tenantId: string,
    userId: string,
    sessionId: string,
    dto: CafeVoiceSettleDto,
  ) {
    const session = await this.prisma.cafeVoiceCartSession.findFirst({
      where: { id: sessionId, tenantId },
    });
    if (!session) throw new NotFoundException('Voice cart session not found');
    if (session.userId !== userId) throw new ForbiddenException('Not your voice cart session');
    if (!session.orderId) {
      throw new BadRequestException('Voice session has no order — finalize first');
    }

    const method = dto.method as CafePaymentMethod;
    if (!Object.values(CafePaymentMethod).includes(method)) {
      throw new BadRequestException('Invalid payment method');
    }
    if (method === CafePaymentMethod.MIXED) {
      throw new BadRequestException('Mixed payment is not supported');
    }

    const started = Date.now();
    const result = await this.orders.settleOrder(
      tenantId,
      session.orderId,
      {
        method,
        reference: dto.reference,
        settleCommandId: dto.settleCommandId,
      },
      userId,
    );
    this.logger.log(
      JSON.stringify({
        event: 'cafe_voice_settle',
        sessionId,
        settleCommandId: dto.settleCommandId,
        tenantId,
        operatorUserId: userId,
        orderId: session.orderId,
        durationMs: Date.now() - started,
        result: 'ok',
        idempotentReplay: Boolean((result as { idempotentReplay?: boolean }).idempotentReplay),
      }),
    );
    return result;
  }

  private async buildFinalizeResponseFromOrder(
    sessionId: string,
    orderId: string,
    tenantId: string,
    idempotentReplay: boolean,
    kotsFromCreate?: Array<{ id: string; kotNo: string; station: string }>,
  ): Promise<CafeVoiceFinalizeResponse> {
    const order = await this.prisma.cafeOrder.findFirst({
      where: { id: orderId, tenantId },
      include: { lines: true },
    });
    if (!order) throw new NotFoundException('Order not found');

    let kots = kotsFromCreate;
    if (!kots?.length) {
      const rows = await this.prisma.cafeKot.findMany({
        where: { orderId, tenantId },
        select: { id: true, kotNo: true, station: true },
      });
      kots = rows;
    }

    const bill = await this.prisma.cafeBill.findUnique({ where: { orderId } });

    return {
      sessionId,
      orderId: order.id,
      orderNo: order.orderNo,
      tokenNo: order.tokenNo,
      orderType: order.orderType,
      status: order.status,
      subtotal: Number(order.subtotal),
      tax: Number(order.taxAmount),
      total: Number(order.total),
      lines: order.lines.map((l) => ({
        menuItemId: l.menuItemId,
        itemName: l.itemName,
        quantity: Number(l.quantity),
        unitPrice: Number(l.unitPrice),
        lineTotal: Number(l.lineTotal),
      })),
      kots: kots ?? [],
      idempotentReplay,
      paymentRequired: order.status !== CafeOrderStatus.BILLED && !bill,
    };
  }
}
