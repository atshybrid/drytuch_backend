import { api } from './client';
import type {
  StoreBanner,
  StoreCategory,
  StoreConfig,
  StoreOrder,
  StoreProduct,
} from './types';

export const storeApi = {
  config: () =>
    api.get<{ store: StoreConfig }>('/api/store/config').then((d) => d.store),

  banners: (placement?: string) =>
    api
      .get<{ banners: StoreBanner[] }>(
        `/api/banners${placement ? `?placement=${placement}` : ''}`,
      )
      .then((d) => d.banners),

  categories: () =>
    api.get<{ categories: StoreCategory[] }>('/api/categories').then((d) => d.categories),

  products: (params: Record<string, string | number | undefined> = {}) => {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v != null && v !== '') q.set(k, String(v));
    });
    const qs = q.toString();
    return api.get<{
      products: StoreProduct[];
      pagination: { page: number; limit: number; total: number; totalPages: number };
    }>(`/api/products${qs ? `?${qs}` : ''}`);
  },

  product: (slug: string) =>
    api.get<{ product: StoreProduct; related: StoreProduct[] }>(
      `/api/products/${slug}`,
    ),

  productReviews: (slug: string) =>
    api.get<{
      reviews: Array<{
        id: string;
        customerName: string;
        rating: number;
        title: string | null;
        body: string;
        location: string | null;
        imageUrl: string | null;
      }>;
      summary: {
        count: number;
        averageRating: number | null;
        happyCustomers: number;
      };
    }>(`/api/products/${encodeURIComponent(slug)}/reviews`),

  validateCoupon: (code: string, subtotal: number) =>
    api.post<{
      valid: boolean;
      code: string;
      type: string;
      value: number;
      discountAmount: number;
    }>('/api/coupons/validate', { code, subtotal }),

  shipping: (
    subtotal: number,
    couponCode?: string,
    opts?: {
      pincode?: string;
      state?: string;
      /** Cart lines — used for parcel weight when the store charges live courier rates. */
      items?: Array<{ productId: string; quantity: number }>;
      /** Price for this delivery method (SAME_DAY = local rider today, prepaid only) */
      deliveryMethod?: 'STANDARD' | 'SAME_DAY';
      address?: string;
      city?: string;
      /** Customer GPS pin — exact same-day rider price */
      lat?: number;
      lng?: number;
    },
  ) => {
    const q = new URLSearchParams({ subtotal: String(subtotal) });
    if (opts?.deliveryMethod) q.set('deliveryMethod', opts.deliveryMethod);
    if (opts?.address) q.set('address', opts.address);
    if (opts?.city) q.set('city', opts.city);
    if (opts?.lat != null && opts?.lng != null) {
      q.set('lat', opts.lat.toFixed(6));
      q.set('lng', opts.lng.toFixed(6));
    }
    if (couponCode) q.set('couponCode', couponCode);
    if (opts?.pincode) q.set('pincode', opts.pincode);
    if (opts?.state) q.set('state', opts.state);
    if (opts?.items?.length) {
      q.set('items', opts.items.map((i) => `${i.productId}:${i.quantity}`).join(','));
    }
    return api.get<{
      subtotal: number;
      merchandiseSubtotal?: number;
      discountAmount: number;
      shippingFee: number;
      shippingBaseFee?: number;
      shippingDiscount?: number;
      shippingChargeMode?: string;
      /** LIVE = courier quote, FALLBACK = live mode but quote unavailable, FLAT = store fee */
      rateSource?: 'LIVE' | 'FALLBACK' | 'FLAT';
      courierZone?: string | null;
      parcelWeightKg?: number | null;
      freeShippingMin: number;
      flatFee: number;
      codHandlingCharge?: number;
      prepaidDiscount?: number;
      paymentTotals?: {
        codPrepayRequired?: number;
        codBalanceAfterPrepay?: number;
        online: number;
        cod: number;
        onlineDiscount: number;
        codSurcharge: number;
      };
      total: number;
      currency?: string;
      coupon: { code: string; discountAmount: number } | null;
      serviceability?: {
        serviceable: boolean;
        prepaid: boolean;
        cod: boolean;
        pincode?: string;
        httpStatus?: number;
        checkFailed?: boolean;
        district?: string | null;
        stateName?: string | null;
        oda?: boolean;
      } | null;
      delhiveryEnabled?: boolean;
      deliveryMethod?: 'STANDARD' | 'SAME_DAY';
      codAllowed?: boolean;
      deliveryOptions?: {
        standard: { method: 'STANDARD'; available: boolean; fee: number; codAllowed: boolean };
        sameDay: {
          method: 'SAME_DAY';
          enabled: boolean;
          available: boolean;
          reason: string | null;
          fee: number | null;
          etaLabel: string;
          cutoffHour: number;
          codAllowed: false;
        };
      };
      gst: {
        percent: number;
        taxableAmount: number;
        cgstAmount: number;
        sgstAmount: number;
        igstAmount: number;
        gstAmount: number;
        inclusive: boolean;
      } | null;
    }>(`/api/shipping/calculate?${q}`);
  },

  createOrder: (body: Record<string, unknown>) =>
    api.post<{ order: StoreOrder }>('/api/orders', body),

  trackOrder: (orderNumber: string, email: string) =>
    api.get<{ order: StoreOrder }>(
      `/api/orders?orderNumber=${encodeURIComponent(orderNumber)}&email=${encodeURIComponent(email)}`,
    ),

  razorpayCreate: (orderId: string, returnUrl?: string) =>
    api.post<{
      gateway: 'RAZORPAY';
      razorpayOrderId: string;
      amount: number;
      currency: string;
      orderNumber: string;
      keyId: string;
    }>('/api/payments/razorpay/create', { orderId, returnUrl }),

  paymentCreate: (orderId: string, returnUrl?: string) =>
    api.post<
      | {
          gateway: 'RAZORPAY';
          razorpayOrderId: string;
          amount: number;
          currency: string;
          orderNumber: string;
          keyId: string;
        }
      | {
          gateway: 'CASHFREE';
          cashfreeOrderId: string;
          paymentSessionId: string;
          cashfreeMode: 'sandbox' | 'production';
          amount: number;
          amountInr: number;
          currency: string;
          orderNumber: string;
        }
    >('/api/payments/create', { orderId, returnUrl }),

  paymentStatus: (orderId: string) =>
    api.get<{ paymentStatus: string; orderNumber: string; cashfreeOrderStatus?: string }>(
      `/api/payments/status/${orderId}`,
    ),

  razorpayVerify: (body: {
    orderId: string;
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
  }) =>
    api.post<{
      orderNumber: string;
      paymentStatus: string;
      trackingNumber?: string | null;
      trackingUrl?: string | null;
    }>(
      '/api/payments/razorpay/verify',
      body,
    ),

  myOrders: (token: string, limit = 20) =>
    api.get<{ orders: StoreOrder[] }>(
      `/api/auth/orders?limit=${limit}`,
      token,
      true,
    ),

  register: (body: {
    email: string;
    password: string;
    name?: string;
    phone?: string;
  }) =>
    api.post<{
      token: string;
      customer: {
        id: string;
        email: string;
        name: string | null;
        phone: string | null;
        avatarUrl: string | null;
        hasPassword: boolean;
        authProvider: string;
      };
    }>('/api/auth/register', body, undefined, true),

  login: (body: { email?: string; phone?: string; password: string }) =>
    api.post<{
      token: string;
      customer: {
        id: string;
        email: string;
        name: string | null;
        phone: string | null;
        avatarUrl: string | null;
        hasPassword: boolean;
        authProvider: string;
      };
    }>('/api/auth/login', body, undefined, true),

  profile: (token: string) =>
    api.get<{
      customer: {
        id: string;
        email: string;
        name: string | null;
        phone: string | null;
        avatarUrl: string | null;
        hasPassword: boolean;
        authProvider: string;
      };
    }>('/api/auth/me', token, true),

  updateProfile: (token: string, body: { name?: string; phone?: string }) =>
    api.patch<{ customer: Record<string, unknown> }>('/api/auth/me', body, token, true),

  setPassword: (token: string, password: string) =>
    api.post<{ customer: Record<string, unknown> }>(
      '/api/auth/password',
      { password },
      token,
      true,
    ),

  contact: (body: { name: string; email: string; message: string; phone?: string }) =>
    api.post('/api/contact', body),

  uploadCustomPhoto: (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return api.upload<{ url: string }>('/api/custom-upload', fd);
  },
};
