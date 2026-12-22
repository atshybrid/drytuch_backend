import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { StockEntryType } from '@gumasta/database';
import { Prisma, StoreOrderStatus } from '@prisma/client';
import { createHmac, timingSafeEqual } from 'crypto';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { CashfreePgClient } from '../../manufacturing/cashfree-pg.client';
import { StoreOrderWhatsAppService } from './store-order-whatsapp.service';
import { StoreAdminPushService } from './store-admin-push.service';
import { MetaConversionsService } from './meta-conversions.service';

type OrderWithItems = Prisma.StoreOrderGetPayload<{ include: { items: true } }>;

export type PaymentRef = {
  /** Razorpay order id (order_…) or Cashfree order id (ec_…) */
  gatewayOrderId: string;
  paymentId: string;
  signature: string;
};

/**
 * Manual status changes the admin may make. Payment-driven moves
 * (PENDING → CONFIRMED) only happen through confirmPayment.
 */
const ADMIN_TRANSITIONS: Record<StoreOrderStatus, StoreOrderStatus[]> = {
  PENDING: ['CANCELLED'],
  CONFIRMED: ['PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED'],
  PROCESSING: ['CONFIRMED', 'SHIPPED', 'DELIVERED', 'CANCELLED'],
  SHIPPED: ['DELIVERED', 'CANCELLED'],
  DELIVERED: [],
  CANCELLED: [],
};

export function assertAdminTransition(from: StoreOrderStatus, to: StoreOrderStatus) {
  if (from === to) return;
  if (!ADMIN_TRANSITIONS[from]?.includes(to)) {
    throw new BadRequestException(
      from === 'PENDING' && to !== 'CANCELLED'
        ? 'Order is waiting for payment. It confirms automatically once paid (use "Check payment").'
        : `Cannot move order from ${from} to ${to}`,
    );
  }
}

/**
 * Single owner of order state changes (payment, cancel, ship, deliver).
 * Singleton with explicit tenantId — safe from webhooks, timers and admin requests alike.
 */
