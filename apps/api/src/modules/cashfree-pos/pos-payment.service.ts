import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  ManufacturePaymentApprovalStatus,
  ManufacturePosCashfreeCollectStatus,
  ManufactureSupplyBillStatus,
} from '@gumasta/database';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ManufacturingPaymentCollectService } from '../manufacturing/manufacturing-payment-collect.service';
import { ManufacturingTreasuryService } from '../manufacturing/manufacturing-treasury.service';
import { CashfreePgLinkClient } from './cashfree-pg-link.client';
import { credFromEnv, parsePosLinkBillId, readCashfreeEnvFromProcess } from './cashfree-env.util';
import type { CashfreePgCredentials } from '../manufacturing/manufacturing-payment-collect-config.util';
import { PosGateway } from './pos.gateway';

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

@Injectable()
export class PosPaymentService {
  private readonly log = new Logger(PosPaymentService.name);
  private readonly linkClient = new CashfreePgLinkClient();

  constructor(
    private readonly prisma: PrismaService,
    private readonly paymentCollect: ManufacturingPaymentCollectService,
    private readonly posGateway: PosGateway,
    private readonly treasury: ManufacturingTreasuryService,
  ) {}

  private async resolveCred(tenantId: string, legalEntityId?: string | null): Promise<CashfreePgCredentials> {
    const envCred = credFromEnv();
    if (envCred) return envCred;
    const settings = await this.prisma.manufactureSettings.findUnique({ where: { tenantId } });
    if (!settings) throw new NotFoundException('Manufacturing settings not found');
    return this.paymentCollect.resolveCredentials(settings.financeConfig, legalEntityId);
  }

  webhookNotifyUrl(): string {
    const base = readCashfreeEnvFromProcess()?.publicBaseUrl ?? 'https://api.gumasta.amoghnya.in';
    return `${base}/webhooks/cashfree`;
  }

  async createPaymentLinkForBill(tenantId: string, billId: string) {
    const bill = await this.prisma.manufactureSupplyBill.findFirst({
      where: { id: billId, tenantId },
    });
    if (!bill) throw new NotFoundException('Bill not found');
    const expected = round2(Number(bill.grandTotal));
    const cred = await this.resolveCred(tenantId, bill.legalEntityId);
    const linkId = `POS_${billId}_${Date.now()}`;
    const notifyUrl = this.webhookNotifyUrl();
    const link = await this.linkClient.createPaymentLink(cred, {
      linkId,
      amountInr: expected,
      customerName: bill.customerName ?? undefined,
      notifyUrl,
      linkPurpose: `Bill ${bill.billNo}`,
    });

    await this.prisma.manufacturePosCashfreeCollect.upsert({
      where: { supplyBillId: billId },
      create: {
        tenantId,
        supplyBillId: billId,
        linkId: link.linkId,
        expectedAmount: expected,
        status: ManufacturePosCashfreeCollectStatus.PENDING,
      },
      update: {
        linkId: link.linkId,
        expectedAmount: expected,
        status: ManufacturePosCashfreeCollectStatus.PENDING,
        lastError: null,
        orderId: null,
      },
    });

    return {
      billId,
      linkId: link.linkId,
      linkUrl: link.linkUrl,
      linkQrBase64: link.linkQrBase64,
      linkStatus: link.linkStatus,
      notifyUrl,
      expiresInSeconds: 15 * 60,
    };
  }

  /** Webhook HMAC secret: tenant PG secret when link/order maps to a bill; else env fallback. */
  async resolveWebhookSecretForPayload(payload: Record<string, unknown>): Promise<string | null> {
    const data =
      payload.data && typeof payload.data === 'object'
        ? (payload.data as Record<string, unknown>)
        : payload;
    const orderBlock =
      data.order && typeof data.order === 'object'
        ? (data.order as Record<string, unknown>)
        : data;
    const linkId = String(data.link_id ?? data.linkId ?? '').trim();
    const orderId = String(orderBlock.order_id ?? orderBlock.orderId ?? '').trim();

    let tenantId: string | null = null;
    let legalEntityId: string | null | undefined;
    if (linkId) {
      const resolved = await this.resolveBillForLink(linkId);
      if (resolved) {
        tenantId = resolved.tenantId;
        const bill = await this.prisma.manufactureSupplyBill.findFirst({
          where: { id: resolved.billId, tenantId: resolved.tenantId },
          select: { legalEntityId: true },
        });
        legalEntityId = bill?.legalEntityId;
      }
    } else if (orderId) {
      const resolved = await this.resolveBillForOrder(orderId);
      if (resolved) {
        tenantId = resolved.tenantId;
        const bill = await this.prisma.manufactureSupplyBill.findFirst({
          where: { id: resolved.billId, tenantId: resolved.tenantId },
          select: { legalEntityId: true },
        });
        legalEntityId = bill?.legalEntityId;
      }
    }

    if (tenantId) {
      try {
        const settings = await this.prisma.manufactureSettings.findUnique({ where: { tenantId } });
        if (settings) {
          const cred = this.paymentCollect.resolveCredentials(settings.financeConfig, legalEntityId);
          if (cred.clientSecret?.trim()) return cred.clientSecret.trim();
        }
      } catch {
        /* fall through to env */
      }
    }

    if (!linkId && !orderId) {
      const fromTenant = await this.resolveAnyManufacturingWebhookSecret();
      if (fromTenant) return fromTenant;
    }

    const env = readCashfreeEnvFromProcess();
    return process.env.CF_CLIENT_SECRET?.trim() || env?.clientSecret?.trim() || null;
  }

