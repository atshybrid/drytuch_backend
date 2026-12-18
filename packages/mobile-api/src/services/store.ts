import { ApiClient } from '../client';

export interface StoreLoginPayload {
  mobile: string;
  mpin: string;
}

export interface StoreLoginResult {
  token: string;
  refreshToken: string;
  user: { id: string; firstName?: string; mobile?: string };
}

/** Ecommerce store admin — base URL must be /api/admin */
export class StoreAdminApi {
  constructor(
    private readonly client: ApiClient,
    private readonly storeSlug: string,
  ) {}

  private hdr() {
    return { 'x-store-slug': this.storeSlug };
  }

  login(payload: StoreLoginPayload) {
    return this.client.request<StoreLoginResult>('/auth/login', {
      method: 'POST',
      body: payload,
      auth: false,
      headers: this.hdr(),
    });
  }

  dashboard() {
    return this.client.request<{
      stats?: Record<string, number>;
      recentOrders?: unknown[];
      lowStock?: unknown[];
    }>('/dashboard', { headers: this.hdr() });
  }

  /** Role-based queue cards — same data as WhatsApp staff command DESK. */
  deskSnapshot() {
    return this.client.request<{
      role?: string;
      roleLabel?: string;
      greeting?: string;
      cards?: Array<{ key: string; label: string; count: number }>;
      stats?: Record<string, number>;
      queues?: Record<string, number>;
    }>('/desk-snapshot', { headers: this.hdr() });
  }

  products(opts?: { includeInactive?: boolean }) {
    const q =
      opts?.includeInactive === false ? '' : '?includeInactive=true';
    return this.client.request<{ products?: unknown[] }>(`/products${q}`, {
      headers: this.hdr(),
    });
  }

  updateProduct(id: string, body: Record<string, unknown>) {
    return this.client.request(`/products/${id}`, {
      method: 'PUT',
      body,
      headers: this.hdr(),
    });
  }

  orders(params?: { limit?: number; search?: string; status?: string }) {
    const q = new URLSearchParams();
    if (params?.limit) q.set('limit', String(params.limit));
    if (params?.search) q.set('search', params.search);
    if (params?.status) q.set('status', params.status);
    const qs = q.toString();
    return this.client.request<{ orders?: unknown[] }>(`/orders${qs ? `?${qs}` : ''}`, {
      headers: this.hdr(),
    });
  }

  order(id: string) {
    return this.client.request<{ order?: unknown }>(`/orders/${id}`, {
      headers: this.hdr(),
    });
  }

  updateOrderStatus(id: string, body: { status: string; tracking?: string }) {
    return this.client.request(`/orders/${id}/status`, {
      method: 'PATCH',
      body,
      headers: this.hdr(),
    });
  }

  collectCodBalance(orderId: string) {
    return this.client.request<{ order?: unknown }>(`/orders/${orderId}/collect-cod`, {
      method: 'POST',
      headers: this.hdr(),
      body: {},
    });
  }

  refundOrder(orderId: string) {
    return this.client.request(`/orders/${orderId}/refund`, {
      method: 'POST',
      headers: this.hdr(),
      body: {},
    });
  }

  shipmentEstimate(orderId: string) {
    return this.client.request<{
      package: {
        weightKg: number;
        lengthCm: number;
        widthCm: number;
        heightCm: number;
        quantity: number;
        fromSaved?: boolean;
      };
      pickupLocations: Array<{ id: string; name: string; isDefault: boolean }>;
      serviceability: { serviceable: boolean } | null;
      paymentMode: string;
    }>(`/orders/${orderId}/shipment-estimate`, { headers: this.hdr() });
  }

  shipDelhivery(
    orderId: string,
    body?: {
      pickupLocationId?: string;
      weightKg?: number;
      lengthCm?: number;
      widthCm?: number;
      heightCm?: number;
      shippingMode?: 'Surface' | 'Express';
    },
  ) {
    return this.client.request<{ waybill?: string; trackingUrl?: string }>(
      `/orders/${orderId}/ship-delhivery`,
      {
        method: 'POST',
        body: body ?? {},
        headers: this.hdr(),
      },
    );
  }

  delhiveryFulfill(
    orderId: string,
    body?: {
      pickupLocationId?: string;
      weightKg?: number;
      lengthCm?: number;
      widthCm?: number;
      heightCm?: number;
      shippingMode?: 'Surface' | 'Express';
    },
  ) {
    return this.client.request<{
      waybill: string | null;
      trackingUrl: string | null;
      pickupRequested?: boolean;
      order?: unknown;
    }>(`/orders/${orderId}/delhivery-fulfill`, {
      method: 'POST',
      body: body ?? {},
      headers: this.hdr(),
    });
  }

  delhiveryPickupRequest(orderId?: string) {
    return this.client.request<unknown>('/delhivery/pickup-request', {
      method: 'POST',
      body: orderId ? { orderId } : {},
      headers: this.hdr(),
    });
  }

  settings() {
    return this.client.request<{ settings: Record<string, unknown> }>('/settings', {
      headers: this.hdr(),
    });
  }

  updateSettings(body: Record<string, unknown>) {
    return this.client.request<{ settings: Record<string, unknown> }>('/settings', {
      method: 'PUT',
      body,
      headers: this.hdr(),
    });
  }

  gstr1(from: string, to: string) {
    return this.client.request<Record<string, unknown>>(
      `/accounting/gstr1?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
      { headers: this.hdr() },
    );
  }

  listAccountants() {
    return this.client.request<{ members?: unknown[] }>('/team/accountants', {
      headers: this.hdr(),
    });
  }

  inviteAccountant(body: { name: string; mobile: string; email?: string }) {
    return this.client.request('/team/accountants', {
      method: 'POST',
      body,
      headers: this.hdr(),
    });
  }

  categories() {
    return this.client.request<{ categories?: unknown[] }>('/categories', {
      headers: this.hdr(),
    });
  }

  coupons() {
    return this.client.request<{ coupons?: unknown[] }>('/coupons', { headers: this.hdr() });
  }

  banners() {
    return this.client.request<{ banners?: unknown[] }>('/banners', { headers: this.hdr() });
  }

  suppliers() {
    return this.client.request<{ suppliers?: unknown[] }>('/suppliers', { headers: this.hdr() });
  }

  delhiveryLocations() {
    return this.client.request<{ locations?: unknown[] }>('/delhivery/locations', {
      headers: this.hdr(),
    });
  }
}
