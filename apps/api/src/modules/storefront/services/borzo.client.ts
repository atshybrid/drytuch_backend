/**
 * Borzo (formerly WeFast) Business API v1.8 — India.
 * Docs: https://borzodelivery.com/in/business-api/doc
 * Auth: header X-DV-Auth-Token. Callbacks signed with X-DV-Signature = HMAC-SHA256(body, callback secret).
 */
import { createHmac, timingSafeEqual } from 'crypto';

const TEST_BASE = 'https://robotapitest-in.borzodelivery.com/api/business/1.8';
const PROD_BASE = 'https://robot-in.borzodelivery.com/api/business/1.8';

export type BorzoCreds = { token: string; sandbox: boolean };

export type BorzoPointInput = {
  address: string;
  phone: string;
  name?: string;
  note?: string;
  clientOrderId?: string;
  /** Exact GPS point — Borzo prices and routes to this instead of geocoding the text */
  latitude?: number | null;
  longitude?: number | null;
};

export type BorzoOrderInput = {
  matter: string;
  totalWeightKg: number;
  vehicleTypeId: number;
  pickup: BorzoPointInput;
  drop: BorzoPointInput;
};

export type BorzoOrder = {
  orderId: string;
  status: string;
  statusDescription: string | null;
  paymentAmount: number;
  trackingUrl: string | null;
  courier: { name: string | null; phone: string | null } | null;
  raw: Record<string, unknown>;
};

export class BorzoApiError extends Error {
  constructor(
    message: string,
    readonly details: unknown,
  ) {
    super(message);
  }
}

/** Borzo India wants 91XXXXXXXXXX. */
export function borzoPhone(raw: string): string {
  const d = String(raw ?? '').replace(/\D/g, '');
  if (d.length === 10) return `91${d}`;
  if (d.length === 12 && d.startsWith('91')) return d;
  if (d.length === 11 && d.startsWith('0')) return `91${d.slice(1)}`;
  return d;
}

export function verifyBorzoSignature(rawBody: string, signature: string | undefined, secret: string) {
  if (!signature || !secret) return false;
  const expected = createHmac('sha256', secret).update(rawBody).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(signature.trim().toLowerCase());
  return a.length === b.length && timingSafeEqual(a, b);
}

export class BorzoClient {
  constructor(private readonly creds: BorzoCreds) {}

  private base() {
    return this.creds.sandbox ? TEST_BASE : PROD_BASE;
  }

  private async call(method: 'GET' | 'POST', path: string, body?: unknown) {
    const res = await fetch(`${this.base()}${path}`, {
      method,
      headers: {
        'X-DV-Auth-Token': this.creds.token,
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15_000),
    });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok || json.is_successful !== true) {
      const errors = [
        ...((json.errors as string[] | undefined) ?? []),
        ...Object.entries((json.parameter_errors as Record<string, unknown>) ?? {}).map(
          ([k, v]) => `${k}: ${JSON.stringify(v)}`,
        ),
      ];
      throw new BorzoApiError(
        `Borzo ${path} failed (${res.status})${errors.length ? `: ${errors.join('; ')}` : ''}`,
        json,
      );
    }
    return json;
  }

  private body(input: BorzoOrderInput) {
    const point = (p: BorzoPointInput) => ({
      address: p.address,
      contact_person: { phone: borzoPhone(p.phone), ...(p.name ? { name: p.name } : {}) },
      ...(p.note ? { note: p.note.slice(0, 500) } : {}),
      ...(p.clientOrderId ? { client_order_id: p.clientOrderId } : {}),
      ...(Number.isFinite(p.latitude) && Number.isFinite(p.longitude)
        ? { latitude: String(p.latitude), longitude: String(p.longitude) }
        : {}),
    });
    return {
      matter: input.matter.slice(0, 300),
      vehicle_type_id: input.vehicleTypeId,
      // Borzo requires an integer weight
      total_weight_kg: Math.max(1, Math.ceil(input.totalWeightKg)),
      is_client_notification_enabled: false,
      is_contact_person_notification_enabled: true,
      points: [point(input.pickup), point(input.drop)],
    };
  }

  /** Price check — same body as create. Returns rupees. */
  async calculate(input: BorzoOrderInput): Promise<{ amount: number; raw: Record<string, unknown> }> {
    const json = await this.call('POST', '/calculate-order', this.body(input));
    const order = (json.order ?? {}) as Record<string, unknown>;
    return { amount: Number(order.payment_amount ?? 0), raw: json };
  }

  async create(input: BorzoOrderInput): Promise<BorzoOrder> {
    const json = await this.call('POST', '/create-order', this.body(input));
    return mapBorzoOrder((json.order ?? {}) as Record<string, unknown>);
  }

  async cancel(orderId: string): Promise<BorzoOrder> {
    const json = await this.call('POST', '/cancel-order', { order_id: Number(orderId) || orderId });
    return mapBorzoOrder((json.order ?? {}) as Record<string, unknown>);
  }

  async get(orderId: string): Promise<BorzoOrder | null> {
    const json = await this.call('GET', `/orders?order_id=${encodeURIComponent(orderId)}`);
    const orders = (json.orders as Array<Record<string, unknown>> | undefined) ?? [];
    return orders[0] ? mapBorzoOrder(orders[0]) : null;
  }
}

export function mapBorzoOrder(o: Record<string, unknown>): BorzoOrder {
  const points = (o.points as Array<Record<string, unknown>> | undefined) ?? [];
  const drop = points[points.length - 1] ?? {};
  const courier = o.courier as Record<string, unknown> | null | undefined;
  const courierName = courier
    ? [courier.name, courier.surname].filter(Boolean).join(' ').trim() || null
    : null;
  return {
    orderId: String(o.order_id ?? ''),
    status: String(o.status ?? ''),
    statusDescription: (o.status_description as string) ?? null,
    paymentAmount: Number(o.payment_amount ?? 0),
    trackingUrl: (drop.tracking_url as string) || (points[0]?.tracking_url as string) || null,
    courier: courier ? { name: courierName, phone: (courier.phone as string) ?? null } : null,
    raw: o,
  };
}

/**
 * Borzo order status → what it means for our order.
 * new/available/delayed/reactivated = looking for / waiting on a rider; active = rider assigned & moving.
 */
export function borzoStatusEffect(status: string): 'none' | 'shipped' | 'delivered' | 'courier_cancelled' {
  switch (status.toLowerCase()) {
    case 'active':
      return 'shipped';
    case 'completed':
      return 'delivered';
    case 'canceled':
    case 'cancelled':
      return 'courier_cancelled';
    default:
      return 'none';
  }
}
