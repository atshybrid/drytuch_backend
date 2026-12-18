import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'crypto';
import { RazorpayCreateDto, RazorpayVerifyDto } from '../dto/storefront.dto';
import { CashfreePgClient } from '../../manufacturing/cashfree-pg.client';
import type { CashfreePgCredentials } from '../../manufacturing/manufacturing-payment-collect-config.util';
import { verifyCashfreeWebhookSignature } from '../../cashfree-pos/cashfree-webhook-signature.util';
import { StoreOrdersService } from './store-orders.service';
import { StoreSettingsService } from './store-settings.service';
import { StoreSupplierService } from './store-supplier.service';
import { StoreOrderLifecycleService, paidOnlineAmount } from './store-order-lifecycle.service';

@Injectable()
export class StorePaymentsService {
  private readonly logger = new Logger(StorePaymentsService.name);
  private readonly cashfree = new CashfreePgClient();

  constructor(
    private readonly settings: StoreSettingsService,
    private readonly orders: StoreOrdersService,
    private readonly suppliers: StoreSupplierService,
    private readonly config: ConfigService,
    private readonly lifecycle: StoreOrderLifecycleService,
  ) {}

  private async getRazorpayConfig() {
    const { keyId, keySecret, webhookSecret } =
      await this.settings.getRazorpayCredentials();
    if (!keyId || !keySecret) {
      throw new ServiceUnavailableException(
        'Razorpay not configured. Set keys in Store Settings or RAZORPAY_* env vars.',
      );
    }
    return { keyId, keySecret, webhookSecret };
  }

  private async getCashfreeConfig(): Promise<CashfreePgCredentials> {
    const { clientId, clientSecret } = await this.settings.getCashfreeCredentials();
    if (!clientId || !clientSecret) {
      throw new ServiceUnavailableException(
        'Cashfree not configured. Set PG keys in Store Settings or CASHFREE_* env vars.',
      );
    }
    const { sandbox } = await this.settings.getCashfreeCredentials();
    return { clientId, clientSecret, sandbox };
  }

  private paymentAmountInr(order: {
    total: unknown;
    paymentMethod?: string | null;
    paymentStatus?: string | null;
    codPrepayRequired?: unknown;
  }) {
    let amountInr = Number(order.total);
    if (order.paymentMethod === 'COD') {
      if (order.paymentStatus === 'PARTIAL') {
        throw new BadRequestException('COD prepay already received');
      }
      const prepay = Number(order.codPrepayRequired) || 0;
      if (prepay <= 0) {
        throw new BadRequestException('COD prepay amount missing on order');
      }
      amountInr = prepay;
    }
    return amountInr;
  }

  private cashfreeOrderIdForStore(orderNumber: string, orderId: string) {
    const base = `ec_${orderNumber}`.replace(/[^a-zA-Z0-9_-]/g, '_');
    return base.length > 45 ? `ec_${orderId.replace(/-/g, '').slice(0, 40)}` : base;
  }

  /** Unified checkout session — Razorpay or Cashfree from store settings. */
  async createPaymentSession(dto: RazorpayCreateDto) {
    const gateway = await this.settings.resolveCheckoutGateway();
    if (gateway === 'CASHFREE') {
      return this.createCashfreeSession(dto);
    }
    return this.createRazorpayOrder(dto);
  }

