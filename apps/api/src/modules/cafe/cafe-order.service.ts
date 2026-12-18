import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CafeDeliveryStatus,
  CafeKotStatus,
  CafeOrderStatus,
  CafeOrderType,
  CafePaymentMethod,
  CafePrintStyle,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  CreateCafeOrderDto,
  SettleCafeOrderDto,
} from './dto/cafe.dto';
import { validatePassOrderLines } from './cafe-pass-rules.util';
import { buildCafeKotPrintHtml } from './cafe-kot-print.util';
import { CafeTvGateway } from './cafe-tv.gateway';
import { CafePrintService } from './cafe-print.service';
import { CafeCashService } from './cafe-cash.service';
import { cafeTodayLiveOrderWhere } from './cafe-ist.util';
import {
  aggregateOrderKitchen,
  kotStatusFromItems,
  markKotItemsReadyInList,
  parseKotItems,
  serializeKotItems,
} from './cafe-kot-items.util';
import { computeCafeOrderLine, round2 } from './cafe-order-pricing.util';

function todayDate() {
  return new Date().toISOString().slice(0, 10);
}

function shouldAutoPrintKot(printStyle: CafePrintStyle, autoPrintKot: boolean) {
  if (printStyle === CafePrintStyle.TOKEN_BILL_ONLY || printStyle === CafePrintStyle.MANUAL_KOT) {
    return false;
  }
  return autoPrintKot;
}