@Injectable()
export class StoreOrderLifecycleService implements OnModuleInit {
  private readonly logger = new Logger(StoreOrderLifecycleService.name);
  private readonly cashfree = new CashfreePgClient();
  private sweeping = false;
  /** Last Meta Purchase retry per order, so a failing order is retried at most hourly. */
  private readonly metaRetryAt = new Map<string, number>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly orderWhatsApp: StoreOrderWhatsAppService,
    private readonly adminPush: StoreAdminPushService,
    private readonly metaCapi: MetaConversionsService,
  ) {}

  onModuleInit() {
    if (this.config.get<string>('STORE_ORDER_SWEEP') === 'false') return;
    setTimeout(() => void this.sweep(), 60_000);
    setInterval(() => void this.sweep(), 5 * 60 * 1000);
  }

  // ───────────────────────── payment ─────────────────────────

  /**
   * Online payment or COD prepay captured. Idempotent: the first caller (browser verify,
   * webhook, reconcile) wins; later callers get changed=false and send no notifications.
   * Also revives an auto-cancelled unpaid order when money arrives late.
   */
  async confirmPayment(orderId: string, tenantId: string, ref: PaymentRef) {
    const outcome = await this.prisma.$transaction(async (tx) => {
      const order = await tx.storeOrder.findFirst({
        where: { id: orderId, tenantId },
        include: { items: true },
      });
      if (!order) throw new NotFoundException('Order not found');

      const isCod = order.paymentMethod === 'COD';
      const prepay = Number(order.codPrepayRequired) || 0;
      if (isCod && prepay <= 0) {
        throw new BadRequestException('COD prepay not configured for this order');
      }
      const isCashfree = ref.gatewayOrderId.startsWith('ec_');

      // Row-locking claim: concurrent callers block here, then see count=0.
      const claim = await tx.storeOrder.updateMany({
        where: { id: orderId, tenantId, paymentStatus: { in: ['PENDING', 'FAILED'] } },
        data: {
          paymentStatus: isCod ? 'PARTIAL' : 'PAID',
          ...(isCod ? { codPrepaidAmount: prepay } : { paymentMethod: 'ONLINE' }),
          status:
            order.status === 'PENDING' || order.status === 'CANCELLED'
              ? 'CONFIRMED'
              : order.status,
          cancelReason: null,
          razorpayOrderId: ref.gatewayOrderId,
          razorpayPaymentId: ref.paymentId,
          razorpaySignature: ref.signature,
          ...(isCashfree
            ? { cashfreeOrderId: ref.gatewayOrderId, cashfreePaymentId: ref.paymentId }
            : {}),
        },
      });
      if (claim.count === 0) {
        return { order, changed: false, shortages: [] as string[] };
      }

      const shortages = order.stockDeducted
        ? []
        : await this.deductStock(tx, order, tenantId);

      if (order.couponCode) {
        await tx.storeCoupon.updateMany({
          where: { tenantId, code: order.couponCode },
          data: { usedCount: { increment: 1 } },
        });
      }

      const fresh = await tx.storeOrder.update({
        where: { id: orderId },
        data: {
          stockDeducted: true,
          ...(shortages.length
            ? {
                notes: appendNote(
                  order.notes,
                  `⚠ Paid but stock short: ${shortages.join(', ')}. Restock or refund.`,
                ),
              }
            : {}),
        },
        include: { items: true },
      });
      return { order: fresh, changed: true, shortages };
    });

    if (outcome.changed) {
      const o = outcome.order;
      if (outcome.shortages.length) {
        this.logger.warn(`Order ${o.orderNumber} paid with stock short: ${outcome.shortages.join(', ')}`);
      }
      void this.orderWhatsApp.notify(tenantId, o, 'confirm').catch(() => undefined);
      void this.adminPush
        .notifyNewOrder(tenantId, {
          orderNumber: o.orderNumber,
          customerName: o.customerName,
          total: o.total,
          paymentStatus: o.paymentStatus,
          paymentMethod: o.paymentMethod,
          status: o.status,
          codPrepayRequired: o.codPrepayRequired,
          codPrepaidAmount: o.codPrepaidAmount,
          items: o.items.map((i) => ({ name: i.name, quantity: i.quantity })),
        })
        .catch(() => undefined);
      void this.metaCapi.sendPurchaseForOrder(o.id, tenantId).catch(() => undefined);
    }
    return outcome;
  }

  async markPaymentFailed(orderId: string, tenantId: string) {
    await this.prisma.storeOrder.updateMany({
      where: { id: orderId, tenantId, paymentStatus: 'PENDING' },
      data: { paymentStatus: 'FAILED' },
    });
  }

  // ───────────────────────── cancel / refund ─────────────────────────

  /**
   * Cancel an order. Restores stock only if it was taken. `refunded` marks the money returned
   * (gateway refund done by caller). Unpaid orders keep their PENDING/FAILED payment status.
   */
  async cancel(
    orderId: string,
    tenantId: string,
    opts: { reason: string; refunded?: boolean; notifyCustomer?: boolean },
  ) {
    const updated = await this.prisma.$transaction(async (tx) => {
      const order = await tx.storeOrder.findFirst({
        where: { id: orderId, tenantId },
        include: { items: true },
      });
      if (!order) throw new NotFoundException('Order not found');
      const alreadyCancelled = order.status === 'CANCELLED';
      if (alreadyCancelled && (!opts.refunded || order.paymentStatus === 'REFUNDED')) {
        return order;
      }

      if (order.stockDeducted) {
        for (const item of order.items) {
          const product = await tx.storeProduct.findFirst({
            where: { id: item.productId, tenantId },
            select: { fulfillmentType: true },
          });
          if (!product || product.fulfillmentType === 'DROPSHIP') continue;
          await tx.storeProduct.updateMany({
            where: { id: item.productId, tenantId },
            data: { stock: { increment: item.quantity } },
          });
        }
      }

      const hadMoney = order.paymentStatus === 'PAID' || order.paymentStatus === 'PARTIAL';
      return tx.storeOrder.update({
        where: { id: orderId },
        data: {
          status: 'CANCELLED',
          stockDeducted: false,
          cancelReason: opts.reason.slice(0, 255),
          ...(opts.refunded && hadMoney ? { paymentStatus: 'REFUNDED' } : {}),
        },
        include: { items: true },
      });
    });

    if (opts.notifyCustomer && updated.paymentStatus === 'REFUNDED') {
      void this.orderWhatsApp.notify(tenantId, updated, 'refund').catch(() => undefined);
    }
    return updated;
  }

  // ───────────────────────── shipping ─────────────────────────

  /** Parcel left with courier / rider. Notifies the customer once. */
  async markShipped(
    orderId: string,
    tenantId: string,
    patch: { trackingNumber?: string | null; trackingUrl?: string | null } = {},
  ) {
    const order = await this.findOrThrow(orderId, tenantId);
    if (order.status === 'DELIVERED' || order.status === 'CANCELLED' || order.status === 'PENDING') {
      return order; // never regress / never ship unpaid
    }
    const updated = await this.prisma.storeOrder.update({
      where: { id: orderId },
      data: {
        status: 'SHIPPED',
        ...(patch.trackingNumber !== undefined ? { trackingNumber: patch.trackingNumber } : {}),
        ...(patch.trackingUrl !== undefined ? { trackingUrl: patch.trackingUrl } : {}),
      },
      include: { items: true },
    });
    if (order.status !== 'SHIPPED') {
      void this.orderWhatsApp.notify(tenantId, updated, 'shipped').catch(() => undefined);
    }
    return updated;
  }

  /**
   * Delivered. For COD the courier/rider collected the balance, so payment becomes PAID
   * (legacy COD orders without prepay too).
   */
  async markDelivered(orderId: string, tenantId: string) {
    const order = await this.findOrThrow(orderId, tenantId);
    if (order.status === 'DELIVERED') return order;
    if (order.status === 'CANCELLED' || order.status === 'PENDING') {
      throw new BadRequestException(`Order is ${order.status} — cannot mark delivered`);
    }
    const codSettled =
      order.paymentMethod === 'COD' &&
      (order.paymentStatus === 'PARTIAL' ||
        (order.paymentStatus === 'PENDING' && Number(order.codPrepayRequired) === 0));
    const updated = await this.prisma.storeOrder.update({
      where: { id: orderId },
      data: {
        status: 'DELIVERED',
        ...(codSettled ? { paymentStatus: 'PAID' } : {}),
        ...(order.courierProvider === 'MANUAL' ? { courierStatus: 'completed' } : {}),
      },
      include: { items: true },
    });
    void this.orderWhatsApp.notify(tenantId, updated, 'delivered').catch(() => undefined);
    return updated;
  }

  // ───────────────────────── Razorpay webhook ─────────────────────────

  /** Platform secret first, then the secret of the store that owns the order. */
  async verifyRazorpayWebhook(rawBody: string, signature: string | undefined): Promise<boolean> {
    if (!signature?.trim()) return false;
    const secrets: string[] = [];
    const platform = (this.config.get<string>('RAZORPAY_WEBHOOK_SECRET') ?? '').trim();
    if (platform) secrets.push(platform);
    try {
      const parsed = JSON.parse(rawBody) as { payload?: Record<string, unknown> };
      const order = await this.findOrderForRazorpayPayload(parsed.payload ?? {});
      if (order) {
        const s = await this.prisma.storeSettings.findUnique({
          where: { tenantId: order.tenantId },
          select: { razorpayWebhookSecret: true },
        });
        if (s?.razorpayWebhookSecret?.trim()) secrets.push(s.razorpayWebhookSecret.trim());
      }
    } catch {
      /* invalid json → only platform secret */
    }
    return secrets.some((secret) => hmacMatches(secret, rawBody, signature.trim()));
  }

  async handleRazorpayEvent(event: string, payload: Record<string, unknown>) {
    const order = await this.findOrderForRazorpayPayload(payload);
    if (!order) return { ignored: true as const, orderId: undefined };

    const payment = (payload.payment as { entity?: Record<string, unknown> } | undefined)?.entity;
    const refund = (payload.refund as { entity?: Record<string, unknown> } | undefined)?.entity;

    if (event === 'payment.captured' || event === 'order.paid') {
      const rzpOrderId = String(payment?.order_id ?? order.razorpayOrderId ?? '');
      await this.confirmPayment(order.id, order.tenantId, {
        gatewayOrderId: rzpOrderId,
        paymentId: String(payment?.id ?? ''),
        signature: 'webhook',
      });
    } else if (event === 'payment.failed') {
      await this.markPaymentFailed(order.id, order.tenantId);
    } else if (event === 'refund.processed' || event === 'refund.created') {
      const refundedInr = Number(refund?.amount ?? 0) / 100;
      const paidOnline = paidOnlineAmount(order);
      if (paidOnline > 0 && refundedInr >= paidOnline - 0.5) {
        await this.cancel(order.id, order.tenantId, {
          reason: 'Refunded in Razorpay',
          refunded: true,
          notifyCustomer: true,
        });
      } else {
        await this.prisma.storeOrder.update({
          where: { id: order.id },
          data: { notes: appendNote(order.notes, `Partial refund ₹${refundedInr} in Razorpay`) },
        });
      }
    }
    return { ok: true as const, orderId: order.id };
  }

  private async findOrderForRazorpayPayload(payload: Record<string, unknown>) {
    const payment = (payload.payment as { entity?: Record<string, unknown> } | undefined)?.entity;
    const rzpOrder = (payload.order as { entity?: Record<string, unknown> } | undefined)?.entity;
    const rzpOrderId = String(payment?.order_id ?? rzpOrder?.id ?? '').trim();
    const notes = (payment?.notes ?? rzpOrder?.notes) as Record<string, unknown> | undefined;
    const storeOrderId = String(notes?.storeOrderId ?? '').trim();
    if (rzpOrderId) {
      const byRzp = await this.prisma.storeOrder.findFirst({
        where: { razorpayOrderId: rzpOrderId },
        include: { items: true },
      });
      if (byRzp) return byRzp;
    }
    if (/^[0-9a-f-]{36}$/i.test(storeOrderId)) {
      return this.prisma.storeOrder.findFirst({
        where: { id: storeOrderId },
        include: { items: true },
      });
    }
    return null;
  }

  // ───────────────────────── reconcile + auto-cancel ─────────────────────────

  /** Ask the gateway whether an unpaid order was actually paid. */
  async reconcileOrder(orderId: string, tenantId: string): Promise<'paid' | 'unpaid' | 'unknown'> {
    const order = await this.findOrThrow(orderId, tenantId);
    if (order.paymentStatus === 'PAID' || order.paymentStatus === 'PARTIAL') return 'paid';
    const settings = await this.prisma.storeSettings.findUnique({ where: { tenantId } });

    if (order.cashfreeOrderId) {
      const clientId = (settings?.cashfreeClientId || this.config.get('CASHFREE_CLIENT_ID') || '').trim();
      const clientSecret = (settings?.cashfreeClientSecret || this.config.get('CASHFREE_CLIENT_SECRET') || '').trim();
      if (!clientId || !clientSecret) return 'unknown';
      const sandbox =
        settings?.cashfreeSandbox !== false && this.config.get('CASHFREE_SANDBOX', 'true') !== 'false';
      const remote = await this.cashfree.fetchOrder({ clientId, clientSecret, sandbox }, order.cashfreeOrderId);
      const st = remote.orderStatus.toUpperCase();
      if (st === 'PAID' || st === 'SUCCESS') {
        await this.confirmPayment(order.id, tenantId, {
          gatewayOrderId: order.cashfreeOrderId,
          paymentId: `cf_sync_${Date.now()}`,
          signature: 'cashfree-reconcile',
        });
        return 'paid';
      }
      return 'unpaid';
    }

    if (order.razorpayOrderId) {
      const keyId = (settings?.razorpayKeyId || this.config.get('RAZORPAY_KEY_ID') || '').trim();
      const keySecret = (settings?.razorpayKeySecret || this.config.get('RAZORPAY_KEY_SECRET') || '').trim();
      if (!keyId || !keySecret) return 'unknown';
      const res = await fetch(
        `https://api.razorpay.com/v1/orders/${encodeURIComponent(order.razorpayOrderId)}/payments`,
        { headers: { Authorization: 'Basic ' + Buffer.from(`${keyId}:${keySecret}`).toString('base64') } },
      );
      if (!res.ok) return 'unknown';
      const body = (await res.json()) as { items?: Array<Record<string, unknown>> };
      const captured = (body.items ?? []).find((p) => p.status === 'captured');
      if (captured) {
        await this.confirmPayment(order.id, tenantId, {
          gatewayOrderId: order.razorpayOrderId,
          paymentId: String(captured.id ?? ''),
          signature: 'razorpay-reconcile',
        });
        return 'paid';
      }
      return 'unpaid';
    }
    return 'unpaid';
  }

  async sweep() {
    if (this.sweeping) return;
    this.sweeping = true;
    try {
      await this.reconcileRecent();
      await this.autoCancelUnpaid();
      await this.retryMetaPurchases();
    } catch (e) {
      this.logger.warn(`order sweep: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      this.sweeping = false;
    }
  }

  /**
   * Paid orders whose Purchase never reached Meta (token missing at the time, Meta down, …).
   * Meta drops events older than 7 days, so only the last 6 days are retried.
   */
  private async retryMetaPurchases() {
    const now = Date.now();
    const orders = await this.prisma.storeOrder.findMany({
      where: {
        metaCapiSentAt: null,
        status: { not: 'CANCELLED' },
        paymentStatus: { in: ['PAID', 'PARTIAL'] },
        createdAt: { gte: new Date(now - 6 * 24 * 3600_000), lte: new Date(now - 10 * 60_000) },
      },
      select: { id: true, tenantId: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    for (const o of orders) {
      const last = this.metaRetryAt.get(o.id) ?? 0;
      if (now - last < 3600_000) continue;
      this.metaRetryAt.set(o.id, now);
      await this.metaCapi.sendPurchaseForOrder(o.id, o.tenantId, o.createdAt).catch(() => undefined);
    }
    if (this.metaRetryAt.size > 500) this.metaRetryAt.clear();
  }

  /** Orders where checkout started in the last 72h but we never heard back. */
  private async reconcileRecent() {
    const orders = await this.prisma.storeOrder.findMany({
      where: {
        paymentStatus: { in: ['PENDING', 'FAILED'] },
        OR: [{ razorpayOrderId: { not: null } }, { cashfreeOrderId: { not: null } }],
        createdAt: { gte: new Date(Date.now() - 72 * 3600_000) },
        updatedAt: { lte: new Date(Date.now() - 3 * 60_000) },
      },
      select: { id: true, tenantId: true, orderNumber: true },
      orderBy: { createdAt: 'desc' },
      take: 40,
    });
    for (const o of orders) {
      try {
        const r = await this.reconcileOrder(o.id, o.tenantId);
        if (r === 'paid') this.logger.log(`Reconciled ${o.orderNumber}: payment found`);
      } catch (e) {
        this.logger.warn(`reconcile ${o.orderNumber}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
  }

  private async autoCancelUnpaid() {
    const stores = await this.prisma.storeSettings.findMany({
      where: { unpaidAutoCancelHours: { gt: 0 } },
      select: { tenantId: true, unpaidAutoCancelHours: true },
    });
    for (const s of stores) {
      const cutoff = new Date(Date.now() - s.unpaidAutoCancelHours * 3600_000);
      const stale = await this.prisma.storeOrder.findMany({
        where: {
          tenantId: s.tenantId,
          status: 'PENDING',
          paymentStatus: { in: ['PENDING', 'FAILED'] },
          createdAt: { lte: cutoff },
        },
        select: { id: true, orderNumber: true },
        take: 50,
      });
      for (const o of stale) {
        try {
          const r = await this.reconcileOrder(o.id, s.tenantId).catch(() => 'unknown' as const);
          if (r === 'paid') continue;
          await this.cancel(o.id, s.tenantId, {
            reason: `Payment not completed within ${s.unpaidAutoCancelHours}h`,
          });
          this.logger.log(`Auto-cancelled unpaid order ${o.orderNumber}`);
        } catch (e) {
          this.logger.warn(`auto-cancel ${o.orderNumber}: ${e instanceof Error ? e.message : String(e)}`);
        }
      }
    }
  }

  // ───────────────────────── helpers ─────────────────────────

  private async findOrThrow(orderId: string, tenantId: string): Promise<OrderWithItems> {
    const order = await this.prisma.storeOrder.findFirst({
      where: { id: orderId, tenantId },
      include: { items: true },
    });
    if (!order) throw new NotFoundException('Order not found');
    return order;
  }

  /**
   * Take stock for a paid order. Never throws for shortage — the money is already captured,
   * so we confirm the order and flag the short lines for the admin instead.
   */
  private async deductStock(
    tx: Prisma.TransactionClient,
    order: OrderWithItems,
    tenantId: string,
  ): Promise<string[]> {
    const shortages: string[] = [];
    const settings = await tx.storeSettings.findUnique({
      where: { tenantId },
      select: { ecommerceWarehouseId: true },
    });
    const warehouseId = settings?.ecommerceWarehouseId ?? null;

    for (const item of order.items) {
      const product = await tx.storeProduct.findFirst({
        where: { id: item.productId, tenantId },
        select: { fulfillmentType: true, tenantProductVariantId: true },
      });
      if (!product) {
        shortages.push(`${item.name} (product removed)`);
        continue;
      }
      if (product.fulfillmentType === 'DROPSHIP') continue;

      const updated = await tx.storeProduct.updateMany({
        where: { id: item.productId, tenantId, stock: { gte: item.quantity } },
        data: { stock: { decrement: item.quantity } },
      });
      if (updated.count === 0) {
        shortages.push(`${item.name} ×${item.quantity}`);
        continue;
      }

      if (warehouseId && product.tenantProductVariantId) {
        const key = {
          tenantId_warehouseId_tenantProductVariantId: {
            tenantId,
            warehouseId,
            tenantProductVariantId: product.tenantProductVariantId,
          },
        };
        const balance = await tx.stockBalance.findUnique({ where: key });
        const onHand = Number(balance?.quantityOnHand ?? 0);
        if (!balance || onHand < item.quantity) {
          shortages.push(`${item.name} (warehouse ${onHand})`);
          continue;
        }
        const newQty = onHand - item.quantity;
        await tx.stockBalance.update({ where: key, data: { quantityOnHand: newQty } });
        await tx.stockLedgerEntry.create({
          data: {
            tenantId,
            warehouseId,
            tenantProductVariantId: product.tenantProductVariantId,
            entryType: StockEntryType.SALE,
            entryDate: new Date(),
            quantityIn: 0,
            quantityOut: item.quantity,
            balanceAfter: newQty,
            notes: `D2C order ${order.orderNumber}`,
          },
        });
      }
    }
    return shortages;
  }
}

export function appendNote(existing: string | null | undefined, line: string) {
  const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
  return [existing?.trim(), `[${stamp}] ${line}`].filter(Boolean).join('\n').slice(0, 4000);
}

/** Money we actually took online for this order (full total, or the COD prepay). */
export function paidOnlineAmount(order: {
  paymentMethod: string;
  paymentStatus: string;
  total: unknown;
  codPrepaidAmount: unknown;
}) {
  if (order.paymentMethod === 'COD') return Number(order.codPrepaidAmount) || 0;
  return order.paymentStatus === 'PAID' || order.paymentStatus === 'REFUNDED'
    ? Number(order.total) || 0
    : 0;
}

function hmacMatches(secret: string, body: string, signature: string) {
  const expected = createHmac('sha256', secret).update(body).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}
