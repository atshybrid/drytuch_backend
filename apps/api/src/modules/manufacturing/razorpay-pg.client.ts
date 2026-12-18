import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'crypto';

export type RazorpayCredentials = {
  keyId: string;
  keySecret: string;
};

export type RazorpayOrder = {
  id: string;
  amount: number;
  currency: string;
  status: string;
  receipt?: string;
  notes?: Record<string, string>;
};

type RazorpayErrorBody = {
  error?: { description?: string; code?: string };
};

function authHeader(cred: RazorpayCredentials) {
  return 'Basic ' + Buffer.from(`${cred.keyId}:${cred.keySecret}`).toString('base64');
}

function throwRazorpayHttp(status: number, body: RazorpayErrorBody, fallback: string): never {
  const msg = body.error?.description || fallback;
  if (status === 401) {
    throw new UnauthorizedException(msg || 'Razorpay authentication failed');
  }
  if (status >= 500) {
    throw new BadRequestException(msg || 'Razorpay is unavailable');
  }
  throw new BadRequestException(msg);
}

export class RazorpayPgClient {
  private readonly base = 'https://api.razorpay.com/v1';

  async ping(cred: RazorpayCredentials): Promise<{ mode: 'test' | 'live' }> {
    const res = await fetch(`${this.base}/orders?count=1`, {
      headers: { Authorization: authHeader(cred) },
    });
    const body = (await res.json().catch(() => ({}))) as RazorpayErrorBody;
    if (!res.ok) {
      throwRazorpayHttp(res.status, body, 'Razorpay rejected these keys');
    }
    return { mode: cred.keyId.startsWith('rzp_live') ? 'live' : 'test' };
  }