@Injectable()
export class CafeOrderService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tvGateway: CafeTvGateway,
    private readonly printService: CafePrintService,
    private readonly cash: CafeCashService,
  ) {}

  private notifyTv(tenantId: string) {
    void this.tvGateway.broadcastTenant(tenantId).catch(() => undefined);
  }

  async nextTokenNo(tenantId: string, prefix = 'T') {
    const d = new Date(todayDate());
    const counter = await this.prisma.cafeTokenCounter.upsert({
      where: { tenantId_counterDate: { tenantId, counterDate: d } },
      create: { tenantId, counterDate: d, lastNumber: 1 },
      update: { lastNumber: { increment: 1 } },
    });
    return `${prefix}-${String(counter.lastNumber).padStart(3, '0')}`;
  }

  async nextOrderNo(tenantId: string) {
    const count = await this.prisma.cafeOrder.count({ where: { tenantId } });
    const day = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    return `CO-${day}-${String(count + 1).padStart(4, '0')}`;
  }

  async nextKotNo(tenantId: string) {
    const count = await this.prisma.cafeKot.count({ where: { tenantId } });
    const day = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    return `KOT-${day}-${String(count + 1).padStart(4, '0')}`;
  }

  async nextBillNo(tenantId: string) {
    const count = await this.prisma.cafeBill.count({ where: { tenantId } });
    const day = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    return `CB-${day}-${String(count + 1).padStart(4, '0')}`;
  }

  async createOrder(tenantId: string, dto: CreateCafeOrderDto, operatorUserId: string) {
    const settings = await this.prisma.cafeSettings.findUnique({
      where: { tenantId },
    });
    if (!settings) throw new NotFoundException('Cafe settings not found');

    await this.cash.assertCounterOpen(tenantId, operatorUserId);

    if (!dto.lines?.length) {
      throw new BadRequestException('Add at least one item');
    }

    const itemIds = dto.lines.map((l) => l.menuItemId);
    const items = await this.prisma.cafeMenuItem.findMany({
      where: { tenantId, id: { in: itemIds }, isActive: true, deletedAt: null },
      include: { category: true },
    });
    const itemMap = new Map(items.map((i) => [i.id, i]));
    if (items.length !== itemIds.length) {
      throw new BadRequestException('Invalid menu item');
    }

    let passRedemption: { passId: string; itemsJson: unknown } | null = null;
    if (dto.orderType === CafeOrderType.PASS) {
      if (!dto.passId) throw new BadRequestException('Pass required');
      const pass = await this.prisma.cafeCustomerPass.findFirst({
        where: {
          id: dto.passId,
          tenantId,
          isActive: true,
          validFrom: { lte: new Date() },
          validTo: { gte: new Date() },
        },
        include: { plan: true, customer: true },
      });
      if (!pass) throw new BadRequestException('Pass not valid');
      if (settings.passOtpRequired) {
        if (!dto.passOtp || dto.passOtp !== pass.dailyOtp) {
          throw new BadRequestException('Invalid pass OTP');
        }
      }
      const existing = await this.prisma.cafePassRedemption.findFirst({
        where: { passId: pass.id, redeemDate: new Date(todayDate()) },
      });
      if (existing) throw new BadRequestException('Pass already used today');

      try {
        validatePassOrderLines(
          dto.lines.map((l) => ({ menuItemId: l.menuItemId, quantity: Number(l.quantity) })),
          items.map((i) => ({
            id: i.id,
            name: i.name,
            passGroup: i.passGroup,
            mealSize: i.mealSize,
            category: i.category,
          })),
          pass.plan.rulesJson,
          pass.plan.name,
        );
      } catch (err) {
        throw new BadRequestException(err instanceof Error ? err.message : 'Pass rule violation');
      }

      for (const line of dto.lines) {
        const item = items.find((i) => i.id === line.menuItemId);
        if (!item?.passEligible) {
          throw new BadRequestException(`${item?.name ?? 'Item'} not pass-eligible`);
        }
      }

      passRedemption = {
        passId: pass.id,
        itemsJson: dto.lines.map((l) => ({
          menuItemId: l.menuItemId,
          qty: l.quantity,
        })),
      };
    }

    if (dto.orderType === CafeOrderType.CREDIT && dto.customerId) {
      const customer = await this.prisma.cafeCustomer.findFirst({
        where: { id: dto.customerId, tenantId, isActive: true },
      });
      if (!customer) throw new BadRequestException('Customer not found');
    }

    if (dto.orderType === CafeOrderType.TABLE) {
      if (!dto.tableId) throw new BadRequestException('Table required');
      const table = await this.prisma.cafeTable.findFirst({
        where: { id: dto.tableId, tenantId, isActive: true },
      });
      if (!table) throw new BadRequestException('Table not found');
    }

    let deliveryStatus: CafeDeliveryStatus = CafeDeliveryStatus.NONE;
    if (dto.orderType === CafeOrderType.DELIVERY) {
      if (!settings.deliveryEnabled) throw new BadRequestException('Delivery not enabled');
      if (!dto.customerName?.trim()) throw new BadRequestException('Customer name required');
      if (!dto.deliveryLocationId && !dto.deliveryNote?.trim()) {
        throw new BadRequestException('Delivery location or note required');
      }
      if (dto.deliveryLocationId) {
        const loc = await this.prisma.cafeDeliveryLocation.findFirst({
          where: { id: dto.deliveryLocationId, tenantId, isActive: true },
        });
        if (!loc) throw new BadRequestException('Delivery location not found');
      }
      deliveryStatus = CafeDeliveryStatus.PENDING;
    }

    let subtotal = 0;
    let taxAmount = 0;
    const lineData: Prisma.CafeOrderLineCreateWithoutOrderInput[] = [];

    for (const line of dto.lines) {
      const item = itemMap.get(line.menuItemId)!;
      const isPassItem = dto.orderType === CafeOrderType.PASS;
      const computed = computeCafeOrderLine(item, Number(line.quantity), { isPassItem });
      subtotal += computed.lineSubtotal;
      taxAmount += computed.taxAmount;
      lineData.push({
        menuItem: { connect: { id: item.id } },
        itemName: item.name,
        quantity: line.quantity,
        unitPrice: computed.unitPrice,
        gstPercent: item.gstPercent,
        lineTotal: computed.lineTotal,
        notes: line.notes,
        isPassItem,
      });
    }

    const total = round2(subtotal + taxAmount);
    const orderNo = await this.nextOrderNo(tenantId);
    let tokenNo: string | null = null;
    const wantsToken =
      dto.orderType === CafeOrderType.TOKEN ||
      dto.orderType === CafeOrderType.PASS ||
      dto.orderType === CafeOrderType.DELIVERY ||
      settings.billingMode === 'BOTH' ||
      (settings.billingMode === 'TOKEN' && dto.orderType !== CafeOrderType.TABLE);
    if (wantsToken && dto.orderType !== CafeOrderType.TABLE) {
      tokenNo = await this.nextTokenNo(tenantId, settings.tokenPrefix);
    }
    if (dto.orderType === CafeOrderType.TABLE && settings.billingMode === 'BOTH') {
      tokenNo = await this.nextTokenNo(tenantId, settings.tokenPrefix);
    }

    const order = await this.prisma.cafeOrder.create({
      data: {
        tenantId,
        orderNo,
        tokenNo,
        orderType: dto.orderType,
        status: CafeOrderStatus.OPEN,
        tableId: dto.tableId,
        customerId: dto.customerId,
        passId: dto.passId,
        customerName: dto.customerName,
        deliveryNote: dto.deliveryNote,
        deliveryLocationId: dto.deliveryLocationId,
        deliveryStatus,
        subtotal,
        taxAmount,
        total,
        notes: dto.notes,
        lines: { create: lineData },
      },
      include: { lines: true, table: true },
    });

    if (passRedemption) {
      await this.prisma.cafePassRedemption.create({
        data: {
          tenantId,
          passId: passRedemption.passId,
          orderId: order.id,
          redeemDate: new Date(todayDate()),
          itemsJson: passRedemption.itemsJson as Prisma.InputJsonValue,
          otpUsed: dto.passOtp,
        },
      });
    }

    let kots: Awaited<ReturnType<CafeOrderService['sendKot']>> = [];
    if (settings.autoKotOnOrder) {
      kots = await this.sendKot(tenantId, order.id);
    }

    const printOutcome = await this.printService.printOrder(settings, order, kots, {
      autoPrintKot: shouldAutoPrintKot(settings.printStyle, settings.autoPrintKot),
    });

    this.notifyTv(tenantId);
    return {
      order,
      kots,
      tokenNo: order.tokenNo,
      ...printOutcome,
    };
  }

  async sendKot(tenantId: string, orderId: string) {
    const order = await this.prisma.cafeOrder.findFirst({
      where: { id: orderId, tenantId },
      include: { lines: true },
    });
    if (!order) throw new NotFoundException('Order not found');

    const existingKots = await this.prisma.cafeKot.findMany({
      where: { tenantId, orderId: order.id },
      orderBy: { createdAt: 'asc' },
    });
    if (existingKots.length > 0) {
      return existingKots;
    }

    const imageByMenuId = new Map<string, string | null>();
    const byStation = new Map<string, typeof order.lines>();
    for (const line of order.lines) {
      const item = await this.prisma.cafeMenuItem.findUnique({
        where: { id: line.menuItemId },
      });
      imageByMenuId.set(line.menuItemId, item?.imageUrl ?? null);
      const station = item?.kotStation ?? 'KITCHEN';
      if (!byStation.has(station)) byStation.set(station, []);
      byStation.get(station)!.push(line);
    }

    const kots = [];
    for (const [station, lines] of byStation) {
      const kotNo = await this.nextKotNo(tenantId);
      const kot = await this.prisma.cafeKot.create({
        data: {
          tenantId,
          orderId: order.id,
          kotNo,
          station,
          status: CafeKotStatus.PENDING,
          itemsJson: lines.map((l) => ({
            name: l.itemName,
            qty: Number(l.quantity),
            notes: l.notes,
            menuItemId: l.menuItemId,
            imageUrl: imageByMenuId.get(l.menuItemId) ?? null,
          })),
        },
      });
      kots.push(kot);
    }

    await this.prisma.cafeOrder.update({
      where: { id: order.id },
      data: { status: CafeOrderStatus.KOT_SENT },
    });

    this.notifyTv(tenantId);
    return kots;
  }

  async listKots(tenantId: string, status?: CafeKotStatus) {
    const kots = await this.prisma.cafeKot.findMany({
      where: {
        tenantId,
        ...(status ? { status } : {}),
        createdAt: { gte: new Date(todayDate()) },
      },
      include: {
        order: {
          select: {
            tokenNo: true,
            orderNo: true,
            orderType: true,
            tableId: true,
            billedAt: true,
            status: true,
            customerName: true,
            table: { select: { tableNo: true } },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
    return { kots };
  }

  async updateKotStatus(tenantId: string, kotId: string, status: CafeKotStatus) {
    const kot = await this.prisma.cafeKot.findFirst({
      where: { id: kotId, tenantId },
    });
    if (!kot) throw new NotFoundException('KOT not found');

    const allItemsReadyJson: Prisma.InputJsonValue | undefined =
      status === CafeKotStatus.READY
        ? (serializeKotItems(
            markKotItemsReadyInList(parseKotItems(kot.itemsJson), [], true),
          ) as Prisma.InputJsonValue)
        : undefined;

    const updated = await this.prisma.cafeKot.update({
      where: { id: kotId },
      data: {
        status,
        ...(allItemsReadyJson != null ? { itemsJson: allItemsReadyJson } : {}),
        printCount: status === CafeKotStatus.PRINTED ? { increment: 1 } : undefined,
        printedAt: status === CafeKotStatus.PRINTED ? new Date() : undefined,
      },
    });

    if (
      status === CafeKotStatus.READY ||
      status === CafeKotStatus.PREPARING ||
      status === CafeKotStatus.SERVED
    ) {
      await this.syncOrderKitchenState(tenantId, kot.orderId);
    }
    this.notifyTv(tenantId);
    return updated;
  }

  async markKotItemsReady(
    tenantId: string,
    kotId: string,
    body: { indexes?: number[]; all?: boolean },
  ) {
    const kot = await this.prisma.cafeKot.findFirst({
      where: { id: kotId, tenantId },
      include: { order: { select: { tokenNo: true } } },
    });
    if (!kot) throw new NotFoundException('KOT not found');
    const indexes = Array.isArray(body.indexes)
      ? body.indexes.filter((n) => Number.isInteger(n) && n >= 0)
      : [];
    if (!body.all && indexes.length === 0) {
      throw new BadRequestException('Pass item indexes or all: true');
    }

    const items = markKotItemsReadyInList(
      parseKotItems(kot.itemsJson),
      indexes,
      Boolean(body.all),
    );
    const nextStatus = kotStatusFromItems(items, kot.status);
    const updated = await this.prisma.cafeKot.update({
      where: { id: kotId },
      data: {
        itemsJson: serializeKotItems(items) as Prisma.InputJsonValue,
        status: nextStatus,
      },
    });

    const kitchen = await this.syncOrderKitchenState(tenantId, kot.orderId);
    this.notifyTv(tenantId);

    return {
      kot: updated,
      tokenNo: kot.order?.tokenNo ?? null,
      orderKitchenComplete: kitchen.orderKitchenComplete,
      readyLines: kitchen.readyLines,
      pendingLines: kitchen.pendingLines,
    };
  }

  private async syncOrderKitchenState(tenantId: string, orderId: string) {
    const order = await this.prisma.cafeOrder.findFirst({
      where: { id: orderId, tenantId },
      include: { kots: true },
    });
    if (!order) throw new NotFoundException('Order not found');

    const kitchen = aggregateOrderKitchen(order.kots);

    let orderStatus = order.status;
    if (kitchen.orderKitchenComplete) {
      orderStatus = CafeOrderStatus.READY;
    } else if (
      kitchen.anyItemReady ||
      order.kots.some((k) => k.status === CafeKotStatus.PREPARING)
    ) {
      orderStatus = CafeOrderStatus.PREPARING;
    }

    const readyAt =
      kitchen.orderKitchenComplete && !order.readyAt ? new Date() : order.readyAt;

    await this.prisma.cafeOrder.update({
      where: { id: orderId },
      data: {
        status: orderStatus,
        readyAt,
      },
    });

    for (const kot of order.kots) {
      const items = parseKotItems(kot.itemsJson);
      if (items.length === 0) continue;
      const derived = kotStatusFromItems(items, kot.status);
      if (derived !== kot.status && kot.status !== CafeKotStatus.SERVED) {
        await this.prisma.cafeKot.update({
          where: { id: kot.id },
          data: { status: derived },
        });
      }
    }

    return kitchen;
  }

  async kotPrintHtml(tenantId: string, kotId: string) {
    const kot = await this.prisma.cafeKot.findFirst({
      where: { id: kotId, tenantId },
      include: {
        order: { include: { table: true } },
      },
    });
    if (!kot) throw new NotFoundException('KOT not found');
    const settings = await this.prisma.cafeSettings.findUnique({ where: { tenantId } });
    const html = buildCafeKotPrintHtml({
      cafeName: settings?.cafeName ?? 'Cafe',
      kotNo: kot.kotNo,
      tokenNo: kot.order.tokenNo,
      tableNo: kot.order.table?.tableNo,
      station: kot.station,
      items: kot.itemsJson as Array<{ name: string; qty: number; notes?: string }>,
      createdAt: kot.createdAt.toISOString(),
    });
    await this.updateKotStatus(tenantId, kotId, CafeKotStatus.PRINTED);
    return { html };
  }

  private async findSettleReceipt(orderId: string, settleCommandId: string) {
    return this.prisma.cafeOrderSettleReceipt.findUnique({
      where: {
        orderId_settleCommandId: { orderId, settleCommandId },
      },
    });
  }

  private async storeSettleReceipt(
    tenantId: string,
    orderId: string,
    settleCommandId: string,
    response: Record<string, unknown>,
  ) {
    try {
      await this.prisma.cafeOrderSettleReceipt.create({
        data: {
          tenantId,
          orderId,
          settleCommandId,
          responseJson: response as Prisma.InputJsonValue,
        },
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        return;
      }
      throw e;
    }
  }

  private async loadBilledSettleResponse(
    tenantId: string,
    orderId: string,
    order: { id: string; tokenNo: string | null },
    settleCommandId?: string,
  ) {
    const bill = await this.prisma.cafeBill.findUnique({
      where: { orderId },
      include: { payments: true },
    });
    if (!bill) {
      throw new BadRequestException('Order billed but bill record missing');
    }
    const response = {
      bill,
      orderId: order.id,
      tokenNo: order.tokenNo,
    };
    if (settleCommandId) {
      await this.storeSettleReceipt(tenantId, orderId, settleCommandId, response);
    }
    return { ...response, idempotentReplay: true as const };
  }

  async settleOrder(
    tenantId: string,
    orderId: string,
    dto: SettleCafeOrderDto,
    operatorUserId: string,
  ) {
    const counterSession = await this.cash.assertCounterOpen(tenantId, operatorUserId);

    if (dto.settleCommandId) {
      const cached = await this.findSettleReceipt(orderId, dto.settleCommandId);
      if (cached) {
        return {
          ...(cached.responseJson as Record<string, unknown>),
          idempotentReplay: true as const,
        };
      }
    }

    const order = await this.prisma.cafeOrder.findFirst({
      where: { id: orderId, tenantId },
      include: { lines: true, table: true, customer: true },
    });
    if (!order) throw new NotFoundException('Order not found');

    if (order.status === CafeOrderStatus.BILLED) {
      if (dto.settleCommandId) {
        return this.loadBilledSettleResponse(tenantId, orderId, order, dto.settleCommandId);
      }
      throw new BadRequestException('Already billed');
    }

    const amount = dto.amount ?? Number(order.total);
    if (dto.method === CafePaymentMethod.CREDIT && order.customerId) {
      const customer = await this.prisma.cafeCustomer.findUnique({
        where: { id: order.customerId },
      });
      if (!customer) throw new BadRequestException('Customer not found');
      const newUsed = round2(Number(customer.creditUsed) + amount);
      if (newUsed > Number(customer.creditLimit)) {
        throw new BadRequestException('Credit limit exceeded');
      }
      await this.prisma.cafeCustomer.update({
        where: { id: customer.id },
        data: { creditUsed: newUsed },
      });
    }

    const billNo = await this.nextBillNo(tenantId);
    let bill;
    try {
      bill = await this.prisma.cafeBill.create({
        data: {
          tenantId,
          orderId: order.id,
          billNo,
          subtotal: order.subtotal,
          taxAmount: order.taxAmount,
          total: order.total,
          payMethod: dto.method,
          amountPaid: amount,
          billedByUserId: operatorUserId,
          cashSessionId: String(counterSession.id),
          payments: {
            create: {
              tenantId,
              amount,
              method: dto.method,
              reference:
                dto.reference ??
                (dto.method === CafePaymentMethod.CREDIT ? billNo : undefined),
              paidAt: new Date(),
            },
          },
        },
        include: { payments: true },
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        const refreshed = await this.prisma.cafeOrder.findFirst({
          where: { id: orderId, tenantId },
        });
        if (refreshed?.status === CafeOrderStatus.BILLED) {
          return this.loadBilledSettleResponse(tenantId, orderId, refreshed, dto.settleCommandId);
        }
      }
      throw e;
    }

    if (dto.method === CafePaymentMethod.CASH) {
      await this.cash.recordCashSaleLedger(tenantId, bill.id, Number(bill.total), operatorUserId);
    } else if (dto.method === CafePaymentMethod.UPI) {
      await this.cash.recordDigitalSaleLedger(
        tenantId,
        bill.id,
        Number(bill.total),
        'UPI',
        operatorUserId,
      );
    } else if (dto.method === CafePaymentMethod.CARD) {
      await this.cash.recordDigitalSaleLedger(
        tenantId,
        bill.id,
        Number(bill.total),
        'CARD',
        operatorUserId,
      );
    }

    const billedAt = new Date();
    const pickupPending =
      order.tokenNo != null &&
      (order.orderType === CafeOrderType.TOKEN ||
        order.orderType === CafeOrderType.PASS ||
        order.orderType === CafeOrderType.DELIVERY);
    await this.prisma.cafeOrder.update({
      where: { id: order.id },
      data: {
        status: CafeOrderStatus.BILLED,
        billedAt,
        ...(pickupPending && order.deliveryStatus === CafeDeliveryStatus.NONE
          ? { deliveryStatus: CafeDeliveryStatus.PENDING }
          : {}),
      },
    });

    const settings = await this.prisma.cafeSettings.findUnique({ where: { tenantId } });
    if (!settings) throw new NotFoundException('Cafe settings not found');
    const customerName = order.customerName ?? order.customer?.name ?? null;

    const printOutcome = await this.printService.printSettle(
      settings,
      order,
      bill,
      dto.method,
      customerName,
    );

    this.notifyTv(tenantId);
    const response = {
      bill,
      orderId: order.id,
      tokenNo: order.tokenNo,
      printStyle: settings.printStyle,
      ...printOutcome,
    };
    if (dto.settleCommandId) {
      await this.storeSettleReceipt(tenantId, order.id, dto.settleCommandId, response);
    }
    return response;
  }

  async orderKotPrintHtmls(tenantId: string, orderId: string, markPrinted = true) {
    const kots = await this.prisma.cafeKot.findMany({
      where: { orderId, tenantId },
      include: { order: { include: { table: true } } },
      orderBy: { createdAt: 'asc' },
    });
    if (!kots.length) throw new NotFoundException('No KOTs for this order');

    const settings = await this.prisma.cafeSettings.findUnique({ where: { tenantId } });
    if (!settings) throw new NotFoundException('Cafe settings not found');

    const order = kots[0].order;
    const outcome = await this.printService.printKotsForOrder(settings, order, kots);

    if (markPrinted) {
      for (const kot of kots) {
        await this.updateKotStatus(tenantId, kot.id, CafeKotStatus.PRINTED);
      }
    }

    return {
      htmls: outcome.kotPrintHtmls ?? [],
      count: outcome.kotPrintHtmls?.length ?? 0,
      networkPrinted: outcome.networkPrinted,
      printJobs: outcome.printJobs,
    };
  }

  private mapTokenQueueRow(
    o: {
      id: string;
      tokenNo: string | null;
      status: CafeOrderStatus;
      orderType: CafeOrderType;
      customerName: string | null;
      table?: { tableNo: string } | null;
      createdAt: Date;
      billedAt: Date | null;
      readyAt: Date | null;
      servedAt: Date | null;
      deliveryStatus: CafeDeliveryStatus;
      lines: Array<{
        itemName: string;
        quantity: unknown;
        menuItem?: { imageUrl: string | null } | null;
      }>;
      kots: Array<{ status: CafeKotStatus; itemsJson?: unknown }>;
      bill?: { billedByUserId: string | null } | null;
    },
    nowMs: number,
  ) {
    const kitchenAgg = aggregateOrderKitchen(
      o.kots.map((k) => ({ status: k.status, itemsJson: k.itemsJson ?? [] })),
    );
    const kotStatuses = o.kots.map((k) => k.status);
    const allServed = kotStatuses.length > 0 && kotStatuses.every((s) => s === CafeKotStatus.SERVED);
    const anyPreparing = kotStatuses.some(
      (s) => s === CafeKotStatus.PREPARING || s === CafeKotStatus.PRINTED,
    );
    let kitchenPhase: 'NEW' | 'PREPARING' | 'PARTIAL' | 'READY' | 'SERVED' = 'NEW';
    if (allServed) kitchenPhase = 'SERVED';
    else if (kitchenAgg.orderKitchenComplete || o.status === CafeOrderStatus.READY) {
      kitchenPhase = 'READY';
    } else if (kitchenAgg.anyItemReady) kitchenPhase = 'PARTIAL';
    else if (anyPreparing || o.status === CafeOrderStatus.PREPARING) kitchenPhase = 'PREPARING';
    else if (o.billedAt || o.status === CafeOrderStatus.BILLED) kitchenPhase = 'NEW';

    let pickupPhase: 'BILLING' | 'QUEUED' | 'KITCHEN' | 'PARTIAL_READY' | 'READY' | 'SERVED' =
      'BILLING';
    if (o.servedAt) pickupPhase = 'SERVED';
    else if (kitchenAgg.orderKitchenComplete) pickupPhase = 'READY';
    else if (kitchenAgg.anyItemReady) pickupPhase = 'PARTIAL_READY';
    else if (kitchenPhase === 'PREPARING') pickupPhase = 'KITCHEN';
    else if (o.billedAt && kitchenPhase === 'NEW') pickupPhase = 'QUEUED';
    else if (o.billedAt) pickupPhase = 'KITCHEN';
    else pickupPhase = 'BILLING';

    const mins = (from: Date | null, untilMs = nowMs) =>
      from ? Math.max(0, Math.round((untilMs - from.getTime()) / 60000)) : null;

    const minsBetween = (from: Date, to: Date) =>
      Math.max(0, Math.round((to.getTime() - from.getTime()) / 60000));

    let minutesPrep: number | null = null;
    let minutesAtCounter: number | null = null;
    if (o.billedAt) {
      if (o.readyAt) {
        minutesPrep = minsBetween(o.billedAt, o.readyAt);
        if (!o.servedAt) {
          minutesAtCounter = mins(o.readyAt);
        } else {
          minutesAtCounter = minsBetween(o.readyAt, o.servedAt);
        }
      } else {
        minutesPrep = mins(o.billedAt);
      }
    }

    let simplePhase: 'OPEN' | 'READY' | 'DONE' | undefined;
    if (o.servedAt) simplePhase = 'DONE';
    else if (kitchenAgg.orderKitchenComplete || o.status === CafeOrderStatus.READY) simplePhase = 'READY';
    else simplePhase = 'OPEN';

    return {
      id: o.id,
      tokenNo: o.tokenNo,
      status: o.status,
      orderType: o.orderType,
      customerName: o.customerName,
      tableNo: o.table?.tableNo ?? null,
      createdAt: o.createdAt.toISOString(),
      billedAt: o.billedAt?.toISOString() ?? null,
      readyAt: o.readyAt?.toISOString() ?? null,
      servedAt: o.servedAt?.toISOString() ?? null,
      deliveryStatus: o.deliveryStatus,
      kitchenPhase,
      pickupPhase,
      simplePhase,
      orderKitchenComplete: kitchenAgg.orderKitchenComplete,
      readyLines: kitchenAgg.readyLines,
      fullyReadyLines: kitchenAgg.fullyReadyLines,
      pendingLines: kitchenAgg.pendingLines,
      /** @deprecated use minutesPrep — kept for older clients */
      minutesSinceBill: minutesPrep,
      minutesSinceReady: minutesAtCounter,
      minutesPrep,
      minutesAtCounter,
      minutesToServe:
        o.billedAt && o.servedAt ? minsBetween(o.billedAt, o.servedAt) : null,
      lines: o.lines.map((l) => ({
        itemName: l.itemName,
        quantity: Number(l.quantity),
        imageUrl: l.menuItem?.imageUrl ?? null,
      })),
      coverImageUrl: o.lines.find((l) => l.menuItem?.imageUrl)?.menuItem?.imageUrl ?? null,
      billedByUserId: o.bill?.billedByUserId ?? null,
    };
  }

  async tokenQueue(tenantId: string) {
    const nowMs = Date.now();
    const settings = await this.prisma.cafeSettings.findUnique({ where: { tenantId } });
    const orderWorkflow = settings?.orderWorkflow ?? 'STANDARD';
    const orders = await this.prisma.cafeOrder.findMany({
      where: cafeTodayLiveOrderWhere(tenantId),
      include: {
        lines: {
          select: {
            itemName: true,
            quantity: true,
            menuItem: { select: { imageUrl: true } },
          },
          take: 10,
        },
        kots: { select: { status: true, itemsJson: true } },
        table: { select: { tableNo: true } },
        bill: { select: { billedByUserId: true } },
      },
      orderBy: [{ billedAt: 'desc' }, { createdAt: 'desc' }],
    });
    return {
      orderWorkflow,
      tokens: orders.map((o) => this.mapTokenQueueRow(o, nowMs)),
    };
  }

  async activeTokens(tenantId: string) {
    const { tokens, orderWorkflow } = await this.tokenQueue(tenantId);
    return { tokens, orderWorkflow };
  }

  async markOrderReady(tenantId: string, orderId: string) {
    const order = await this.prisma.cafeOrder.findFirst({
      where: { id: orderId, tenantId },
      include: { kots: true },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (!order.kots.length) throw new BadRequestException('No kitchen tickets for this order');

    for (const kot of order.kots) {
      if (kot.status === CafeKotStatus.SERVED) {
        continue;
      }
      await this.markKotItemsReady(tenantId, kot.id, { all: true });
    }

    const refreshed = await this.prisma.cafeOrder.findFirst({
      where: { id: orderId, tenantId },
      include: { kots: true, lines: true },
    });
    this.notifyTv(tenantId);
    return { order: refreshed, message: 'Order marked ready' };
  }

  async serveOrder(tenantId: string, orderId: string) {
    const order = await this.prisma.cafeOrder.findFirst({
      where: { id: orderId, tenantId },
      include: { kots: true },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (!order.tokenNo) throw new BadRequestException('Not a token order');
    if (order.servedAt) return { order, alreadyServed: true as const };

    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.cafeOrder.update({
        where: { id: order.id },
        data: {
          servedAt: now,
          deliveryStatus:
            order.deliveryStatus === CafeDeliveryStatus.NONE
              ? CafeDeliveryStatus.DELIVERED
              : CafeDeliveryStatus.DELIVERED,
        },
      }),
      ...order.kots.map((kot) =>
        this.prisma.cafeKot.update({
          where: { id: kot.id },
          data: { status: CafeKotStatus.SERVED },
        }),
      ),
    ]);

    const updated = await this.prisma.cafeOrder.findFirst({
      where: { id: order.id },
      include: { lines: true, kots: true },
    });
    this.notifyTv(tenantId);
    return { order: updated, servedAt: now.toISOString() };
  }
}
