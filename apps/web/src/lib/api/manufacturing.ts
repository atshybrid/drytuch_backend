import { ApiError } from './client';
import { canShowTenantProductLogin, getApiUrl, getPortalLoginUrl, getTenantLoginUrl } from './config';
import { clearMfgPermissions } from '@/lib/mfg-permissions';

const TOKEN_KEY = 'gumasta_mfg_token';
const REFRESH_KEY = 'gumasta_mfg_refresh';

function readToken(key: string) {
  if (typeof window === 'undefined') return null;
  const token = localStorage.getItem(key);
  if (!token || token === 'undefined' || token === 'null') return null;
  return token;
}

export function getManufacturingToken() {
  return readToken(TOKEN_KEY);
}

export function setManufacturingTokens(access: string, refresh: string) {
  localStorage.setItem(TOKEN_KEY, access);
  localStorage.setItem(REFRESH_KEY, refresh);
}

export function clearManufacturingToken() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(REFRESH_KEY);
  clearMfgPermissions();
}

async function mfgRequest<T>(
  path: string,
  opts: { method?: string; body?: unknown } = {},
): Promise<T> {
  const token = getManufacturingToken();
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${getApiUrl()}${path}`, {
    method: opts.method ?? (opts.body ? 'POST' : 'GET'),
    headers,
    body: opts.body != null ? JSON.stringify(opts.body) : undefined,
    cache: 'no-store',
  });

  const json = (await res.json()) as {
    success?: boolean;
    message?: string;
    error?: string;
    data?: T;
    token?: string;
    accessToken?: string;
    refreshToken?: string;
    user?: unknown;
  };

  if (res.status === 401) {
    clearManufacturingToken();
    if (typeof window !== 'undefined') {
      const loginUrl = canShowTenantProductLogin()
        ? getTenantLoginUrl('manufacturing')
        : getPortalLoginUrl('manufacturing');
      window.location.replace(loginUrl);
    }
    throw new ApiError(401, 'Session expired');
  }

  if (!res.ok || json?.success === false) {
    throw new ApiError(res.status, json?.message || json?.error || 'Request failed');
  }

  return (json?.data ?? json) as T;
}

export const manufacturingApi = {
  login: async (mobile: string, mpin: string) => {
    const res = await fetch(`${getApiUrl()}/api/v1/manufacturing/auth/login`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ mobile, mpin }),
    });
    const json = (await res.json()) as {
      data?: {
        accessToken?: string;
        refreshToken?: string;
        token?: string;
        user?: { firstName?: string; roles?: Array<{ code: string }> };
      };
      accessToken?: string;
      refreshToken?: string;
      token?: string;
      user?: {
        firstName?: string;
        roles?: Array<{ code: string }>;
        permissions?: string[];
      };
    };
    if (!res.ok) {
      throw new ApiError(res.status, 'Login failed');
    }
    const data = json.data ?? json;
    return {
      accessToken: data.accessToken ?? data.token,
      refreshToken: data.refreshToken,
      user: data.user,
    };
  },

  uploadPaymentProof: async (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    const token = getManufacturingToken();
    const res = await fetch(`${getApiUrl()}/api/v1/manufacturing/sales/payment-proofs/uploads`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: fd,
    });
    const json = (await res.json()) as {
      success?: boolean;
      message?: string;
      data?: { url?: string; fileName?: string };
      url?: string;
      fileName?: string;
    };
    if (!res.ok || json.success === false) {
      throw new ApiError(res.status, json.message || 'Upload failed');
    }
    const data = json.data ?? json;
    return {
      url: (data as { url?: string }).url ?? '',
      fileName: (data as { fileName?: string }).fileName ?? file.name,
    };
  },

  pendingPayments: () =>
    mfgRequest<{ payments?: unknown[] }>('/api/v1/manufacturing/sales/payments/pending'),

  approvePayment: (paymentId: string) =>
    mfgRequest(`/api/v1/manufacturing/sales/payments/${paymentId}/approve`, { method: 'POST' }),

  rejectPayment: (paymentId: string, reason?: string) =>
    mfgRequest(`/api/v1/manufacturing/sales/payments/${paymentId}/reject`, {
      method: 'POST',
      body: { reason },
    }),

  dashboard: () => mfgRequest<Record<string, unknown>>('/api/v1/manufacturing/dashboard'),
  settings: () => mfgRequest<{ settings?: Record<string, unknown> }>('/api/v1/manufacturing/settings'),
  warehouses: () => mfgRequest<{ warehouses?: Array<{ id: string; name: string }> }>(
    '/api/v1/manufacturing/warehouses',
  ),
  products: (opts?: { kind?: string; rawClass?: string }) => {
    const params = new URLSearchParams();
    if (opts?.kind) params.set('kind', opts.kind);
    if (opts?.rawClass) params.set('rawClass', opts.rawClass);
    const q = params.toString();
    return mfgRequest<{ products?: unknown[] }>(
      `/api/v1/manufacturing/products${q ? `?${q}` : ''}`,
    );
  },
  getProduct: (id: string) =>
    mfgRequest<{ product?: unknown }>(`/api/v1/manufacturing/products/${id}`),
  createProduct: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/products', { method: 'POST', body }),
  updateProduct: (id: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/products/${id}`, { method: 'PUT', body }),
  deleteProduct: (id: string) =>
    mfgRequest(`/api/v1/manufacturing/products/${id}`, { method: 'DELETE' }),
  updateProductProfile: (id: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/products/${id}/profile`, {
      method: 'PUT',
      body,
    }),
  createProductVariant: (productId: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/products/${productId}/variants`, {
      method: 'POST',
      body,
    }),
  updateProductVariant: (
    productId: string,
    variantId: string,
    body: Record<string, unknown>,
  ) =>
    mfgRequest(`/api/v1/manufacturing/products/${productId}/variants/${variantId}`, {
      method: 'PUT',
      body,
    }),
  deleteProductVariant: (productId: string, variantId: string) =>
    mfgRequest(`/api/v1/manufacturing/products/${productId}/variants/${variantId}`, {
      method: 'DELETE',
    }),
  listVariantCasePacks: (productId: string, variantId: string) =>
    mfgRequest<{ casePacks?: unknown[] }>(
      `/api/v1/manufacturing/products/${productId}/variants/${variantId}/case-packs`,
    ),
  syncVariantCasePacks: (productId: string, variantId: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/products/${productId}/variants/${variantId}/case-packs`, {
      method: 'PUT',
      body,
    }),
  boms: () => mfgRequest<{ boms?: unknown[] }>('/api/v1/manufacturing/boms'),
  createBom: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/boms', { method: 'POST', body }),
  updateBom: (id: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/boms/${id}`, { method: 'PUT', body }),
  workOrders: (status?: string) =>
    mfgRequest<{ workOrders?: unknown[] }>(
      `/api/v1/manufacturing/work-orders${status ? `?status=${status}` : ''}`,
    ),
  createWorkOrder: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/work-orders', { method: 'POST', body }),
  releaseWorkOrder: (id: string) =>
    mfgRequest(`/api/v1/manufacturing/work-orders/${id}/release`, { method: 'POST' }),
  startWorkOrder: (id: string) =>
    mfgRequest(`/api/v1/manufacturing/work-orders/${id}/start`, { method: 'POST' }),
  completeWorkOrder: (id: string, qtyProduced?: number) =>
    mfgRequest(`/api/v1/manufacturing/work-orders/${id}/complete`, {
      method: 'POST',
      body: qtyProduced != null ? { qtyProduced } : {},
    }),
  cancelWorkOrder: (id: string) =>
    mfgRequest(`/api/v1/manufacturing/work-orders/${id}/cancel`, { method: 'POST' }),

  previewProductionPlan: (finishedProductId: string, warehouseId: string, qtyPlanned: number) => {
    const q = new URLSearchParams({
      finishedProductId,
      warehouseId,
      qtyPlanned: String(qtyPlanned),
    });
    return mfgRequest<Record<string, unknown>>(
      `/api/v1/manufacturing/work-orders/preview?${q}`,
    );
  },

  workOrderExecution: (id: string) =>
    mfgRequest<Record<string, unknown>>(`/api/v1/manufacturing/work-orders/${id}/execution`),

  purchaseOrders: () =>
    mfgRequest<{ purchaseOrders?: unknown[] }>('/api/v1/manufacturing/purchase-orders'),

  createPurchaseOrder: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/purchase-orders', { method: 'POST', body }),

  approvePurchaseOrder: (id: string) =>
    mfgRequest(`/api/v1/manufacturing/purchase-orders/${id}/approve`, { method: 'POST' }),

  submitPurchaseOrder: (id: string) =>
    mfgRequest(`/api/v1/manufacturing/purchase-orders/${id}/submit`, { method: 'POST' }),

  approvePurchaseOrderL1: (id: string) =>
    mfgRequest(`/api/v1/manufacturing/purchase-orders/${id}/approve-l1`, { method: 'POST' }),

  approvePurchaseOrderL2: (id: string) =>
    mfgRequest(`/api/v1/manufacturing/purchase-orders/${id}/approve-l2`, { method: 'POST' }),

  createHoneyGrn: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/honey-grns', { method: 'POST', body }),

  honeyCans: (status?: string) =>
    mfgRequest<{ cans?: unknown[] }>(
      `/api/v1/manufacturing/honey-cans${status ? `?status=${encodeURIComponent(status)}` : ''}`,
    ),

  previewHoneyBarcodes: (count: number) =>
    mfgRequest<{ barcodes?: string[] }>(
      `/api/v1/manufacturing/honey-cans/barcode-preview?count=${count}`,
    ),

  qcHoneyCan: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/honey-cans/qc', { method: 'POST', body }),

  updateHoneyCanQc: (canId: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/honey-cans/${canId}/qc`, { method: 'PATCH', body }),

  partners: (params?: {
    kind?: string;
    group?: 'suppliers' | 'customers';
    search?: string;
    overCredit?: boolean;
    activeOnly?: boolean;
  }) => {
    const q = new URLSearchParams();
    if (params?.kind) q.set('kind', params.kind);
    if (params?.group) q.set('group', params.group);
    if (params?.search) q.set('search', params.search);
    if (params?.overCredit) q.set('overCredit', 'true');
    if (params?.activeOnly === false) q.set('activeOnly', 'false');
    const suffix = q.toString() ? `?${q}` : '';
    return mfgRequest<{ partners?: unknown[]; summary?: Record<string, number> }>(
      `/api/v1/manufacturing/partners${suffix}`,
    );
  },

  getPartner: (id: string) =>
    mfgRequest<{ partner?: unknown; ledgerBalance?: number }>(`/api/v1/manufacturing/partners/${id}`),

  createPartner: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/partners', { method: 'POST', body }),

  updatePartner: (id: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/partners/${id}`, { method: 'PUT', body }),

  updatePartnerCredit: (id: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/partners/${id}/credit`, { method: 'PUT', body }),

  lookupPartnerGstin: (gstin: string) =>
    mfgRequest<Record<string, unknown>>(`/api/v1/manufacturing/partners/gstin/${encodeURIComponent(gstin)}`),

  previewPartnerCode: (kind: string) =>
    mfgRequest<{ code?: string }>(`/api/v1/manufacturing/partners/next-code?kind=${encodeURIComponent(kind)}`),

  partnerDistricts: (state: string) =>
    mfgRequest<{ districts?: Array<{ id: string; name: string; code: string }> }>(
      `/api/v1/manufacturing/partners/districts?state=${encodeURIComponent(state)}`,
    ),

  recordPartnerReceipt: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/partners/receipts', { method: 'POST', body }),

  partnerLedger: (partnerId: string) =>
    mfgRequest<{ entries?: unknown[]; balance?: number }>(
      `/api/v1/manufacturing/partners/${partnerId}/ledger`,
    ),

  recordPartnerPayment: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/partners/payments', { method: 'POST', body }),

  mfgRoles: () => mfgRequest<{ roles?: unknown[] }>('/api/v1/manufacturing/roles'),

  grns: () => mfgRequest<{ grns?: unknown[] }>('/api/v1/manufacturing/grns'),

  createGrn: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/grns', { method: 'POST', body }),

  postGrn: (id: string) =>
    mfgRequest(`/api/v1/manufacturing/grns/${id}/post`, { method: 'POST' }),

  qcDecision: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/qc', { method: 'POST', body }),

  rawLots: (status?: string) =>
    mfgRequest<{ lots?: unknown[] }>(
      `/api/v1/manufacturing/lots${status ? `?status=${encodeURIComponent(status)}` : ''}`,
    ),

  productionBatches: (status?: string) =>
    mfgRequest<{ batches?: unknown[]; summary?: Record<string, number> }>(
      `/api/v1/manufacturing/batches${status ? `?status=${encodeURIComponent(status)}` : ''}`,
    ),

  forwardTrace: (rawLotId: string) =>
    mfgRequest<Record<string, unknown>>(`/api/v1/manufacturing/trace/forward/${rawLotId}`),

  backwardTrace: (batchId: string) =>
    mfgRequest<Record<string, unknown>>(`/api/v1/manufacturing/trace/backward/${batchId}`),

  updateSettings: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/settings', { method: 'PUT', body }),

  uploadInvoiceAssets: async (files: File[]) => {
    const fd = new FormData();
    files.forEach((f) => fd.append('files', f));
    const token = getManufacturingToken();
    const res = await fetch(`${getApiUrl()}/api/v1/manufacturing/settings/invoice-assets/uploads`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: fd,
    });
    const json = (await res.json()) as {
      success?: boolean;
      message?: string;
      data?: { urls?: string[] };
      urls?: string[];
    };
    if (!res.ok || json.success === false) {
      throw new ApiError(res.status, json.message || 'Upload failed');
    }
    const data = json.data ?? json;
    return { urls: (data as { urls?: string[] }).urls ?? [] };
  },

  vendors: () => mfgRequest<{ vendors?: Array<{ id: string; displayName: string; gstin?: string }> }>(
    '/api/v1/manufacturing/vendors',
  ),

  procurement: () =>
    mfgRequest<{ purchases?: unknown[] }>('/api/v1/manufacturing/procurement'),

  createProcurement: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/procurement', { method: 'POST', body }),

  inventory: (kind?: string) =>
    mfgRequest<{ items?: unknown[]; summary?: Record<string, number>; warehouses?: unknown[] }>(
      `/api/v1/manufacturing/inventory${kind ? `?kind=${encodeURIComponent(kind)}` : ''}`,
    ),
  productCategories: (productKind?: string) =>
    mfgRequest<{ categories?: Array<{ id: string; name: string; code: string; productKind: string }> }>(
      `/api/v1/manufacturing/categories${productKind ? `?productKind=${encodeURIComponent(productKind)}` : ''}`,
    ),
  createProductCategory: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/categories', { method: 'POST', body }),

  waste: () =>
    mfgRequest<{ entries?: unknown[]; summary?: Record<string, number> }>(
      '/api/v1/manufacturing/waste',
    ),

  recordWaste: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/waste', { method: 'POST', body }),

  gstSummary: (from?: string, to?: string) => {
    const q = new URLSearchParams();
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    const suffix = q.toString() ? `?${q}` : '';
    return mfgRequest<Record<string, unknown>>(`/api/v1/manufacturing/gst/summary${suffix}`);
  },

  gstr1Summary: (from?: string, to?: string) => {
    const q = new URLSearchParams();
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    const suffix = q.toString() ? `?${q}` : '';
    return mfgRequest<Record<string, unknown>>(`/api/v1/manufacturing/gst/gstr1${suffix}`);
  },

  gstr2Summary: (from?: string, to?: string) => {
    const q = new URLSearchParams();
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    const suffix = q.toString() ? `?${q}` : '';
    return mfgRequest<Record<string, unknown>>(`/api/v1/manufacturing/gst/gstr2${suffix}`);
  },

  gstr3bSummary: (from?: string, to?: string) => {
    const q = new URLSearchParams();
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    const suffix = q.toString() ? `?${q}` : '';
    return mfgRequest<Record<string, unknown>>(`/api/v1/manufacturing/gst/gstr3b${suffix}`);
  },

  downloadGstCsv: async (kind: 'gstr1' | 'gstr1-b2b' | 'gstr1-hsn' | 'gstr2' | 'gstr3b', from?: string, to?: string) => {
    const token = getManufacturingToken();
    const q = new URLSearchParams();
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    const suffix = q.toString() ? `?${q}` : '';
    const res = await fetch(`${getApiUrl()}/api/v1/manufacturing/gst/${kind}.csv${suffix}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      const msg = await res.text();
      throw new ApiError(res.status, msg || 'Download failed');
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mfg-${kind}-${from ?? 'start'}-${to ?? 'end'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  },

  tanks: () => mfgRequest<{ tanks?: unknown[] }>('/api/v1/manufacturing/tanks'),
  createTank: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/tanks', { method: 'POST', body }),

  processableCans: (linkedFinishedProductId?: string) => {
    const q = linkedFinishedProductId
      ? `?linkedFinishedProductId=${encodeURIComponent(linkedFinishedProductId)}`
      : '';
    return mfgRequest<{ cans?: unknown[]; matchedCount?: number; totalAvailable?: number }>(
      `/api/v1/manufacturing/processing/cans${q}`,
    );
  },
  emptiedCans: () =>
    mfgRequest<{ cans?: unknown[] }>('/api/v1/manufacturing/processing/cans/emptied'),
  pourCan: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/processing/pour', { method: 'POST', body }),
  finalizeTankLot: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/processing/finalize-tank-lot', { method: 'POST', body }),

  tankLots: (status?: string) =>
    mfgRequest<{ lots?: unknown[] }>(
      `/api/v1/manufacturing/tank-lots${status ? `?status=${encodeURIComponent(status)}` : ''}`,
    ),

  upsertHoneyBomSpec: (bomId: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/boms/${bomId}/honey-spec`, { method: 'PUT', body }),
  getHoneyBomSpec: (bomId: string) =>
    mfgRequest(`/api/v1/manufacturing/boms/${bomId}/honey-spec`),

  previewPacking: (bomId: string, tankLotId: string, qtyBottles: number) => {
    const q = new URLSearchParams({
      bomId,
      tankLotId,
      qtyBottles: String(qtyBottles),
    });
    return mfgRequest<Record<string, unknown>>(`/api/v1/manufacturing/packing/preview?${q}`);
  },
  createPackingRun: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/packing/runs', { method: 'POST', body }),
  packingRuns: () => mfgRequest<{ runs?: unknown[] }>('/api/v1/manufacturing/packing/runs'),

  requestTankWastage: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/tanks/wastage', { method: 'POST', body }),
  emptyTank: (tankId: string, body?: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/tanks/${tankId}/empty`, {
      method: 'POST',
      body: body ?? {},
    }),
  approveTankWastage: (id: string, approve: boolean) =>
    mfgRequest(`/api/v1/manufacturing/tanks/wastage/${id}/approve`, {
      method: 'POST',
      body: { approve },
    }),
  tankWastageRequests: () =>
    mfgRequest<{ requests?: unknown[] }>('/api/v1/manufacturing/tanks/wastage'),

  salesDashboard: () =>
    mfgRequest<Record<string, number>>('/api/v1/manufacturing/sales/dashboard'),

  supplyBills: (params?: { status?: string; overdue?: boolean; partnerId?: string }) => {
    const q = new URLSearchParams();
    if (params?.status) q.set('status', params.status);
    if (params?.overdue) q.set('overdue', 'true');
    if (params?.partnerId) q.set('partnerId', params.partnerId);
    const suffix = q.toString() ? `?${q}` : '';
    return mfgRequest<{ bills?: unknown[] }>(`/api/v1/manufacturing/sales/bills${suffix}`);
  },

  getSupplyBill: (id: string) =>
    mfgRequest<{ bill?: unknown }>(`/api/v1/manufacturing/sales/bills/${id}`),

  createSupplyBill: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/sales/bills', { method: 'POST', body }),

  recordBillPayment: (id: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/sales/bills/${id}/payments`, { method: 'POST', body }),

  convertBillInvoice: (id: string, opts?: { forceOnCredit?: boolean }) =>
    mfgRequest(`/api/v1/manufacturing/sales/bills/${id}/convert-invoice`, {
      method: 'POST',
      body: opts ?? {},
    }),

  printSupplyBill: (id: string, layout?: string) => {
    const q = layout ? `?layout=${encodeURIComponent(layout)}` : '';
    return mfgRequest<{ html?: string; billNo?: string; layout?: string }>(
      `/api/v1/manufacturing/sales/bills/${id}/print${q}`,
    );
  },

  printGstBill: (id: string, layout?: string) => {
    const q = layout ? `?layout=${encodeURIComponent(layout)}` : '';
    return mfgRequest<{ html?: string; invoiceNo?: string; layout?: string }>(
      `/api/v1/manufacturing/sales/bills/${id}/gst-print${q}`,
    );
  },

  printGatePassForBill: (id: string, layout?: string) => {
    const q = layout ? `?layout=${encodeURIComponent(layout)}` : '';
    return mfgRequest<{ html?: string; passNo?: string; layout?: string }>(
      `/api/v1/manufacturing/sales/bills/${id}/gate-print${q}`,
    );
  },

  gatePasses: (status?: string) =>
    mfgRequest<{ passes?: unknown[] }>(
      `/api/v1/manufacturing/gate/passes${status ? `?status=${status}` : ''}`,
    ),

  scanGatePass: (qrToken: string, notes?: string) =>
    mfgRequest('/api/v1/manufacturing/gate/scan', { method: 'POST', body: { qrToken, notes } }),

  employees: (activeOnly = true) =>
    mfgRequest<{ employees?: unknown[] }>(
      `/api/v1/manufacturing/hrm/employees?activeOnly=${activeOnly}`,
    ),

  createEmployee: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/hrm/employees', { method: 'POST', body }),

  updateEmployee: (id: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/hrm/employees/${id}`, { method: 'PUT', body }),

  expenses: (params?: { from?: string; to?: string; category?: string }) => {
    const q = new URLSearchParams();
    if (params?.from) q.set('from', params.from);
    if (params?.to) q.set('to', params.to);
    if (params?.category) q.set('category', params.category);
    const suffix = q.toString() ? `?${q}` : '';
    return mfgRequest<{ expenses?: unknown[]; summary?: Record<string, number> }>(
      `/api/v1/manufacturing/expenses${suffix}`,
    );
  },

  createExpense: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/expenses', { method: 'POST', body }),

  businessReport: (from?: string, to?: string) => {
    const q = new URLSearchParams();
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    const suffix = q.toString() ? `?${q}` : '';
    return mfgRequest<Record<string, unknown>>(`/api/v1/manufacturing/reports/summary${suffix}`);
  },

  exportSalesCsv: (from?: string, to?: string) => {
    const q = new URLSearchParams();
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    const suffix = q.toString() ? `?${q}` : '';
    return mfgRequest<{ csv?: string; filename?: string }>(
      `/api/v1/manufacturing/reports/sales.csv${suffix}`,
    );
  },

  exportExpensesCsv: (from?: string, to?: string) => {
    const q = new URLSearchParams();
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    const suffix = q.toString() ? `?${q}` : '';
    return mfgRequest<{ csv?: string; filename?: string }>(
      `/api/v1/manufacturing/reports/expenses.csv${suffix}`,
    );
  },

  financeSettings: () =>
    mfgRequest<{ settings?: Record<string, unknown>; slabs?: unknown[] }>(
      '/api/v1/manufacturing/finance/settings',
    ),

  updateFinanceSettings: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/finance/settings', { method: 'PATCH', body }),

  interestSlabs: () =>
    mfgRequest<{ slabs?: unknown[] }>('/api/v1/manufacturing/finance/interest-slabs'),

  createInterestSlab: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/finance/interest-slabs', { method: 'POST', body }),

  updateInterestSlab: (id: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/finance/interest-slabs/${id}`, { method: 'PATCH', body }),

  partnerSalesSummary: (partnerId: string) =>
    mfgRequest<Record<string, unknown>>(`/api/v1/manufacturing/partners/${partnerId}/sales-summary`),

  runInterest: (body?: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/finance/run-interest', { method: 'POST', body: body ?? {} }),

  salesSchemes: () => mfgRequest<{ schemes?: unknown[] }>('/api/v1/manufacturing/finance/schemes'),

  freeItemSchemes: () =>
    mfgRequest<{ schemes?: unknown[] }>('/api/v1/manufacturing/finance/free-item-schemes'),

  createFreeItemScheme: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/finance/free-item-schemes', { method: 'POST', body }),

  updateFreeItemScheme: (id: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/finance/free-item-schemes/${id}`, { method: 'PATCH', body }),

  createSalesScheme: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/finance/schemes', { method: 'POST', body }),

  updateSalesScheme: (id: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/finance/schemes/${id}`, { method: 'PATCH', body }),

  creditNotes: (partnerId?: string) => {
    const q = partnerId ? `?partnerId=${encodeURIComponent(partnerId)}` : '';
    return mfgRequest<{ creditNotes?: unknown[] }>(`/api/v1/manufacturing/finance/credit-notes${q}`);
  },

  applyCreditNotes: (
    billId: string,
    applications: Array<{ creditNoteId: string; amount: number }>,
  ) =>
    mfgRequest(
      `/api/v1/manufacturing/finance/credit-notes/apply?billId=${encodeURIComponent(billId)}`,
      { method: 'POST', body: { applications } },
    ),

  dueReceivablesReport: (params?: Record<string, string | undefined>) => {
    const q = new URLSearchParams();
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        if (v) q.set(k, v);
      }
    }
    const suffix = q.toString() ? `?${q}` : '';
    return mfgRequest<{
      rows?: unknown[];
      summary?: Record<string, unknown>;
      filterOptions?: {
        states?: string[];
        districts?: string[];
        pincodes?: string[];
        routes?: Array<{ code: string; name?: string | null }>;
        partners?: Array<{ id: string; name?: string | null; code?: string | null }>;
      };
    }>(`/api/v1/manufacturing/reports/receivables${suffix}`);
  },

  exportDueReceivablesCsv: (params?: Record<string, string | undefined>) => {
    const q = new URLSearchParams();
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        if (v) q.set(k, v);
      }
    }
    const suffix = q.toString() ? `?${q}` : '';
    return mfgRequest<{ csv?: string; filename?: string }>(
      `/api/v1/manufacturing/reports/receivables.csv${suffix}`,
    );
  },
};
