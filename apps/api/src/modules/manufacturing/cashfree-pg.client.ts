import { BadRequestException, Logger } from '@nestjs/common';
import type { CashfreePgCredentials } from './manufacturing-payment-collect-config.util';

const API_VERSION = '2025-01-01';
const API_VERSION_FALLBACK = '2026-01-01';

function istExpiryMinutesFromNow(minutes: number): string {
  const ms = Date.now() + minutes * 60 * 1000 - 5000;
  const parts = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(new Date(ms));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00';
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}:${get('second')}+05:30`;
}

export type CashfreeCreateOrderResult = {
  cfOrderId: string;
  orderId: string;
  paymentSessionId: string;
  orderAmount: number;
  raw: Record<string, unknown>;
};

export type CashfreeUpiQrResult = {
  paymentSessionId: string;
  qrBase64: string | null;
  qrUrl: string | null;
  cfPaymentId: string | null;
  paymentStatus: string | null;
  raw: Record<string, unknown>;
};

export type CashfreeOrderStatusResult = {
  orderId: string;
  orderStatus: string;
  orderAmount: number;
  raw: Record<string, unknown>;
};

function baseUrl(sandbox: boolean) {
  return sandbox ? 'https://sandbox.cashfree.com/pg' : 'https://api.cashfree.com/pg';
}

function headers(cred: CashfreePgCredentials, idempotencyKey?: string, apiVersion = API_VERSION) {
  const h: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-api-version': apiVersion,
    'x-client-id': cred.clientId,
    'x-client-secret': cred.clientSecret,
  };
  if (idempotencyKey) h['x-idempotency-key'] = idempotencyKey;
  return h;
}

async function parseJson(res: Response): Promise<Record<string, unknown>> {
  const text = await res.text();
  try {
    return text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    return { message: text };
  }
}

const PG_KEY_HINT =
  'Use Payment Gateway → Developers → Test API Keys (not Payouts). Sandbox keys only with Environment = Sandbox.';

function errMessage(body: Record<string, unknown>, fallback: string) {
  const type = typeof body.type === 'string' ? body.type : '';
  const msg = body.message ?? body.error_description ?? body.error;
  const msgStr = typeof msg === 'string' ? msg : '';
  if (type === 'authentication_error' || (msgStr && /authentication/i.test(msgStr))) {
    return `Cashfree authentication failed. ${PG_KEY_HINT}`;
  }
  if (msgStr && /orders\/pay|order pay|not enabled|not approved|s2s/i.test(msgStr)) {
    return (
      `${msgStr} ` +
      'Your Client ID/secret are accepted, but UPI QR needs Cashfree to enable Order Pay (S2S) on this merchant — email care@cashfree.com or use Environment = Sandbox with Test API keys to try QR here.'
    );
  }
  if (msgStr.trim()) return msgStr;
  const err = body.error;
  if (err && typeof err === 'object' && typeof (err as { message?: string }).message === 'string') {
    return (err as { message: string }).message;
  }
  return fallback;
}

export class CashfreePgClient {
  private readonly log = new Logger(CashfreePgClient.name);

  async createOrder(
    cred: CashfreePgCredentials,
    input: {
      orderId: string;
      amountInr: number;
      customerPhone?: string;
      customerEmail?: string;
      customerName?: string;
      returnUrl?: string;
      notifyUrl?: string;
    },
  ): Promise<CashfreeCreateOrderResult> {
    if (!cred.clientSecret?.trim()) {
      throw new BadRequestException('Cashfree client secret is not configured');
    }
    const amount = Math.round(input.amountInr * 100) / 100;
    if (amount < 1) throw new BadRequestException('Order amount must be at least ₹1');

    const body: Record<string, unknown> = {
      order_id: input.orderId,
      order_amount: amount,
      order_currency: 'INR',
      customer_details: {
        customer_id: `mfg_${input.orderId}`.slice(0, 50),
        customer_phone: input.customerPhone?.trim() || '9999999999',
        customer_email: input.customerEmail?.trim() || 'payments@gumasta.local',
        customer_name: input.customerName?.trim() || 'Branch customer',
      },
    };
    if (input.returnUrl || input.notifyUrl) {
      body.order_meta = {
        ...(input.returnUrl ? { return_url: input.returnUrl } : {}),
        ...(input.notifyUrl ? { notify_url: input.notifyUrl } : {}),
      };
    }

    const res = await fetch(`${baseUrl(cred.sandbox)}/orders`, {
      method: 'POST',
      headers: headers(cred, input.orderId),
      body: JSON.stringify(body),
    });
    const json = await parseJson(res);
    if (!res.ok) {
      this.log.warn(`Create order failed: ${JSON.stringify(json)}`);
      throw new BadRequestException(errMessage(json, 'Cashfree create order failed'));
    }

    const paymentSessionId =
      typeof json.payment_session_id === 'string'
        ? json.payment_session_id
        : typeof json.payment_sessions_id === 'string'
          ? json.payment_sessions_id
          : '';
    if (!paymentSessionId) {
      throw new BadRequestException('Cashfree did not return payment_session_id');
    }

    return {
      cfOrderId: String(json.cf_order_id ?? ''),
      orderId: input.orderId,
      paymentSessionId,
      orderAmount: amount,
      raw: json,
    };
  }

  async createUpiQr(
    cred: CashfreePgCredentials,
    paymentSessionId: string,
  ): Promise<CashfreeUpiQrResult> {
    const expiry = istExpiryMinutesFromNow(3);
    const body = {
      payment_session_id: paymentSessionId,
      transaction_expiry_time: expiry,
      payment_method: { upi: { channel: 'qrcode' } },
    };

    for (const ver of [API_VERSION, API_VERSION_FALLBACK]) {
      const res = await fetch(`${baseUrl(cred.sandbox)}/orders/sessions`, {
        method: 'POST',
        headers: headers(cred, undefined, ver),
        body: JSON.stringify(body),
      });
      const json = await parseJson(res);
      if (res.ok) {
        return this.parseUpiQrResponse(json, paymentSessionId);
      }
      const msg = errMessage(json, 'Cashfree UPI QR failed');
      const orderPayBlocked = /orders\/pay|order pay|not enabled|not approved/i.test(msg);
      if (orderPayBlocked) {
        this.log.warn(`Order Pay UPI QR blocked (${ver}): ${JSON.stringify(json)}`);
        throw new BadRequestException(msg);
      }
      if (ver === API_VERSION_FALLBACK) {
        this.log.warn(`Order pay UPI QR failed: ${JSON.stringify(json)}`);
        throw new BadRequestException(msg);
      }
    }
    throw new BadRequestException('Cashfree UPI QR failed');
  }

  private parseUpiQrResponse(
    json: Record<string, unknown>,
    paymentSessionId: string,
  ): CashfreeUpiQrResult {
    const data =
      json.data && typeof json.data === 'object' ? (json.data as Record<string, unknown>) : json;
    const payload =
      data.payload && typeof data.payload === 'object'
        ? (data.payload as Record<string, unknown>)
        : data;

    const qrBase64 =
      typeof payload.qrcode === 'string'
        ? payload.qrcode
        : typeof data.qrcode === 'string'
          ? data.qrcode
          : null;
    const qrUrl =
      typeof data.url === 'string'
        ? data.url
        : typeof payload.url === 'string'
          ? payload.url
          : null;

    return {
      paymentSessionId,
      qrBase64,
      qrUrl,
      cfPaymentId: typeof json.cf_payment_id === 'string' ? json.cf_payment_id : null,
      paymentStatus: typeof json.payment_status === 'string' ? json.payment_status : null,
      raw: json,
    };
  }

  async fetchOrder(cred: CashfreePgCredentials, orderId: string): Promise<CashfreeOrderStatusResult> {
    const res = await fetch(`${baseUrl(cred.sandbox)}/orders/${encodeURIComponent(orderId)}`, {
      method: 'GET',
      headers: headers(cred),
    });
    const json = await parseJson(res);
    if (!res.ok) {
      this.log.warn(`Fetch order failed: ${JSON.stringify(json)}`);
      throw new BadRequestException(errMessage(json, 'Cashfree order lookup failed'));
    }
    const amount =
      typeof json.order_amount === 'number'
        ? json.order_amount
        : typeof json.order_amount === 'string'
          ? Number(json.order_amount)
          : 0;
    const status =
      typeof json.order_status === 'string'
        ? json.order_status
        : typeof json.status === 'string'
          ? json.status
          : '';
    return {
      orderId,
      orderStatus: status,
      orderAmount: amount,
      raw: json,
    };
  }
}