  /** Cashfree dashboard test webhooks may omit link_id — use saved PG secret from any tenant. */
  private async resolveAnyManufacturingWebhookSecret(): Promise<string | null> {
    const rows = await this.prisma.manufactureSettings.findMany({
      select: { financeConfig: true },
      take: 100,
    });
    for (const row of rows) {
      try {
        const cred = this.paymentCollect.resolveCredentials(row.financeConfig);
        if (cred.clientSecret?.trim()) return cred.clientSecret.trim();
      } catch {
        continue;
      }
    }
    return null;
  }

  async getPaymentStatus(tenantId: string, billId: string) {
    const collect = await this.prisma.manufacturePosCashfreeCollect.findFirst({
      where: { tenantId, supplyBillId: billId },
    });
    const bill = await this.prisma.manufactureSupplyBill.findFirst({
      where: { id: billId, tenantId },
      select: { status: true, grandTotal: true, amountPaid: true },
    });
    if (!bill) throw new NotFoundException('Bill not found');
    return {
      billId,
      billStatus: bill.status,
      grandTotal: Number(bill.grandTotal),
      amountPaid: Number(bill.amountPaid),
      collect: collect
        ? {
            status: collect.status,
            linkId: collect.linkId,
            orderId: collect.orderId,
            expectedAmount: Number(collect.expectedAmount),
            amountPaid: collect.amountPaid != null ? Number(collect.amountPaid) : null,
            cfPaymentId: collect.cfPaymentId,
            bankReference: collect.bankReference,
            lastError: collect.lastError,
          }
        : null,
    };
  }

  async markFailed(tenantId: string, billId: string, reason: string) {
    await this.prisma.manufacturePosCashfreeCollect.updateMany({
      where: { tenantId, supplyBillId: billId },
      data: {
        status: ManufacturePosCashfreeCollectStatus.FAILED,
        lastError: reason.slice(0, 2000),
      },
    });
  }