  async createOrder(
    cred: RazorpayCredentials,
    opts: { amountPaise: number; currency?: string; receipt: string; notes?: Record<string, string> },
  ): Promise<RazorpayOrder> {
    const res = await fetch(`${this.base}/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: authHeader(cred),
      },
      body: JSON.stringify({
        amount: opts.amountPaise,
        currency: opts.currency ?? 'INR',
        receipt: opts.receipt.slice(0, 40),
        notes: opts.notes,
      }),
    });
    const body = (await res.json()) as RazorpayOrder & RazorpayErrorBody;
    if (!res.ok || !body.id) {
      throwRazorpayHttp(res.status, body, 'Failed to create Razorpay order');
    }
    return {
      id: body.id,
      amount: Number(body.amount),
      currency: body.currency || 'INR',
      status: body.status,
      receipt: body.receipt,
      notes: body.notes,
    };
  }

  async fetchOrder(cred: RazorpayCredentials, orderId: string): Promise<RazorpayOrder> {
    const res = await fetch(`${this.base}/orders/${encodeURIComponent(orderId)}`, {
      headers: { Authorization: authHeader(cred) },
    });
    const body = (await res.json()) as RazorpayOrder & RazorpayErrorBody;
    if (!res.ok || !body.id) {
      throwRazorpayHttp(res.status, body, 'Failed to fetch Razorpay order');
    }
    return {
      id: body.id,
      amount: Number(body.amount),
      currency: body.currency || 'INR',
      status: body.status,
      receipt: body.receipt,
      notes: body.notes,
    };
  }

  async fetchPayment(
    cred: RazorpayCredentials,
    paymentId: string,
  ): Promise<{ id: string; status: string; amount: number; orderId?: string; captured: boolean }> {
    const res = await fetch(`${this.base}/payments/${encodeURIComponent(paymentId)}`, {
      headers: { Authorization: authHeader(cred) },
    });
    const body = (await res.json()) as {
      id?: string;
      status?: string;
      amount?: number;
      order_id?: string;
      captured?: boolean;
    } & RazorpayErrorBody;
    if (!res.ok || !body.id) {
      throwRazorpayHttp(res.status, body, 'Failed to fetch Razorpay payment');
    }
    return {
      id: body.id,
      status: String(body.status ?? ''),
      amount: Number(body.amount ?? 0),
      orderId: body.order_id,
      captured: body.captured === true || String(body.status).toLowerCase() === 'captured',
    };
  }

  async listOrderPayments(
    cred: RazorpayCredentials,
    orderId: string,
  ): Promise<Array<{ id: string; status: string; amount: number; captured: boolean }>> {
    const res = await fetch(`${this.base}/orders/${encodeURIComponent(orderId)}/payments`, {
      headers: { Authorization: authHeader(cred) },
    });
    const body = (await res.json()) as {
      items?: Array<{ id?: string; status?: string; amount?: number; captured?: boolean }>;
    } & RazorpayErrorBody;
    if (!res.ok) {
      throwRazorpayHttp(res.status, body, 'Failed to list Razorpay payments');
    }
    return (body.items ?? [])
      .filter((p) => p.id)
      .map((p) => ({
        id: String(p.id),
        status: String(p.status ?? ''),
        amount: Number(p.amount ?? 0),
        captured: p.captured === true || String(p.status).toLowerCase() === 'captured',
      }));
  }

  /** Counter UPI QR — opens GPay / PhonePe directly when scanned (not a browser link). */
  async createUpiQr(
    cred: RazorpayCredentials,
    opts: { amountPaise: number; name: string; description: string; notes?: Record<string, string> },
  ): Promise<{ id: string; imageUrl: string | null; status: string; upiQr: string | null } | null> {
    const res = await fetch(`${this.base}/payments/qr_codes`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: authHeader(cred),
      },
      body: JSON.stringify({
        type: 'upi_qr',
        name: opts.name.slice(0, 20),
        usage: 'single_use',
        fixed_amount: true,
        payment_amount: opts.amountPaise,
        description: opts.description.slice(0, 512),
        notes: opts.notes,
      }),
    });
    const body = (await res.json()) as {
      id?: string;
      image_url?: string;
      status?: string;
      upi_qr?: string;
    } & RazorpayErrorBody;
    if (!res.ok || !body.id) return null;
    return {
      id: body.id,
      imageUrl: body.image_url ?? null,
      status: body.status ?? '',
      upiQr: typeof body.upi_qr === 'string' ? body.upi_qr : null,
    };
  }

  /** Same as createUpiQr but returns Razorpay error text when the QR API rejects the request. */
  async probeUpiQr(
    cred: RazorpayCredentials,
    opts: { amountPaise: number; name: string; description: string; notes?: Record<string, string> },
  ): Promise<
    | { ok: true; id: string; imageUrl: string | null }
    | { ok: false; message: string }
  > {
    const res = await fetch(`${this.base}/payments/qr_codes`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: authHeader(cred),
      },
      body: JSON.stringify({
        type: 'upi_qr',
        name: opts.name.slice(0, 20),
        usage: 'single_use',
        fixed_amount: true,
        payment_amount: opts.amountPaise,
        description: opts.description.slice(0, 512),
        notes: opts.notes,
      }),
    });
    const body = (await res.json()) as {
      id?: string;
      image_url?: string;
    } & RazorpayErrorBody;
    if (!res.ok || !body.id) {
      return {
        ok: false,
        message: body.error?.description || 'UPI QR API rejected the request',
      };
    }
    return { ok: true, id: body.id, imageUrl: body.image_url ?? null };
  }

  async closeQrCode(cred: RazorpayCredentials, qrId: string): Promise<void> {
    await fetch(`${this.base}/payments/qr_codes/${encodeURIComponent(qrId)}/close`, {
      method: 'POST',
      headers: { Authorization: authHeader(cred) },
    });
  }

  async listPaymentsByQrCodeId(
    cred: RazorpayCredentials,
    qrId: string,
  ): Promise<Array<{ id: string; status: string; amount: number; captured: boolean }>> {
    const res = await fetch(
      `${this.base}/payments?qr_code_id=${encodeURIComponent(qrId)}&count=10`,
      { headers: { Authorization: authHeader(cred) } },
    );
    const body = (await res.json()) as {
      items?: Array<{ id?: string; status?: string; amount?: number; captured?: boolean }>;
    } & RazorpayErrorBody;
    if (!res.ok) return [];
    return (body.items ?? [])
      .filter((p) => p.id)
      .map((p) => ({
        id: String(p.id),
        status: String(p.status ?? ''),
        amount: Number(p.amount ?? 0),
        captured:
          p.captured === true ||
          ['captured', 'authorized'].includes(String(p.status ?? '').toLowerCase()),
      }));
  }

  private paymentLooksPaid(p: { captured: boolean; status: string }) {
    return p.captured || ['captured', 'authorized'].includes(p.status.toLowerCase());
  }

  async resolveQrPaymentId(cred: RazorpayCredentials, qrId: string): Promise<string | null> {
    const fromQrPayments = await this.listQrCodePayments(cred, qrId).catch(() => []);
    const hit = fromQrPayments.find((p) => this.paymentLooksPaid(p)) ?? fromQrPayments[0];
    if (hit?.id) return hit.id;
    const fromList = await this.listPaymentsByQrCodeId(cred, qrId);
    const hit2 = fromList.find((p) => this.paymentLooksPaid(p)) ?? fromList[0];
    return hit2?.id ?? null;
  }

  async fetchQrCode(
    cred: RazorpayCredentials,
    qrId: string,
  ): Promise<{
    id: string;
    status: string;
    paymentsCountReceived: number;
    paymentsAmountReceived: number;
  }> {
    const res = await fetch(`${this.base}/payments/qr_codes/${encodeURIComponent(qrId)}`, {
      headers: { Authorization: authHeader(cred) },
    });
    const body = (await res.json()) as {
      id?: string;
      status?: string;
      payments_count_received?: number;
      payments_amount_received?: number;
    } & RazorpayErrorBody;
    if (!res.ok || !body.id) {
      throwRazorpayHttp(res.status, body, 'Failed to fetch Razorpay QR code');
    }
    return {
      id: body.id!,
      status: String(body.status ?? ''),
      paymentsCountReceived: Number(body.payments_count_received ?? 0),
      paymentsAmountReceived: Number(body.payments_amount_received ?? 0),
    };
  }

  async listQrCodes(
    cred: RazorpayCredentials,
    count = 25,
  ): Promise<Array<{ id: string; notes?: Record<string, string> }>> {
    const res = await fetch(`${this.base}/payments/qr_codes?count=${count}`, {
      headers: { Authorization: authHeader(cred) },
    });
    const body = (await res.json()) as {
      items?: Array<{ id?: string; notes?: Record<string, string> }>;
    } & RazorpayErrorBody;
    if (!res.ok) {
      throwRazorpayHttp(res.status, body, 'Failed to list Razorpay QR codes');
    }
    return (body.items ?? [])
      .filter((q) => q.id)
      .map((q) => ({ id: String(q.id), notes: q.notes }));
  }

  async findQrCodeForOrder(
    cred: RazorpayCredentials,
    razorpayOrderId: string,
  ): Promise<string | null> {
    const items = await this.listQrCodes(cred, 30);
    const match = items.find((q) => q.notes?.razorpayOrderId === razorpayOrderId);
    return match?.id ?? null;
  }

  async listQrCodePayments(
    cred: RazorpayCredentials,
    qrId: string,
  ): Promise<Array<{ id: string; status: string; amount: number; captured: boolean }>> {
    const res = await fetch(
      `${this.base}/payments/qr_codes/${encodeURIComponent(qrId)}/payments`,
      { headers: { Authorization: authHeader(cred) } },
    );
    const body = (await res.json()) as {
      items?: Array<{ id?: string; status?: string; amount?: number; captured?: boolean }>;
    } & RazorpayErrorBody;
    if (!res.ok) {
      throwRazorpayHttp(res.status, body, 'Failed to list Razorpay QR payments');
    }
    return (body.items ?? [])
      .filter((p) => p.id)
      .map((p) => ({
        id: String(p.id),
        status: String(p.status ?? ''),
        amount: Number(p.amount ?? 0),
        captured: p.captured === true || String(p.status).toLowerCase() === 'captured',
      }));
  }

  async createPaymentLink(
    cred: RazorpayCredentials,
    opts: {
      amountPaise: number;
      description: string;
      customerName?: string;
      customerMobile?: string;
      notes?: Record<string, string>;
    },
  ): Promise<{ id: string; shortUrl: string; status: string } | null> {
    const customer: Record<string, string> = {};
    if (opts.customerName?.trim()) customer.name = opts.customerName.trim().slice(0, 50);
    const mobile = opts.customerMobile?.replace(/\D/g, '').slice(-10);
    if (mobile && mobile.length === 10) customer.contact = `+91${mobile}`;

    const res = await fetch(`${this.base}/payment_links`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: authHeader(cred),
      },
      body: JSON.stringify({
        amount: opts.amountPaise,
        currency: 'INR',
        accept_partial: false,
        description: opts.description.slice(0, 2048),
        ...(Object.keys(customer).length ? { customer } : {}),
        notify: { sms: false, email: false },
        reminder_enable: false,
        notes: opts.notes,
      }),
    });
    const body = (await res.json()) as {
      id?: string;
      short_url?: string;
      status?: string;
    } & RazorpayErrorBody;
    if (!res.ok || !body.id || !body.short_url) return null;
    return { id: body.id, shortUrl: body.short_url, status: body.status ?? '' };
  }

  async fetchPaymentLink(
    cred: RazorpayCredentials,
    linkId: string,
  ): Promise<{
    id: string;
    status: string;
    shortUrl?: string;
    orderId?: string;
    paymentId?: string | null;
  }> {
    const res = await fetch(`${this.base}/payment_links/${encodeURIComponent(linkId)}`, {
      headers: { Authorization: authHeader(cred) },
    });
    const body = (await res.json()) as {
      id?: string;
      status?: string;
      short_url?: string;
      order_id?: string;
      payments?: Array<{ payment_id?: string; status?: string }>;
    } & RazorpayErrorBody;
    if (!res.ok || !body.id) {
      throwRazorpayHttp(res.status, body, 'Failed to fetch Razorpay payment link');
    }
    const paidPayment = (body.payments ?? []).find(
      (p) => String(p.status ?? '').toLowerCase() === 'captured' || Boolean(p.payment_id),
    );
    return {
      id: body.id,
      status: String(body.status ?? ''),
      shortUrl: body.short_url,
      orderId: body.order_id,
      paymentId: paidPayment?.payment_id ?? null,
    };
  }

  verifyCheckoutSignature(
    keySecret: string,
    razorpayOrderId: string,
    razorpayPaymentId: string,
    razorpaySignature: string,
  ): boolean {
    const expected = createHmac('sha256', keySecret)
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest('hex');
    const a = Buffer.from(expected);
    const b = Buffer.from(razorpaySignature);
    return a.length === b.length && timingSafeEqual(a, b);
  }
}

export function readRazorpayEnvFromProcess(): RazorpayCredentials | null {
  const keyId = (process.env.RAZORPAY_KEY_ID ?? '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET ?? '').trim();
  if (!keyId || !keySecret) return null;
  return { keyId, keySecret };
}