  async createRazorpayOrder(dto: RazorpayCreateDto) {
    const gateway = await this.settings.resolveCheckoutGateway();
    if (gateway === 'CASHFREE') {
      throw new BadRequestException(
        'This store uses Cashfree. Call /api/payments/create instead.',
      );
    }
    const { keyId, keySecret } = await this.getRazorpayConfig();
    const order = await this.orders.findById(dto.orderId);

    if (order.paymentStatus === 'PAID') {
      throw new BadRequestException('Order already paid');
    }

    const amountInr = this.paymentAmountInr(order);
    const amountPaise = Math.round(amountInr * 100);

    const res = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization:
          'Basic ' + Buffer.from(`${keyId}:${keySecret}`).toString('base64'),
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt: order.orderNumber,
        notes: { storeOrderId: order.id },
      }),
    });

    const body = (await res.json()) as {
      id?: string;
      error?: { description?: string };
    };
    if (!res.ok || !body.id) {
      this.logger.error(
        `Razorpay order create failed for ${order.orderNumber}: ${JSON.stringify(body)}`,
      );
      throw new BadRequestException(
        body.error?.description ?? 'Failed to create Razorpay order',
      );
    }

    await this.orders.attachRazorpayOrderId(dto.orderId, body.id);

    return {
      gateway: 'RAZORPAY' as const,
      razorpayOrderId: body.id,
      amount: amountPaise,
      currency: 'INR',
      orderNumber: order.orderNumber,
      keyId,
    };
  }

  async createCashfreeSession(dto: RazorpayCreateDto) {
    const cred = await this.getCashfreeConfig();
    const order = await this.orders.findById(dto.orderId);

    if (order.paymentStatus === 'PAID') {
      throw new BadRequestException('Order already paid');
    }
    if (order.paymentMethod === 'COD' && order.paymentStatus === 'PARTIAL') {
      throw new BadRequestException('COD prepay already received');
    }

    const amountInr = this.paymentAmountInr(order);
    const cfOrderId = this.cashfreeOrderIdForStore(order.orderNumber, order.id);

    const apiBase = (
      this.config.get<string>('PUBLIC_API_URL') ||
      this.config.get<string>('NEXT_PUBLIC_API_URL') ||
      ''
    ).replace(/\/$/, '');
    const notifyUrl = apiBase ? `${apiBase}/api/payments/cashfree/webhook` : undefined;
    const returnUrl = dto.returnUrl?.trim() || undefined;

    const created = await this.cashfree.createOrder(cred, {
      orderId: cfOrderId,
      amountInr,
      customerPhone: order.customerPhone,
      customerEmail: order.customerEmail,
      customerName: order.customerName,
      returnUrl,
      notifyUrl,
    });

    await this.orders.attachCashfreeOrderId(dto.orderId, cfOrderId);

    return {
      gateway: 'CASHFREE' as const,
      cashfreeOrderId: cfOrderId,
      paymentSessionId: created.paymentSessionId,
      cashfreeMode: cred.sandbox ? 'sandbox' : 'production',
      amount: Math.round(amountInr * 100),
      amountInr,
      currency: 'INR',
      orderNumber: order.orderNumber,
    };
  }

  async syncCashfreePayment(orderId: string) {
    const cred = await this.getCashfreeConfig();
    const storeOrder = await this.orders.findById(orderId);
    const cfId = storeOrder.cashfreeOrderId;
    if (!cfId) {
      throw new BadRequestException('No Cashfree checkout started for this order');
    }

    if (
      storeOrder.paymentStatus === 'PAID' ||
      (storeOrder.paymentMethod === 'COD' && storeOrder.paymentStatus === 'PARTIAL')
    ) {
      return {
        paymentStatus: storeOrder.paymentStatus,
        orderNumber: storeOrder.orderNumber,
      };
    }

    const remote = await this.cashfree.fetchOrder(cred, cfId);
    const status = remote.orderStatus.toUpperCase();
    if (status === 'PAID' || status === 'SUCCESS') {
      const paid = await this.orders.markPaid(
        storeOrder.id,
        cfId,
        `cf_sync_${Date.now()}`,
        'cashfree-poll',
        storeOrder.tenantId,
      );
      await this.afterOrderPaid(paid.id);
      return {
        paymentStatus: paid.paymentStatus,
        orderNumber: paid.orderNumber,
      };
    }

    return {
      paymentStatus: storeOrder.paymentStatus,
      orderNumber: storeOrder.orderNumber,
      cashfreeOrderStatus: remote.orderStatus,
    };
  }

  async verifyPayment(dto: RazorpayVerifyDto) {
    const { keySecret } = await this.getRazorpayConfig();
    const storeOrder = await this.orders.findById(dto.orderId);

    if (storeOrder.razorpayOrderId && storeOrder.razorpayOrderId !== dto.razorpayOrderId) {
      throw new BadRequestException('Razorpay order mismatch');
    }

    const expected = createHmac('sha256', keySecret)
      .update(`${dto.razorpayOrderId}|${dto.razorpayPaymentId}`)
      .digest('hex');

    const a = Buffer.from(expected);
    const b = Buffer.from(dto.razorpaySignature);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      await this.orders.markPaymentFailed(dto.orderId);
      throw new BadRequestException('Invalid payment signature');
    }

    const paid = await this.orders.markPaid(
      dto.orderId,
      dto.razorpayOrderId,
      dto.razorpayPaymentId,
      dto.razorpaySignature,
    );

    await this.afterOrderPaid(paid.id);

    return {
      orderNumber: paid.orderNumber,
      paymentStatus: paid.paymentStatus,
    };
  }

  private afterOrderPaid(orderId: string) {
    void this.suppliers.notifyForPaidOrderId(orderId).catch(() => undefined);
  }

  /** Live Razorpay order + payment attempts (admin). */
  async fetchRazorpayStatus(orderId: string) {
    const gateway = await this.settings.resolveCheckoutGateway();
    if (gateway === 'CASHFREE') {
      return this.fetchCashfreeStatus(orderId);
    }
    const { keyId, keySecret } = await this.getRazorpayConfig();
    const storeOrder = await this.orders.findById(orderId);

    if (!storeOrder.razorpayOrderId) {
      return {
        gateway: 'RAZORPAY',
        synced: false,
        message: 'No Razorpay checkout started for this order',
        store: {
          paymentStatus: storeOrder.paymentStatus,
          razorpayOrderId: null,
          razorpayPaymentId: storeOrder.razorpayPaymentId,
        },
      };
    }

    const auth =
      'Basic ' + Buffer.from(`${keyId}:${keySecret}`).toString('base64');
    const rzpOrderId = storeOrder.razorpayOrderId;

    const [orderRes, payRes] = await Promise.all([
      fetch(`https://api.razorpay.com/v1/orders/${rzpOrderId}`, {
        headers: { Authorization: auth },
      }),
      fetch(`https://api.razorpay.com/v1/orders/${rzpOrderId}/payments`, {
        headers: { Authorization: auth },
      }),
    ]);

    const rzpOrder = (await orderRes.json()) as Record<string, unknown>;
    const payBody = (await payRes.json()) as {
      items?: Array<Record<string, unknown>>;
    };

    if (!orderRes.ok) {
      throw new BadRequestException(
        (rzpOrder.error as { description?: string })?.description ??
          'Could not fetch Razorpay order',
      );
    }

    const payments = (payBody.items ?? []).map((p) => ({
      id: String(p.id ?? ''),
      status: String(p.status ?? ''),
      method: String(p.method ?? ''),
      amount: Number(p.amount ?? 0) / 100,
      captured: Boolean(p.captured),
      email: (p.email as string) ?? null,
      contact: (p.contact as string) ?? null,
      createdAt: p.created_at
        ? new Date(Number(p.created_at) * 1000).toISOString()
        : null,
    }));

    const captured = payments.find((p) => p.status === 'captured' || p.captured);

    return {
      gateway: 'RAZORPAY',
      synced: true,
      razorpayOrder: {
        id: String(rzpOrder.id ?? rzpOrderId),
        status: String(rzpOrder.status ?? ''),
        amount: Number(rzpOrder.amount ?? 0) / 100,
        amountPaid: Number(rzpOrder.amount_paid ?? 0) / 100,
        currency: String(rzpOrder.currency ?? 'INR'),
        receipt: String(rzpOrder.receipt ?? ''),
        createdAt: rzpOrder.created_at
          ? new Date(Number(rzpOrder.created_at) * 1000).toISOString()
          : null,
      },
      payments,
      latestPayment: captured ?? payments[0] ?? null,
      store: {
        paymentStatus: storeOrder.paymentStatus,
        razorpayOrderId: storeOrder.razorpayOrderId,
        razorpayPaymentId: storeOrder.razorpayPaymentId,
      },
      dashboardUrl: `https://dashboard.razorpay.com/app/orders/${rzpOrderId}`,
    };
  }

  async fetchCashfreeStatus(orderId: string) {
    const cred = await this.getCashfreeConfig();
    const storeOrder = await this.orders.findById(orderId);
    if (!storeOrder.cashfreeOrderId) {
      return {
        gateway: 'CASHFREE',
        synced: false,
        message: 'No Cashfree checkout started for this order',
        store: { paymentStatus: storeOrder.paymentStatus },
      };
    }
    const remote = await this.cashfree.fetchOrder(cred, storeOrder.cashfreeOrderId);
    return {
      gateway: 'CASHFREE',
      synced: true,
      cashfreeOrder: remote,
      store: {
        paymentStatus: storeOrder.paymentStatus,
        cashfreeOrderId: storeOrder.cashfreeOrderId,
        cashfreePaymentId: storeOrder.cashfreePaymentId,
      },
    };
  }

  /** Platform secret or the owning store's secret (webhooks may arrive on any host). */
  verifyWebhookSignature(rawBody: string, signature: string): Promise<boolean> {
    return this.lifecycle.verifyRazorpayWebhook(rawBody, signature);
  }

  /**
   * Cancel an order from admin. If money was taken online and refundMoney is on,
   * refund it through the gateway first (Razorpay API); Cashfree refunds go via its dashboard.
   */
  async cancelOrRefund(orderId: string, opts: { refundMoney?: boolean; reason?: string }) {
    const order = await this.orders.findById(orderId);
    const paidOnline = paidOnlineAmount(order);
    const wantRefund = opts.refundMoney !== false && paidOnline > 0 && order.paymentStatus !== 'REFUNDED';
    let refund: { id: string; amount: number } | null = null;
    let manualRefundNeeded = false;

    if (wantRefund) {
      const isCashfree = Boolean(order.cashfreeOrderId) || (order.razorpayOrderId ?? '').startsWith('ec_');
      if (isCashfree || !order.razorpayPaymentId?.startsWith('pay_')) {
        manualRefundNeeded = true;
      } else {
        const { keyId, keySecret } = await this.getRazorpayConfig();
        const res = await fetch(
          `https://api.razorpay.com/v1/payments/${encodeURIComponent(order.razorpayPaymentId)}/refund`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: 'Basic ' + Buffer.from(`${keyId}:${keySecret}`).toString('base64'),
            },
            body: JSON.stringify({
              amount: Math.round(paidOnline * 100),
              speed: 'normal',
              notes: { storeOrderId: order.id, orderNumber: order.orderNumber },
            }),
          },
        );
        const body = (await res.json()) as { id?: string; amount?: number; error?: { description?: string } };
        if (!res.ok || !body.id) {
          throw new BadRequestException(
            `Razorpay refund failed: ${body.error?.description ?? res.status}. Order not cancelled.`,
          );
        }
        refund = { id: body.id, amount: Number(body.amount ?? 0) / 100 };
      }
    }

    const reason =
      opts.reason?.trim() ||
      (refund ? `Refunded ₹${refund.amount} (${refund.id})` : wantRefund ? 'Cancelled — refund in gateway dashboard' : 'Cancelled by store');
    const result = await this.orders.cancelAdmin(orderId, {
      refunded: Boolean(refund) || (wantRefund && manualRefundNeeded),
      reason,
    });
    return { ...result, refund, manualRefundNeeded };
  }

  async verifyCashfreeWebhook(
    rawBody: string,
    timestamp: string | undefined,
    signature: string | undefined,
  ) {
    const payload = JSON.parse(rawBody) as Record<string, unknown>;
    const order = await this.resolveStoreOrderFromCashfreePayload(payload);
    if (!order) {
      throw new NotFoundException('Store order not found for webhook');
    }
    const tenantSettings = await this.settings.getCashfreeCredentialsForTenant(
      order.tenantId,
    );
    const secret = tenantSettings.webhookSecret || tenantSettings.clientSecret;
    if (!secret) {
      throw new BadRequestException('Cashfree webhook secret not configured');
    }
    const result = verifyCashfreeWebhookSignature(rawBody, timestamp, signature, secret);
    if (!result.ok) {
      throw new BadRequestException(result.reason);
    }
    return payload;
  }

  private async resolveStoreOrderFromCashfreePayload(payload: Record<string, unknown>) {
    const data =
      payload.data && typeof payload.data === 'object'
        ? (payload.data as Record<string, unknown>)
        : payload;
    const orderBlock =
      data.order && typeof data.order === 'object'
        ? (data.order as Record<string, unknown>)
        : data;
    const cfOrderId = String(
      orderBlock.order_id ??
        orderBlock.orderId ??
        data.order_id ??
        data.orderId ??
        '',
    ).trim();
    if (!cfOrderId) return null;
    return this.orders.findByCashfreeOrderIdGlobal(cfOrderId);
  }

  async handleCashfreeWebhookPayload(payload: Record<string, unknown>) {
    const order = await this.resolveStoreOrderFromCashfreePayload(payload);
    if (!order) return;

    const data =
      payload.data && typeof payload.data === 'object'
        ? (payload.data as Record<string, unknown>)
        : payload;
    const payment =
      data.payment && typeof data.payment === 'object'
        ? (data.payment as Record<string, unknown>)
        : data;
    const paymentStatus = String(
      payment.payment_status ?? payment.paymentStatus ?? data.payment_status ?? '',
    ).toUpperCase();
    const cfPaymentId = String(payment.cf_payment_id ?? payment.payment_id ?? 'webhook');

    if (
      paymentStatus === 'SUCCESS' ||
      paymentStatus === 'PAID' ||
      String(data.order_status ?? '').toUpperCase() === 'PAID'
    ) {
      if (
        order.paymentStatus !== 'PAID' &&
        !(order.paymentMethod === 'COD' && order.paymentStatus === 'PARTIAL')
      ) {
        await this.orders.markPaid(
          order.id,
          order.cashfreeOrderId ?? '',
          cfPaymentId,
          'cashfree-webhook',
          order.tenantId,
        );
        await this.afterOrderPaid(order.id);
      }
    }
  }

  async handleWebhookEvent(event: string, payload: Record<string, unknown>) {
    const result = await this.lifecycle.handleRazorpayEvent(event, payload);
    if (result.orderId && (event === 'payment.captured' || event === 'order.paid')) {
      this.afterOrderPaid(result.orderId);
    }
    return result;
  }
}