  async applyPaidFromVerifiedLink(
    tenantId: string,
    billId: string,
    linkId: string,
    paidAmount: number,
    meta: { cfPaymentId?: string; bankReference?: string; audit: Record<string, unknown> },
  ) {
    const bill = await this.prisma.manufactureSupplyBill.findFirst({ where: { id: billId, tenantId } });
    if (!bill) {
      this.log.warn(`Webhook link paid but bill missing ${billId}`);
      return;
    }
    const expected = round2(Number(bill.grandTotal));
    const paid = round2(paidAmount);
    if (Math.abs(paid - expected) > 0.02) {
      await this.prisma.manufacturePosCashfreeCollect.updateMany({
        where: { tenantId, supplyBillId: billId },
        data: {
          status: ManufacturePosCashfreeCollectStatus.AMOUNT_MISMATCH,
          amountPaid: paid,
          lastError: `Paid ₹${paid} expected ₹${expected}`,
          auditPayload: meta.audit as object,
        },
      });
      return;
    }

    await this.prisma.$transaction(async (tx) => {
      const collect = await tx.manufacturePosCashfreeCollect.findFirst({
        where: { tenantId, supplyBillId: billId },
      });
      if (collect?.status === ManufacturePosCashfreeCollectStatus.PAID) return;

      const pendingPay = await tx.manufactureSupplyBillPayment.findFirst({
        where: {
          tenantId,
          supplyBillId: billId,
          status: ManufacturePaymentApprovalStatus.PENDING_APPROVAL,
        },
      });

      let approvedPaymentId: string | null = null;

      if (pendingPay) {
        await tx.manufactureSupplyBillPayment.update({
          where: { id: pendingPay.id },
          data: {
            status: ManufacturePaymentApprovalStatus.APPROVED,
            transactionRef: meta.bankReference ?? meta.cfPaymentId ?? linkId,
            approvedAt: new Date(),
            notes: `Cashfree payment link ${linkId}`,
          },
        });
        approvedPaymentId = pendingPay.id;
      } else if (bill.status !== ManufactureSupplyBillStatus.PAID) {
        const created = await tx.manufactureSupplyBillPayment.create({
          data: {
            tenantId,
            supplyBillId: billId,
            receiptNo: `RCP-${bill.billNo}-CF`,
            amount: paid,
            paymentMode: 'UPI',
            transactionRef: meta.bankReference ?? meta.cfPaymentId ?? linkId,
            status: ManufacturePaymentApprovalStatus.APPROVED,
            notes: `Cashfree payment link ${linkId}`,
            approvedAt: new Date(),
          },
        });
        approvedPaymentId = created.id;
      }

      await tx.manufactureSupplyBillPayment.updateMany({
        where: {
          tenantId,
          supplyBillId: billId,
          status: ManufacturePaymentApprovalStatus.PENDING_APPROVAL,
          ...(approvedPaymentId ? { id: { not: approvedPaymentId } } : {}),
        },
        data: {
          status: ManufacturePaymentApprovalStatus.REJECTED,
          rejectionReason: 'Superseded — Cashfree UPI confirmed',
          approvedAt: new Date(),
        },
      });

      await tx.manufactureSupplyBill.update({
        where: { id: billId },
        data: {
          status: ManufactureSupplyBillStatus.PAID,
          amountPaid: paid,
          balanceDue: 0,
        },
      });

      await tx.manufacturePosCashfreeCollect.upsert({
        where: { supplyBillId: billId },
        create: {
          tenantId,
          supplyBillId: billId,
          linkId,
          expectedAmount: expected,
          status: ManufacturePosCashfreeCollectStatus.PAID,
          amountPaid: paid,
          cfPaymentId: meta.cfPaymentId ?? null,
          bankReference: meta.bankReference ?? null,
          auditPayload: meta.audit as object,
        },
        update: {
          linkId,
          status: ManufacturePosCashfreeCollectStatus.PAID,
          amountPaid: paid,
          cfPaymentId: meta.cfPaymentId ?? null,
          bankReference: meta.bankReference ?? null,
          auditPayload: meta.audit as object,
          lastError: null,
        },
      });
    });

    const approvedPay = await this.prisma.manufactureSupplyBillPayment.findFirst({
      where: { tenantId, supplyBillId: billId, status: ManufacturePaymentApprovalStatus.APPROVED },
      orderBy: { approvedAt: 'desc' },
    });
    const fullBill = await this.prisma.manufactureSupplyBill.findFirst({ where: { id: billId, tenantId } });
    if (approvedPay && fullBill) {
      await this.treasury.postSaleReceipt(tenantId, approvedPay, fullBill, approvedPay.createdBy ?? undefined);
    }

    this.posGateway.emitBillPaid(billId, {
      billId,
      amount: paid,
      utr: meta.bankReference ?? meta.cfPaymentId,
    });
  }

  async applyPaidFromVerifiedOrder(
    tenantId: string,
    billId: string,
    orderId: string,
    paidAmount: number,
    meta: { cfPaymentId?: string; bankReference?: string; audit: Record<string, unknown> },
  ) {
    await this.prisma.manufacturePosCashfreeCollect.updateMany({
      where: { tenantId, supplyBillId: billId },
      data: { orderId },
    });
    await this.applyPaidFromVerifiedLink(tenantId, billId, orderId, paidAmount, meta);
  }

  async resolveBillForLink(linkId: string): Promise<{ tenantId: string; billId: string } | null> {
    const billId = parsePosLinkBillId(linkId);
    if (!billId) return null;
    const collect = await this.prisma.manufacturePosCashfreeCollect.findFirst({
      where: { linkId },
      select: { tenantId: true, supplyBillId: true },
    });
    if (collect) return { tenantId: collect.tenantId, billId: collect.supplyBillId };
    const bill = await this.prisma.manufactureSupplyBill.findFirst({
      where: { id: billId },
      select: { tenantId: true, id: true },
    });
    if (!bill) return null;
    return { tenantId: bill.tenantId, billId: bill.id };
  }

  async resolveBillForOrder(orderId: string): Promise<{ tenantId: string; billId: string } | null> {
    const collect = await this.prisma.manufacturePosCashfreeCollect.findFirst({
      where: { orderId },
      select: { tenantId: true, supplyBillId: true },
    });
    if (!collect) return null;
    return { tenantId: collect.tenantId, billId: collect.supplyBillId };
  }

  async verifyLinkPaid(tenantId: string, linkId: string, legalEntityId?: string | null) {
    const cred = await this.resolveCred(tenantId, legalEntityId);
    return this.linkClient.fetchPaymentLink(cred, linkId);
  }

  async verifyOrderPaid(tenantId: string, orderId: string, legalEntityId?: string | null) {
    const cred = await this.resolveCred(tenantId, legalEntityId);
    return this.linkClient.fetchOrder(cred, orderId);
  }
}
