import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { verifyCashfreeWebhookSignature } from './cashfree-webhook-signature.util';
import { PosPaymentService } from './pos-payment.service';
import {
  ManufacturePosCashfreeCollectStatus,
} from '@gumasta/database';

@Injectable()
export class CashfreeWebhookService {
  private readonly log = new Logger(CashfreeWebhookService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly posPayment: PosPaymentService,
  ) {}

  async assertSignature(
    rawBody: string,
    timestamp: string | undefined,
    signature: string | undefined,
    payload: Record<string, unknown>,
  ) {
    const secret = await this.posPayment.resolveWebhookSecretForPayload(payload);
    if (!secret) {
      this.log.error('No Cashfree webhook secret (tenant or CF_CLIENT_SECRET)');
      throw new UnauthorizedException('Webhook secret not configured');
    }
    const result = verifyCashfreeWebhookSignature(rawBody, timestamp, signature, secret);
    if (!result.ok) {
      this.log.warn(`Cashfree webhook signature rejected: ${result.reason}`);
      throw new UnauthorizedException(result.reason);
    }
  }

  async processPayload(eventType: string, payload: Record<string, unknown>) {
    const type = eventType.trim() || String(payload.type ?? payload.event ?? 'UNKNOWN');

    if (type === 'PAYMENT_LINK_EVENT' || type.includes('PAYMENT_LINK')) {
      await this.handlePaymentLinkEvent(payload);
      return;
    }
    if (type === 'PAYMENT_SUCCESS_WEBHOOK' || type === 'PAYMENT_SUCCESS') {
      await this.handlePaymentSuccess(payload);
      return;
    }
    if (
      type === 'PAYMENT_FAILED_WEBHOOK' ||
      type === 'PAYMENT_FAILED' ||
      type === 'PAYMENT_USER_DROPPED_WEBHOOK' ||
      type === 'PAYMENT_USER_DROPPED'
    ) {
      await this.handlePaymentFailed(payload);
      return;
    }
    this.log.log(`Cashfree webhook ignored type=${type}`);
  }

  private async recordIdempotent(eventKey: string, eventType: string, payload: Record<string, unknown>) {
    try {
      await this.prisma.manufactureCashfreeWebhookEvent.create({
        data: { eventKey, eventType, payload: payload as object },
      });
      return true;
    } catch {
      return false;
    }
  }

  private dataBlock(payload: Record<string, unknown>) {
    const data = payload.data;
    return data && typeof data === 'object' ? (data as Record<string, unknown>) : payload;
  }

  private async handlePaymentLinkEvent(payload: Record<string, unknown>) {
    const data = this.dataBlock(payload);
    const linkId = String(data.link_id ?? data.linkId ?? '');
    const linkStatus = String(data.link_status ?? data.linkStatus ?? '').toUpperCase();
    if (!linkId) return;

    const eventKey = `link:${linkId}:${linkStatus}`;
    if (!(await this.recordIdempotent(eventKey, 'PAYMENT_LINK_EVENT', payload))) return;

    const resolved = await this.posPayment.resolveBillForLink(linkId);
    if (!resolved) {
      this.log.warn(`Payment link event for unknown link ${linkId}`);
      return;
    }

    const bill = await this.prisma.manufactureSupplyBill.findFirst({
      where: { id: resolved.billId, tenantId: resolved.tenantId },
    });
    if (!bill) return;

    if (linkStatus === 'EXPIRED' || linkStatus === 'CANCELLED') {
      await this.prisma.manufacturePosCashfreeCollect.updateMany({
        where: { supplyBillId: resolved.billId },
        data: {
          status:
            linkStatus === 'EXPIRED'
              ? ManufacturePosCashfreeCollectStatus.EXPIRED
              : ManufacturePosCashfreeCollectStatus.CANCELLED,
          auditPayload: payload as object,
        },
      });
      return;
    }

    if (linkStatus !== 'PAID' && linkStatus !== 'PARTIALLY_PAID') return;

    const verified = await this.posPayment.verifyLinkPaid(
      resolved.tenantId,
      linkId,
      bill.legalEntityId,
    );
    const verifiedStatus = verified.linkStatus.toUpperCase();
    if (verifiedStatus !== 'PAID' && verifiedStatus !== 'PARTIALLY_PAID') {
      this.log.warn(`Link ${linkId} webhook PAID but API status=${verifiedStatus}`);
      return;
    }

    const paid =
      verified.linkAmountPaid > 0
        ? verified.linkAmountPaid
        : Number(data.link_amount_paid ?? data.linkAmountPaid ?? 0);

    await this.posPayment.applyPaidFromVerifiedLink(resolved.tenantId, resolved.billId, linkId, paid, {
      audit: { webhook: payload, verified: verified.raw },
    });
  }

