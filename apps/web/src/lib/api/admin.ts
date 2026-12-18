import { api } from './client';
import type { StoreBanner, StoreCategory, StoreOrder, StoreProduct } from './types';

export {
  clearAdminToken,
  getAdminRefreshToken,
  getAdminToken,
  setAdminToken,
  setAdminTokens,
} from './admin-auth';

import { getAdminToken } from './admin-auth';

function t() {
  return getAdminToken();
}

export type AdminDashboardData = {
  stats: {
    products: number;
    activeProducts: number;
    categories: number;
    orders: number;
    pendingOrders: number;
    todayOrders: number;
    revenue: number;
    monthRevenue: number;
  };
  lowStock: Array<{ id: string; name: string; stock: number; image: string | null }>;
  recentOrders: Array<{
    id: string;
    orderNumber: string;
    status: string;
    paymentStatus: string;
    customerName: string;
    total: number;
    createdAt: string;
    itemCount: number;
  }>;
};

function normalizeDashboard(raw: unknown): AdminDashboardData {
  const r = raw as Record<string, unknown>;
  const payload =
    r?.stats != null
      ? r
      : r?.data != null && typeof r.data === 'object'
        ? (r.data as Record<string, unknown>)
        : null;
  if (!payload?.stats) {
    throw new Error('Dashboard response missing stats');
  }
  return payload as AdminDashboardData;
}

type MarketingRow = { orders: number; revenue: number; cancelled: number; paid: number };
export type MarketingReport = {
  days: number;
  since: string;
  totals: { orders: number; revenue: number; tracked: number };
  byChannel: Array<MarketingRow & { channel: string }>;
  byCampaign: Array<MarketingRow & { channel: string; source: string; medium: string; campaign: string }>;
  recent: Array<{
    orderNumber: string;
    createdAt: string;
    total: number;
    status: string;
    channel: string;
    campaign: string | null;
    keyword: string | null;
    landingPage: string | null;
  }>;
};

