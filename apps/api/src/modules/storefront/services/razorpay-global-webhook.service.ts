import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { randomBytes } from 'crypto';
import {
  ManufactureCashBookSource,
  ManufacturePaymentApprovalStatus,
  ManufactureSupplyBillStatus,
} from '@gumasta/database';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { StorePaymentsService } from './store-payments.service';
import { StoreOrderLifecycleService } from './store-order-lifecycle.service';
import { ManufacturingTreasuryService } from '../../manufacturing/manufacturing-treasury.service';

@Injectable()
export class RazorpayGlobalWebhookService {
  private readonly log = new Logger(RazorpayGlobalWebhookService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storePayments: StorePaymentsService,
    private readonly treasury: ManufacturingTreasuryService,
    private readonly lifecycle: StoreOrderLifecycleService,
  ) {}

  webhookSecret(): string {
    return (process.env.RAZORPAY_WEBHOOK_SECRET ?? '').trim();
  }

  /** Platform secret (manufacturing + stores on the platform account) or the order's store secret. */
  async assertSignature(rawBody: string, signature: string | undefined) {
    if (!signature?.trim()) {
      throw new UnauthorizedException('Missing x-razorpay-signature');
    }
    if (!(await this.lifecycle.verifyRazorpayWebhook(rawBody, signature))) {
      throw new UnauthorizedException('Invalid Razorpay webhook signature');
    }
  }

  async processEvent(event: string, payload: Record<string, unknown>) {
    this.log.log(`Razorpay webhook event=${event || '(empty)'}`);
    try {
      await this.storePayments.handleWebhookEvent(event, payload);
    } catch (e) {
      this.log.warn(`Store webhook handler: ${e instanceof Error ? e.message : String(e)}`);
    }
    try {
      await this.handleManufacturing(event, payload);
    } catch (e) {
      this.log.warn(`Manufacturing webhook handler: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  private razorpayPaymentEntity(payload: Record<string, unknown>): Record<string, unknown> | null {
    const payment = payload.payment as { entity?: Record<string, unknown> } | undefined;
    if (payment?.entity && String(payment.entity.id ?? '').startsWith('pay_')) {
      return payment.entity;
    }
    const qr = payload.qr_code as { entity?: Record<string, unknown> } | undefined;
    if (qr?.entity && payment?.entity) return payment.entity;
    if (payment?.entity) return payment.entity;
    return null;
  }

  private async handleManufacturing(event: string, payload: Record<string, unknown>) {
    if (
      event !== 'payment.captured' &&
      event !== 'order.paid' &&
      event !== 'qr_code.credited' &&
      event !== 'payment_link.paid'
    ) {
      return;
    }
    const entity = this.razorpayPaymentEntity(payload);
    if (!entity) return;

    const paymentId = String(entity.id ?? '').trim();
    const orderId = String(entity.order_id ?? '').trim();
    if (!paymentId && !orderId) return;

    const or: Array<Record<string, unknown>> = [];
    if (paymentId) {
      or.push({ transactionRef: paymentId });
      or.push({ notes: { contains: paymentId } });
    }
    if (orderId) {
      or.push({ transactionRef: orderId });
      or.push({ notes: { contains: orderId } });
    }

    const payment = await this.prisma.manufactureSupplyBillPayment.findFirst({
      where: { OR: or },
      include: {
        supplyBill: {
          select: {
            id: true,
            billNo: true,
            billDate: true,
            customerName: true,
            legalEntityId: true,
            businessUnitId: true,
            retailBranchId: true,
            createdBy: true,
            grandTotal: true,
            amountPaid: true,
            balanceDue: true,
            status: true,
          },
        },
      },
      orderBy: { paidAt: 'desc' },
    });
    if (!payment?.supplyBill) return;

    const bill = payment.supplyBill;
    const wasPending = payment.status === ManufacturePaymentApprovalStatus.PENDING_APPROVAL;
    const note = `Razorpay webhook · ${event} · ${paymentId || orderId}`;

    if (wasPending) {
      const receiptNo =
        payment.receiptNo?.trim() ||
        `RCP-${bill.billNo}${paymentId ? `-${paymentId.slice(-6)}` : ''}`;
      const paidAmount = Number(payment.amount);
      const newPaid = Number(bill.amountPaid) + paidAmount;
      const newBalance = Math.max(0, Math.round((Number(bill.grandTotal) - newPaid) * 100) / 100);
      const newStatus =
        newBalance <= 0.01
          ? ManufactureSupplyBillStatus.PAID
          : ManufactureSupplyBillStatus.PARTIALLY_PAID;

      await this.prisma.$transaction(async (tx) => {
        await tx.manufactureSupplyBillPayment.update({
          where: { id: payment.id },
          data: {
            status: ManufacturePaymentApprovalStatus.APPROVED,
            approvedAt: new Date(),
            receiptNo,
            transactionRef: paymentId || payment.transactionRef || orderId,
            notes: note,
          },
        });
        await tx.manufactureSupplyBillPayment.updateMany({
          where: {
            tenantId: payment.tenantId,
            supplyBillId: bill.id,
            status: ManufacturePaymentApprovalStatus.PENDING_APPROVAL,
            id: { not: payment.id },
          },
          data: {
            status: ManufacturePaymentApprovalStatus.REJECTED,
            rejectionReason: 'Superseded — Razorpay UPI confirmed',
            approvedAt: new Date(),
          },
        });
        await tx.manufactureSupplyBill.update({
          where: { id: bill.id },
          data: { amountPaid: newPaid, balanceDue: newBalance, status: newStatus },
        });
      });
      this.log.log(`Manufacturing payment ${payment.id} approved via Razorpay ${event}`);
    } else if (payment.status !== ManufacturePaymentApprovalStatus.APPROVED) {
      return;
    } else if (paymentId && payment.transactionRef !== paymentId) {
      await this.prisma.manufactureSupplyBillPayment.update({
        where: { id: payment.id },
        data: { transactionRef: paymentId, notes: note },
      });
    }

    const existingLedger = await this.prisma.manufactureCashBookEntry.findFirst({
      where: {
        tenantId: payment.tenantId,
        sourceType: ManufactureCashBookSource.SALE_RECEIPT,
        sourceId: payment.id,
      },
    });
    if (existingLedger) return;

    await this.treasury.postSaleReceipt(
      payment.tenantId,
      {
        id: payment.id,
        amount: payment.amount,
        paymentMode: payment.paymentMode,
        receiptNo: payment.receiptNo,
        paidAt: payment.paidAt,
      },
      {
        billNo: bill.billNo,
        customerName: bill.customerName,
        legalEntityId: bill.legalEntityId,
        businessUnitId: bill.businessUnitId,
        retailBranchId: bill.retailBranchId,
        billDate: bill.billDate,
        createdBy: bill.createdBy,
      },
      payment.approvedBy ?? payment.createdBy ?? undefined,
    );
    this.log.log(
      `Manufacturing UPI ledger posted for payment ${payment.id} (branch ${bill.retailBranchId ?? 'hq'})`,
    );
  }
}

export function newRazorpayWebhookSecret() {
  return randomBytes(32).toString('hex');
}