  private async handlePaymentSuccess(payload: Record<string, unknown>) {
    const data = this.dataBlock(payload);
    const orderBlock =
      data.order && typeof data.order === 'object'
        ? (data.order as Record<string, unknown>)
        : data;
    const paymentBlock =
      data.payment && typeof data.payment === 'object'
        ? (data.payment as Record<string, unknown>)
        : data;

    const orderId = String(orderBlock.order_id ?? orderBlock.orderId ?? '');
    const cfPaymentId = String(paymentBlock.cf_payment_id ?? paymentBlock.cfPaymentId ?? '');
    const bankReference = String(
      paymentBlock.bank_reference ?? paymentBlock.bankReference ?? paymentBlock.payment_utr ?? '',
    );
    const paymentAmount = Number(
      paymentBlock.payment_amount ?? paymentBlock.paymentAmount ?? orderBlock.order_amount ?? 0,
    );

    const eventKey = cfPaymentId ? `pay:${cfPaymentId}` : `order:${orderId}:success`;
    if (!(await this.recordIdempotent(eventKey, 'PAYMENT_SUCCESS_WEBHOOK', payload))) return;

    if (!orderId) return;
    const resolved = await this.posPayment.resolveBillForOrder(orderId);
    if (!resolved) {
      this.log.warn(`Payment success for order ${orderId} — no POS collect row`);
      return;
    }

    const bill = await this.prisma.manufactureSupplyBill.findFirst({
      where: { id: resolved.billId, tenantId: resolved.tenantId },
    });
    if (!bill) return;

    const verified = await this.posPayment.verifyOrderPaid(
      resolved.tenantId,
      orderId,
      bill.legalEntityId,
    );
    if (verified.orderStatus.toUpperCase() !== 'PAID') {
      this.log.warn(`Order ${orderId} webhook success but API status=${verified.orderStatus}`);
      return;
    }

    const paid = paymentAmount > 0 ? paymentAmount : verified.orderAmount;
    await this.posPayment.applyPaidFromVerifiedOrder(resolved.tenantId, resolved.billId, orderId, paid, {
      cfPaymentId: cfPaymentId || undefined,
      bankReference: bankReference || undefined,
      audit: { webhook: payload, verified: verified.raw },
    });
  }

  private async handlePaymentFailed(payload: Record<string, unknown>) {
    const data = this.dataBlock(payload);
    const orderBlock =
      data.order && typeof data.order === 'object'
        ? (data.order as Record<string, unknown>)
        : data;
    const orderId = String(orderBlock.order_id ?? orderBlock.orderId ?? '');
    const linkId = String(data.link_id ?? data.linkId ?? '');
    const eventKey = orderId
      ? `order:${orderId}:failed`
      : linkId
        ? `link:${linkId}:failed`
        : `failed:${Date.now()}`;
    if (!(await this.recordIdempotent(eventKey, 'PAYMENT_FAILED', payload))) return;

    if (orderId) {
      const resolved = await this.posPayment.resolveBillForOrder(orderId);
      if (resolved) {
        await this.posPayment.markFailed(resolved.tenantId, resolved.billId, 'Cashfree payment failed');
      }
      return;
    }
    if (linkId) {
      const resolved = await this.posPayment.resolveBillForLink(linkId);
      if (resolved) {
        await this.posPayment.markFailed(resolved.tenantId, resolved.billId, 'Cashfree link payment failed');
      }
    }
  }
}