export const adminApi = {
  login: (mobile: string, mpin: string) =>
    api.post<{
      token: string;
      refreshToken: string;
      user: {
        id: string;
        firstName?: string;
        mobile?: string;
        email?: string;
        storeSlug?: string | null;
        storeName?: string | null;
        customDomain?: string | null;
      };
    }>('/api/admin/auth/login', { mobile, mpin }),

  loginEmail: (email: string, password: string) =>
    api.post<{
      token: string;
      refreshToken: string;
      user: {
        id: string;
        firstName?: string;
        mobile?: string;
        email?: string;
        storeSlug?: string | null;
        storeName?: string | null;
        customDomain?: string | null;
      };
    }>('/api/admin/auth/login/email', { email, password }),

  dashboard: async () => {
    const raw = await api.get<unknown>('/api/admin/dashboard', t());
    return normalizeDashboard(raw);
  },

  settings: () => api.get<{ settings: Record<string, unknown> }>('/api/admin/settings', t()),

  marketing: (days: number) =>
    api.get<MarketingReport>(`/api/admin/marketing?days=${days}`, t()),
  updateSettings: (body: Record<string, unknown>) =>
    api.put<{ settings: Record<string, unknown> }>('/api/admin/settings', body, t()),

  products: (includeInactive = false) =>
    api.get<{ products: StoreProduct[] }>(
      `/api/admin/products${includeInactive ? '?includeInactive=true' : ''}`,
      t(),
    ),
  createProduct: (body: Record<string, unknown>) =>
    api.post<{ product: StoreProduct }>('/api/admin/products', body, t()),
  updateProduct: (id: string, body: Record<string, unknown>) =>
    api.put<{ product: StoreProduct }>(`/api/admin/products/${id}`, body, t()),
  deleteProduct: (id: string) =>
    api.delete<{ message: string; soft?: boolean; id: string }>(`/api/admin/products/${id}`, t()),
  bulkDeleteProducts: (ids: string[]) =>
    api.post<{
      deleted: number;
      softDeleted: number;
      results: Array<{ id: string; soft: boolean; message: string }>;
    }>('/api/admin/products/bulk-delete', { ids }, t()),
  generateProductSeo: (id: string, apply = true) =>
    api.post<{
      seo: {
        description: string;
        metaTitle: string;
        metaDescription: string;
        seoKeywords: string[];
        tags: string[];
        source: string;
      };
      product: StoreProduct;
    }>(`/api/admin/products/${id}/generate-seo?apply=${apply}`, {}, t()),

  generateProductSeoBulk: () =>
    api.post<{
      processed: number;
      results: Array<{ id: string; name: string; ok: boolean }>;
    }>('/api/admin/products/generate-seo-bulk', {}, t()),

  generateCategorySeo: (id: string, apply = true) =>
    api.post<{
      seo: {
        description: string;
        metaTitle: string;
        metaDescription: string;
        seoKeywords: string[];
        tags: string[];
        source: string;
      };
      category: StoreCategory;
    }>(`/api/admin/categories/${id}/generate-seo?apply=${apply}`, {}, t()),

  generateProductCopy: (body: {
    name: string;
    categoryId?: string;
    categoryName?: string;
    description?: string;
    weight?: number;
    unit?: string;
  }) =>
    api.post<{
      seo: {
        description: string;
        metaTitle: string;
        metaDescription: string;
        seoKeywords: string[];
        tags: string[];
        source: string;
      };
    }>('/api/admin/products/generate-copy', body, t()),

  uploadImages: (files: File[]) => {
    const fd = new FormData();
    files.forEach((f) => fd.append('files', f));
    return api.upload<{ urls: string[] }>('/api/admin/uploads', fd, t());
  },

  uploadVideo: (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return api.upload<{ url: string }>('/api/admin/uploads/video', fd, t());
  },

  categories: () => api.get<{ categories: StoreCategory[] }>('/api/admin/categories', t()),
  createCategory: (body: Record<string, unknown>) => api.post('/api/admin/categories', body, t()),
  updateCategory: (id: string, body: Record<string, unknown>) =>
    api.put(`/api/admin/categories/${id}`, body, t()),
  deleteCategory: (id: string) => api.delete(`/api/admin/categories/${id}`, t()),

  orders: (params: Record<string, string | number | undefined> = {}) => {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v != null && v !== '') q.set(k, String(v));
    });
    const qs = q.toString();
    return api.get<{
      orders: StoreOrder[];
      summary?: { pendingPaymentCount: number; paidCount: number };
      pagination: { page: number; limit: number; total: number; totalPages: number };
    }>(`/api/admin/orders${qs ? `?${qs}` : ''}`, t());
  },
  order: (id: string) => api.get<{ order: StoreOrder }>(`/api/admin/orders/${id}`, t()),
  orderRazorpay: (id: string) =>
    api.get<Record<string, unknown>>(`/api/admin/orders/${id}/razorpay`, t()),
  updateOrderStatus: (id: string, body: Record<string, unknown>) =>
    api.patch(`/api/admin/orders/${id}/status`, body, t()),
  collectCodBalance: (id: string) =>
    api.post<{ order: StoreOrder }>(`/api/admin/orders/${id}/collect-cod`, {}, t()),
  /** Cancel; refunds online money via Razorpay unless refundMoney=false. */
  deleteOrder: (id: string) =>
    api.delete<{ ok: boolean; id: string; orderNumber: string }>(`/api/admin/orders/${id}`, t()),
  refundOrder: (id: string, body: { refundMoney?: boolean; reason?: string } = {}) =>
    api.post<{
      order: StoreOrder;
      refund: { id: string; amount: number } | null;
      manualRefundNeeded: boolean;
    }>(`/api/admin/orders/${id}/refund`, body, t()),
  syncPayment: (id: string) =>
    api.post<{ result: 'paid' | 'unpaid' | 'unknown'; order: StoreOrder }>(
      `/api/admin/orders/${id}/sync-payment`,
      {},
      t(),
    ),
  markDelivered: (id: string) =>
    api.post<{ order: StoreOrder }>(`/api/admin/orders/${id}/mark-delivered`, {}, t()),
  sameDayBook: (
    id: string,
    body: {
      provider?: 'BORZO' | 'DELHIVERY_LOCAL' | 'MANUAL';
      riderName?: string;
      riderPhone?: string;
      note?: string;
      externalOrderId?: string;
      trackingUrl?: string;
    },
  ) => api.post<{ order: StoreOrder }>(`/api/admin/orders/${id}/same-day/book`, body, t()),
  sameDayCancel: (id: string) =>
    api.post<{ order: StoreOrder }>(`/api/admin/orders/${id}/same-day/cancel`, {}, t()),
  sameDayRefresh: (id: string) =>
    api.post<{ order: StoreOrder }>(`/api/admin/orders/${id}/same-day/refresh`, {}, t()),

  coupons: () => api.get<{ coupons: Array<Record<string, unknown>> }>('/api/admin/coupons', t()),
  createCoupon: (body: Record<string, unknown>) => api.post('/api/admin/coupons', body, t()),
  updateCoupon: (id: string, body: Record<string, unknown>) =>
    api.put(`/api/admin/coupons/${id}`, body, t()),
  deleteCoupon: (id: string) => api.delete(`/api/admin/coupons/${id}`, t()),

  banners: () => api.get<{ banners: StoreBanner[] }>('/api/admin/banners', t()),
  createBanner: (body: Record<string, unknown>) => api.post('/api/admin/banners', body, t()),
  updateBanner: (id: string, body: Record<string, unknown>) =>
    api.put(`/api/admin/banners/${id}`, body, t()),
  deleteBanner: (id: string) => api.delete(`/api/admin/banners/${id}`, t()),

  erpProducts: (search?: string) =>
    api.get<{
      products: Array<{
        id: string;
        code: string;
        name: string;
        variants: Array<{
          id: string;
          variantName: string;
          sku: string | null;
          mrp: number | null;
          sellingPrice: number | null;
          published: boolean;
        }>;
      }>;
    }>(`/api/admin/erp-products${search ? `?search=${encodeURIComponent(search)}` : ''}`, t()),

  publishFromErp: (body: Record<string, unknown>) =>
    api.post('/api/admin/products/publish-from-erp', body, t()),

  gstr1: (from: string, to: string) =>
    api.get<{
      period: { from: string; to: string };
      store: {
        gstin: string | null;
        name: string;
        placeOfSupplyState: string | null;
        defaultGstPercent: number;
      };
      summary: {
        invoiceCount: number;
        taxable: number;
        cgst: number;
        sgst: number;
        igst: number;
        total: number;
        outputTax: number;
      };
      invoices: Array<Record<string, unknown>>;
      note?: string;
    }>(
      `/api/admin/accounting/gstr1?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
      t(),
    ),

  gstr1CsvUrl: (from: string, to: string) =>
    `/api/admin/accounting/gstr1.csv?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,

  accountants: () =>
    api.get<{
      users: Array<{
        id: string;
        email: string;
        mobile: string | null;
        firstName: string;
        lastName: string;
        status: string;
        lastLoginAt: string | null;
      }>;
    }>('/api/admin/team/accountants', t()),

  inviteAccountant: (body: {
    email: string;
    mobile: string;
    password: string;
    mpin: string;
    firstName: string;
    lastName?: string;
  }) => api.post('/api/admin/team/accountants', body, t()),

  delhiveryConfig: () => api.get<Record<string, unknown>>('/api/admin/delhivery/config', t()),
  delhiveryLocations: () =>
    api.get<{ locations: Array<Record<string, unknown>> }>('/api/admin/delhivery/locations', t()),
  createDelhiveryLocation: (body: Record<string, unknown>) =>
    api.post('/api/admin/delhivery/locations', body, t()),
  updateDelhiveryLocation: (id: string, body: Record<string, unknown>) =>
    api.put(`/api/admin/delhivery/locations/${id}`, body, t()),
  setDefaultDelhiveryLocation: (id: string) =>
    api.post(`/api/admin/delhivery/locations/${id}/default`, {}, t()),
  deleteDelhiveryLocation: (id: string) => api.delete(`/api/admin/delhivery/locations/${id}`, t()),
  syncDelhiveryLocations: () =>
    api.post<{
      imported: number;
      tokenValid: boolean;
      message: string;
      locations: Array<Record<string, unknown>>;
    }>('/api/admin/delhivery/locations/sync', {}, t()),
  verifyDelhivery: () =>
    api.get<{ valid: boolean; mode: string; clientName: string }>(
      '/api/admin/delhivery/verify',
      t(),
    ),
  shipDelhivery: (
    orderId: string,
    body?: {
      pickupLocationId?: string;
      weightKg?: number;
      lengthCm?: number;
      widthCm?: number;
      heightCm?: number;
      shippingMode?: 'Surface' | 'Express';
    },
  ) =>
    api.post<{ waybill?: string; trackingUrl?: string }>(
      `/api/admin/orders/${orderId}/ship-delhivery`,
      body ?? {},
      t(),
    ),
  fulfillDelhivery: (
    orderId: string,
    body?: {
      pickupLocationId?: string;
      weightKg?: number;
      lengthCm?: number;
      widthCm?: number;
      heightCm?: number;
      shippingMode?: 'Surface' | 'Express';
    },
  ) =>
    api.post<{
      created: boolean;
      alreadyShipped: boolean;
      waybill: string | null;
      trackingUrl: string | null;
      delhiveryStatus: string | null;
      orderStatus: string;
      pickupRequested: boolean;
      order: import('./types').StoreOrder;
    }>(`/api/admin/orders/${orderId}/delhivery-fulfill`, body ?? {}, t()),
  shipmentEstimate: (orderId: string) =>
    api.get<{
      package: {
        weightKg: number;
        lengthCm: number;
        widthCm: number;
        heightCm: number;
        quantity: number;
        fromSaved?: boolean;
      };
      estimatedFromProducts?: {
        weightKg: number;
        lengthCm: number;
        widthCm: number;
        heightCm: number;
        quantity: number;
      };
      pickupLocations: Array<{ id: string; name: string; isDefault: boolean }>;
      serviceability: { serviceable: boolean } | null;
      paymentMode: string;
    }>(`/api/admin/orders/${orderId}/shipment-estimate`, t()),
  shippingLabel: (orderId: string) =>
    api.get<{
      waybill: string;
      trackingUrl: string;
      html: string;
      pdfBase64: string | null;
      contentType: string;
    }>(`/api/admin/orders/${orderId}/shipping-label`, t()),
  refreshDelhiveryTrack: (orderId: string) =>
    api.post<{
      waybill: string;
      status: string;
      orderStatus: string;
    }>(`/api/admin/orders/${orderId}/delhivery-track`, {}, t()),
  cancelDelhivery: (orderId: string) =>
    api.post(`/api/admin/orders/${orderId}/delhivery-cancel`, {}, t()),
  delhiveryPickupRequest: (orderId?: string) =>
    api.post('/api/admin/delhivery/pickup-request', { orderId }, t()),
  generateDimensions: (id: string, apply = true) =>
    api.post<{
      dimensions: {
        weight: number;
        unit: string;
        lengthCm: number;
        widthCm: number;
        heightCm: number;
        source: string;
      };
      product?: StoreProduct;
    }>(`/api/admin/products/${id}/generate-dimensions?apply=${apply ? 'true' : 'false'}`, {}, t()),

  suppliers: () =>
    api.get<{
      suppliers: Array<{
        id: string;
        name: string;
        phone: string;
        email: string | null;
        pickupLocationId: string | null;
        loginMobile: string;
        notifyWhatsApp: boolean;
        notes: string | null;
        active: boolean;
        productCount: number;
        hasLogin: boolean;
        pickupLocation: {
          id: string;
          name: string;
          city: string;
          pincode: string;
        } | null;
      }>;
    }>('/api/admin/suppliers', t()),
  createSupplier: (body: Record<string, unknown>) => api.post('/api/admin/suppliers', body, t()),
  updateSupplier: (id: string, body: Record<string, unknown>) =>
    api.put(`/api/admin/suppliers/${id}`, body, t()),
  deleteSupplier: (id: string) => api.delete(`/api/admin/suppliers/${id}`, t()),

  whatsappTemplates: () =>
    api.get<{
      configured: boolean;
      source: string | null;
      hasGlobal: boolean;
      templates: Array<{
        key: string;
        name: string;
        status: string;
        language: string;
      }>;
    }>('/api/admin/whatsapp/templates', t()),

  ensureWhatsAppTemplates: () =>
    api.post<{ ok: boolean; message: string; results: Array<Record<string, unknown>> }>(
      '/api/admin/whatsapp/ensure-templates',
      {},
      t(),
    ),

  pushVapidPublicKey: () =>
    api.get<{ publicKey: string | null }>('/api/admin/push/vapid-public-key', t()),

  pushSubscribe: (body: { endpoint: string; keys: { p256dh: string; auth: string } }) =>
    api.post('/api/admin/push/subscribe', body, t()),

  pushUnsubscribe: (endpoint: string) => api.post('/api/admin/push/unsubscribe', { endpoint }, t()),
};
