import { ApiError } from './client';
import { isManufacturingLoginPath, setMfgMpinMustChange } from '@/lib/mfg-auth';
import {
  canShowTenantProductLogin,
  getApiUrl,
  getManufacturingLoginBody,
  getPortalLoginUrl,
  getTenantLoginUrl,
} from './config';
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
  setMfgMpinMustChange(false);
}

/** Keys accepted by PUT /manufacturing/settings — strips tenantId, id, timestamps, etc. */
const MFG_SETTINGS_UPDATE_KEYS = [
  'businessName',
  'legalName',
  'tagline',
  'phone',
  'email',
  'gstin',
  'pan',
  'address',
  'city',
  'state',
  'pincode',
  'stateCode',
  'defaultGstPercent',
  'bankName',
  'bankAccount',
  'bankIfsc',
  'invoicePrefix',
  'primaryColor',
  'logoUrl',
  'loginBackgroundUrl',
  'loginBackgroundFade',
  'invoiceStampUrl',
  'invoiceSignatureUrl',
  'authorizedSignatoryName',
  'invoiceTermsNote',
  'invoiceFooterNote',
  'bankBranch',
  'bankUpi',
  'bankAccountHolder',
  'invoiceConfig',
  'hrmConfig',
] as const;

function pickMfgSettingsBody(body: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const key of MFG_SETTINGS_UPDATE_KEYS) {
    if (body[key] !== undefined) out[key] = body[key];
  }
  return out;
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

  let res: Response;
  try {
    res = await fetch(`${getApiUrl()}${path}`, {
      method: opts.method ?? (opts.body ? 'POST' : 'GET'),
      headers,
      body: opts.body != null ? JSON.stringify(opts.body) : undefined,
      cache: 'no-store',
    });
  } catch {
    throw new ApiError(
      0,
      'Cannot reach API — start the server with `make dev` (port 3000)',
    );
  }

  let json: {
    success?: boolean;
    message?: string;
    error?: string;
    data?: T;
    token?: string;
    accessToken?: string;
    refreshToken?: string;
    user?: unknown;
  };
  try {
    json = (await res.json()) as typeof json;
  } catch {
    const hint =
      res.status >= 500
        ? ' — is `pnpm dev:api` running? After pulling code, run `pnpm db:generate` then restart the API.'
        : '';
    throw new ApiError(
      res.status,
      res.ok ? 'Invalid server response' : `Request failed (${res.status})${hint}`,
    );
  }

  if (res.status === 401) {
    clearManufacturingToken();
    if (typeof window !== 'undefined' && !isManufacturingLoginPath(window.location.pathname)) {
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
      body: JSON.stringify({ mobile, mpin, ...getManufacturingLoginBody() }),
    });
    const json = (await res.json()) as {
      message?: string;
      error?: string;
      data?: {
        accessToken?: string;
        refreshToken?: string;
        token?: string;
        user?: { firstName?: string; roles?: Array<{ code: string }>; permissions?: string[]; mpinMustChange?: boolean };
      };
      accessToken?: string;
      refreshToken?: string;
      token?: string;
      user?: {
        firstName?: string;
        roles?: Array<{ code: string }>;
        permissions?: string[];
        mpinMustChange?: boolean;
      };
    };
    if (!res.ok) {
      const msg = json?.message || json?.error;
      const code = (json as { code?: string }).code ?? (json?.data as { code?: string } | undefined)?.code;
      if (res.status === 409 && code === 'MOBILE_AMBIGUOUS') {
        throw new ApiError(
          409,
          'This mobile is on more than one account. Use the Cofoods manufacturing login page or ask admin to reset MPIN.',
        );
      }
      throw new ApiError(
        res.status,
        msg === 'Invalid credentials'
          ? 'Invalid mobile or MPIN — check employee login in HRM or ask owner to reset MPIN'
          : msg || 'Login failed',
      );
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

  searchRetailBillsForReturn: (
    retailBranchId: string,
    params?: { phone?: string; billNo?: string; query?: string; limit?: number },
  ) => {
    const q = new URLSearchParams();
    if (params?.phone) q.set('phone', params.phone);
    if (params?.billNo) q.set('billNo', params.billNo);
    if (params?.query) q.set('q', params.query);
    if (params?.limit) q.set('limit', String(params.limit));
    const suffix = q.toString() ? `?${q.toString()}` : '';
    return mfgRequest<{ bills?: unknown[] }>(
      `/api/v1/manufacturing/retail-branches/${retailBranchId}/sales/bills-for-return${suffix}`,
    );
  },

  listRetailSaleReturns: (retailBranchId: string, status?: string) => {
    const q = status ? `?status=${encodeURIComponent(status)}` : '';
    return mfgRequest<{ returns?: unknown[] }>(
      `/api/v1/manufacturing/retail-branches/${retailBranchId}/sale-returns${q}`,
    );
  },

  createRetailSaleReturn: (
    billId: string,
    body: {
      returnType: 'RETURN' | 'EXCHANGE';
      reason?: string;
      notes?: string;
      lines: Array<{ supplyBillLineId: string; quantityReturned: number }>;
    },
  ) =>
    mfgRequest(`/api/v1/manufacturing/sales/bills/${billId}/returns`, { method: 'POST', body }),

  approveRetailSaleReturn: (
    returnId: string,
    body: { refundMode: string; refundRef?: string; notes?: string },
  ) =>
    mfgRequest(`/api/v1/manufacturing/sale-returns/${returnId}/approve-refund`, {
      method: 'POST',
      body,
    }),

  rejectRetailSaleReturn: (returnId: string, rejectionReason: string) =>
    mfgRequest(`/api/v1/manufacturing/sale-returns/${returnId}/reject`, {
      method: 'POST',
      body: { rejectionReason },
    }),

  listManufacturingHqSaleReturns: (status?: string) => {
    const q = status ? `?status=${encodeURIComponent(status)}` : '';
    return mfgRequest<{ returns?: unknown[] }>(`/api/v1/manufacturing/retail-branches/sale-returns${q}`);
  },

  approveManufacturingHqSaleReturn: (
    returnId: string,
    body: { refundMode: string; refundRef?: string; notes?: string },
  ) =>
    mfgRequest(`/api/v1/manufacturing/retail-branches/sale-returns/${returnId}/approve-refund`, {
      method: 'POST',
      body,
    }),

  rejectManufacturingHqSaleReturn: (returnId: string, rejectionReason: string) =>
    mfgRequest(`/api/v1/manufacturing/retail-branches/sale-returns/${returnId}/reject`, {
      method: 'POST',
      body: { rejectionReason },
    }),

  tradeDepotDeskBranchSaleReturns: (status?: string) => {
    const q = status ? `?status=${encodeURIComponent(status)}` : '';
    return mfgRequest<{ returns?: unknown[] }>(
      `/api/v1/manufacturing/trade-depot-desk/branch-sale-returns${q}`,
    );
  },

  tradeDepotDeskApproveBranchSaleReturn: (
    returnId: string,
    body: { refundMode: string; refundRef?: string; notes?: string },
  ) =>
    mfgRequest(`/api/v1/manufacturing/trade-depot-desk/branch-sale-returns/${returnId}/approve-refund`, {
      method: 'POST',
      body,
    }),

  tradeDepotDeskRejectBranchSaleReturn: (returnId: string, reason: string) =>
    mfgRequest(`/api/v1/manufacturing/trade-depot-desk/branch-sale-returns/${returnId}/reject`, {
      method: 'POST',
      body: { reason },
    }),

  dashboard: () => mfgRequest<Record<string, unknown>>('/api/v1/manufacturing/dashboard'),

  packingOutputSummary: (params: { from: string; to: string }) => {
    const q = new URLSearchParams({ from: params.from.slice(0, 10), to: params.to.slice(0, 10) });
    return mfgRequest<{
      from: string;
      to: string;
      totalHoneyKg: number;
      totalBottles: number;
      runCount: number;
      deltaPct: number;
      daily: Array<{ date: string; honeyKg: number; bottles?: number }>;
      plantFlow?: {
        stockNowKg: number;
        stockRawLotKg: number;
        stockHoneyCanKg: number;
        rawLotCount: number;
        honeyCanCount: number;
        inKg: number;
        inRawLotKg: number;
        inHoneyCanKg: number;
        inRawLotCount: number;
        inHoneyCanCount: number;
        outKg: number;
        outBottles: number;
        openingEstimateKg: number;
      };
    }>(`/api/v1/manufacturing/dashboard/packing-output?${q}`);
  },
  settings: () => mfgRequest<{ settings?: Record<string, unknown> }>('/api/v1/manufacturing/settings'),

  devDataWipeStatus: () =>
    mfgRequest<{ enabled: boolean }>('/api/v1/manufacturing/dev/data-wipe'),

  wipeManufacturingDevData: (body: { password: string; confirmPhrase: string }) =>
    mfgRequest<{ ok: boolean; message?: string; keptOwnerMobile?: string; keptUserCount?: number }>(
      '/api/v1/manufacturing/dev/wipe-manufacturing-data',
      { method: 'POST', body },
    ),
  identityBranches: () =>
    mfgRequest<{ branches?: Array<{ id: string; name: string; code: string; state?: string | null; city?: string | null }> }>(
      '/api/v1/manufacturing/warehouses/branches',
    ),

  warehouses: () =>
    mfgRequest<{
      warehouses?: Array<{
        id: string;
        name: string;
        code: string;
        gstin?: string | null;
        effectiveGstin?: string | null;
        effectiveState?: string | null;
        effectiveStateCode?: string | null;
        warehouseKind?: string;
        legalEntityId?: string | null;
        isTransitHub?: boolean;
        gstProfileComplete?: boolean;
        registrationMode?: string;
        branch?: { name: string; code: string; state?: string | null };
      }>;
    }>('/api/v1/manufacturing/warehouses'),

  warehouseBranches: () =>
    mfgRequest<{ branches?: Array<{ id: string; name: string; code: string; businessUnitId: string; state?: string | null; stateCode?: string | null }> }>(
      '/api/v1/manufacturing/warehouses/branches',
    ),

  warehouseBusinessUnits: () =>
    mfgRequest<{ businessUnits?: Array<{ id: string; name: string; code: string }> }>(
      '/api/v1/manufacturing/warehouses/business-units',
    ),

  transitHubs: () =>
    mfgRequest<{ transitHubs?: Array<{ id: string; name: string; code: string }> }>(
      '/api/v1/manufacturing/warehouses/transit-hubs',
    ),

  getWarehouse: (id: string) =>
    mfgRequest<{ warehouse?: unknown }>(`/api/v1/manufacturing/warehouses/${id}`),

  warehouseStock: (id: string, kind?: string) => {
    const q = kind ? `?kind=${encodeURIComponent(kind)}` : '';
    return mfgRequest<{
      warehouse?: { id: string; name: string; code: string };
      summary?: { skuCount: number; totalQuantity: number; totalValue: number };
      items?: Array<{
        variantId: string;
        productCode: string;
        productName: string;
        variantName: string;
        sku: string | null;
        hsnCode: string | null;
        productKind?: string | null;
        uom: string;
        quantity: number;
        unitCost: number;
        lineValue: number;
        costSource: string;
        productImageUrl?: string | null;
        variantImageUrl?: string | null;
        imageUrl?: string | null;
        gstPercent?: number;
        fifoLot?: { lotNo?: string; expiryDate?: string; productionBatchId?: string | null } | null;
      }>;
    }>(`/api/v1/manufacturing/warehouses/${id}/stock${q}`);
  },

  stockLedger: (params: { warehouseId?: string; page?: number; limit?: number } = {}) => {
    const qs = new URLSearchParams();
    if (params.warehouseId) qs.set('warehouseId', params.warehouseId);
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    const q = qs.toString();
    return mfgRequest<{
      data?: Array<{
        id: string;
        entryDate: string;
        movementType: string;
        quantityIn: number;
        quantityOut: number;
        balanceAfter: number;
        unitCost: number | null;
        notes: string | null;
        tenantProductVariant?: {
          variantName?: string;
          sku?: string | null;
          tenantProduct?: { name?: string; code?: string };
        };
      }>;
      meta?: { total: number; page: number; limit: number };
    }>(`/api/v1/inventory/stock-ledger${q ? `?${q}` : ''}`);
  },

  uploadProductImage: async (file: File) => {
    const token = getManufacturingToken();
    const form = new FormData();
    form.append('file', file);
    const res = await fetch(`${getApiUrl()}/api/v1/manufacturing/products/images/uploads`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: form,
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

  createWarehouse: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/warehouses', { method: 'POST', body }),

  updateWarehouse: (id: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/warehouses/${id}`, { method: 'PUT', body }),

  deleteWarehouse: (id: string) =>
    mfgRequest(`/api/v1/manufacturing/warehouses/${id}`, { method: 'DELETE' }),

  updateWarehouseProfile: (id: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/warehouses/${id}/profile`, { method: 'PUT', body }),

  stockTransfers: (params?: { status?: string; warehouseId?: string }) => {
    const q = new URLSearchParams();
    if (params?.status) q.set('status', params.status);
    if (params?.warehouseId) q.set('warehouseId', params.warehouseId);
    const suffix = q.toString() ? `?${q.toString()}` : '';
    return mfgRequest<{ transfers?: unknown[] }>(`/api/v1/manufacturing/stock-transfers${suffix}`);
  },

  getStockTransfer: (id: string) =>
    mfgRequest<{ transfer?: unknown }>(`/api/v1/manufacturing/stock-transfers/${id}`),

  printStockTransfer: (id: string, layout?: string) => {
    const q = layout ? `?layout=${encodeURIComponent(layout)}` : '';
    return mfgRequest<{
      html?: string;
      transferNo?: string;
      documentType?: string;
      documentLabel?: string;
      layout?: string;
    }>(`/api/v1/manufacturing/stock-transfers/${id}/print${q}`);
  },

  previewStockTransfer: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/stock-transfers/preview', { method: 'POST', body }),

  createStockTransfer: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/stock-transfers', { method: 'POST', body }),

  updateStockTransfer: (id: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/stock-transfers/${id}`, { method: 'PUT', body }),

  branchAnalytics: () =>
    mfgRequest<{
      monthlyTrend?: Array<{ month: string; sales: number; bills: number; branchesActive: number }>;
      branchRanking?: Array<Record<string, unknown>>;
      summary?: Record<string, unknown>;
      benchmarks?: {
        typeAverages?: Array<Record<string, unknown>>;
        branches?: Array<Record<string, unknown>>;
      };
    }>('/api/v1/manufacturing/retail-branches/analytics'),

  branchDeployReadiness: () =>
    mfgRequest<{
      ready?: boolean;
      score?: string;
      failCount?: number;
      warnCount?: number;
      checks?: Array<{ id: string; label: string; status: string; hint?: string }>;
      migrationsNote?: string;
    }>('/api/v1/manufacturing/retail-branches/deploy-readiness'),

  branchRunbook: () =>
    mfgRequest<{
      ready?: boolean;
      score?: string;
      checks?: Array<{ id: string; label: string; status: string; hint?: string }>;
      runbook?: Array<Record<string, unknown>>;
      smokeTests?: Array<{ name: string; method: string; path: string }>;
      postDeployChecklist?: string[];
      migrationsNote?: string;
    }>('/api/v1/manufacturing/retail-branches/runbook'),

  branchFilingCalendar: () =>
    mfgRequest<{
      today?: string;
      summary?: { totalEvents: number; overdue: number; dueSoon: number };
      events?: Array<{
        id: string;
        returnMonth: string;
        type: string;
        label: string;
        dueDate: string;
        status: string;
        automated?: boolean;
      }>;
      note?: string;
    }>('/api/v1/manufacturing/retail-branches/filing-calendar'),

  branchPartnerScorecards: (month?: string) => {
    const q = month ? `?month=${encodeURIComponent(month)}` : '';
    return mfgRequest<{
      month?: string;
      summary?: Record<string, number>;
      partners?: Array<Record<string, unknown>>;
      note?: string;
    }>(`/api/v1/manufacturing/retail-branches/partner-scorecards${q}`);
  },

  branchGstFilingPack: (month: string) =>
    mfgRequest<{
      month?: string;
      summary?: Record<string, number>;
      branchBreakdown?: Array<Record<string, unknown>>;
      files?: Array<{ key: string; label: string; filename: string; csv: string }>;
      checklist?: Array<{ id: string; label: string; done: boolean }>;
      note?: string;
    }>(`/api/v1/manufacturing/retail-branches/reports/gst-filing-pack?month=${encodeURIComponent(month)}`),

  branchGstFilingSummary: (month: string) =>
    mfgRequest<{
      month?: string;
      summary?: Record<string, number>;
      branches?: Array<Record<string, unknown>>;
      topHsn?: Array<{ hsnCode: string; quantity: number; taxable: number; tax: number }>;
      checklist?: Array<{ id: string; label: string }>;
      note?: string;
    }>(`/api/v1/manufacturing/retail-branches/reports/gst-filing-summary?month=${encodeURIComponent(month)}`),

  emailBranchGstFilingPack: (body: { month: string; toEmail?: string }) =>
    mfgRequest<{ sent?: boolean; to?: string; attachmentCount?: number }>(
      '/api/v1/manufacturing/retail-branches/reports/gst-filing-pack/email',
      { method: 'POST', body },
    ),

  branchGstr3bReconciliation: (month: string) =>
    mfgRequest<{
      month?: string;
      branchSales?: Record<string, number>;
      gstr3bTable31?: Record<string, number>;
      netTaxPayable?: Record<string, number>;
      eligibleItc?: number;
      gstr1Inclusion?: Record<string, unknown>;
      branchShareOfTable31Pct?: number;
      hints?: Array<{ id: string; severity: string; message: string }>;
      checklist?: string[];
      note?: string;
    }>(
      `/api/v1/manufacturing/retail-branches/reports/gstr3b-reconciliation?month=${encodeURIComponent(month)}`,
    ),

  exportBranchLeaderboardCsv: (params?: { from?: string; to?: string }) => {
    const q = new URLSearchParams();
    if (params?.from) q.set('from', params.from);
    if (params?.to) q.set('to', params.to);
    const qs = q.toString();
    return mfgRequest<{ csv?: string; filename?: string }>(
      `/api/v1/manufacturing/retail-branches/reports/leaderboard.csv${qs ? `?${qs}` : ''}`,
    );
  },

  notifyBranchGstFilingReminder: (body?: { month?: string; toPhone?: string }) =>
    mfgRequest<{ sent?: boolean; whatsappUrl?: string; hint?: string; message?: string }>(
      '/api/v1/manufacturing/retail-branches/gst-filing-remind',
      { method: 'POST', body: body ?? {} },
    ),

  branchComparison: (params?: { from?: string; to?: string }) => {
    const q = new URLSearchParams();
    if (params?.from) q.set('from', params.from);
    if (params?.to) q.set('to', params.to);
    const qs = q.toString();
    return mfgRequest<{
      period?: { from: string; to: string };
      summary?: Record<string, number>;
      branches?: Array<Record<string, unknown>>;
      note?: string;
    }>(`/api/v1/manufacturing/retail-branches/reports/comparison${qs ? `?${qs}` : ''}`);
  },

  bulkApproveStockTransfers: (body?: { ids?: string[]; reorderDraftsOnly?: boolean; autoDispatch?: boolean }) =>
    mfgRequest<{
      approved?: Array<{ id: string; transferNo: string }>;
      dispatched?: Array<{ id: string; transferNo: string }>;
      failed?: unknown[];
      dispatchFailed?: unknown[];
      message?: string;
    }>(
      '/api/v1/manufacturing/stock-transfers/bulk-approve',
      { method: 'POST', body: body ?? {} },
    ),

  approveStockTransfer: (id: string) =>
    mfgRequest(`/api/v1/manufacturing/stock-transfers/${id}/approve`, { method: 'POST' }),

  dispatchStockTransfer: (id: string, body?: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/stock-transfers/${id}/dispatch`, { method: 'POST', body }),

  receiveStockTransfer: (id: string) =>
    mfgRequest(`/api/v1/manufacturing/stock-transfers/${id}/receive`, { method: 'POST' }),

  cancelStockTransfer: (id: string) =>
    mfgRequest(`/api/v1/manufacturing/stock-transfers/${id}/cancel`, { method: 'POST' }),

  getDriverTrackSession: async (token: string) => {
    const res = await fetch(`${getApiUrl()}/api/v1/manufacturing/stock-transfers/track/${encodeURIComponent(token)}`, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new ApiError(res.status, data?.message ?? 'Track link invalid');
    return data as { transfer?: Record<string, unknown> };
  },

  branchConfig: () =>
    mfgRequest<{
      branchConfig?: {
        enabled: boolean;
        subIndustry: string;
        lowStockThreshold?: number;
        reorderAlertEnabled?: boolean;
        reorderAlertPhone?: string;
        reorderAlertHour?: number;
        reorderAlertLastSentDate?: string;
        monthlyPlEmailEnabled?: boolean;
        monthlyPlEmailTo?: string;
        monthlyPlEmailDay?: number;
        monthlyPlEmailLastSentMonth?: string;
        gstFilingEmailEnabled?: boolean;
        gstFilingEmailTo?: string;
        gstFilingEmailDay?: number;
        gstFilingEmailLastSentMonth?: string;
        gstFilingReminderEnabled?: boolean;
        gstFilingReminderPhone?: string;
        gstFilingReminderDay?: number;
        gstFilingReminderLastSentMonth?: string;
        commissionAutoFinalizeEnabled?: boolean;
        commissionAutoFinalizeDay?: number;
        commissionAutoFinalizeLastMonth?: string;
        monthlyNetworkSalesBudget?: number;
        monthlyNetworkProfitBudget?: number;
        branchBudgets?: Record<string, { monthlySalesBudget: number; monthlyProfitBudget: number }>;
        weeklyDigestEmailEnabled?: boolean;
        weeklyDigestEmailTo?: string;
        weeklyDigestWeekday?: number;
        weeklyDigestLastSentWeek?: string;
        autoDispatchReorderTransfers?: boolean;
      };
    }>('/api/v1/manufacturing/branches/config'),

  updateBranchConfig: (body: {
    enabled?: boolean;
    subIndustry?: string;
    lowStockThreshold?: number;
    reorderAlertEnabled?: boolean;
    reorderAlertPhone?: string;
    reorderAlertHour?: number;
    monthlyPlEmailEnabled?: boolean;
    monthlyPlEmailTo?: string;
    monthlyPlEmailDay?: number;
    gstFilingEmailEnabled?: boolean;
    gstFilingEmailTo?: string;
    gstFilingEmailDay?: number;
    gstFilingReminderEnabled?: boolean;
    gstFilingReminderPhone?: string;
    gstFilingReminderDay?: number;
    commissionAutoFinalizeEnabled?: boolean;
    commissionAutoFinalizeDay?: number;
    monthlyNetworkSalesBudget?: number;
    monthlyNetworkProfitBudget?: number;
    weeklyDigestEmailEnabled?: boolean;
    weeklyDigestEmailTo?: string;
    weeklyDigestWeekday?: number;
    autoDispatchReorderTransfers?: boolean;
  }) =>
    mfgRequest('/api/v1/manufacturing/branches/config', { method: 'PUT', body }),

  branchHealthAlerts: () =>
    mfgRequest<{
      summary?: Record<string, number>;
      alerts?: Array<{
        id: string;
        type: string;
        severity: string;
        title: string;
        message: string;
        branchId?: string;
      }>;
    }>('/api/v1/manufacturing/retail-branches/health-alerts'),

  branchTransferPlanner: () =>
    mfgRequest<{
      threshold?: number;
      factoryWarehouse?: { id: string; name: string } | null;
      factoryWarehouses?: Array<{
        id: string;
        name: string;
        code: string;
        legalEntityId: string | null;
        legalEntityName: string | null;
      }>;
      legalEntityGroups?: Array<{
        legalEntityId: string | null;
        legalEntityName: string;
        legalEntityGstin: string | null;
        factoryWarehouse: { id: string; name: string } | null;
        plans: Array<Record<string, unknown>>;
      }>;
      summary?: Record<string, number>;
      plans?: Array<Record<string, unknown>>;
      note?: string;
    }>('/api/v1/manufacturing/retail-branches/transfer-planner'),

  branchBudgetVsActual: (month?: string) => {
    const q = month ? `?month=${encodeURIComponent(month)}` : '';
    return mfgRequest<{
      month?: string;
      network?: Record<string, number | boolean>;
      branches?: Array<Record<string, unknown>>;
      note?: string;
    }>(`/api/v1/manufacturing/retail-branches/reports/budget-vs-actual${q}`);
  },

  updateBranchBudgets: (body: {
    budgets: Array<{
      branchId: string;
      monthlySalesBudget?: number;
      monthlyProfitBudget?: number;
    }>;
  }) =>
    mfgRequest<{ branchConfig?: unknown }>(
      '/api/v1/manufacturing/retail-branches/reports/branch-budgets',
      { method: 'PUT', body },
    ),

  createPlannerTransferDrafts: (body?: { branchIds?: string[]; autoDispatch?: boolean }) =>
    mfgRequest<{
      message?: string;
      transfers?: Array<{
        branchId: string;
        branchName: string;
        transferId: string;
        transferNo: string;
        lineCount: number;
        sourceFactoryName?: string;
        documentType?: string | null;
      }>;
      skipped?: Array<{ branchId: string; branchName: string; reason: string }>;
      plannerSummary?: Record<string, number>;
      autoApproved?: { message?: string; dispatched?: unknown[] };
    }>('/api/v1/manufacturing/retail-branches/transfer-planner/drafts', {
      method: 'POST',
      body: body ?? {},
    }),

  emailBranchWeeklyDigest: (body?: { toEmail?: string }) =>
    mfgRequest<{ sent?: boolean; to?: string }>(
      '/api/v1/manufacturing/retail-branches/digest-email',
      { method: 'POST', body: body ?? {} },
    ),

  retailBranches: (status?: string) => {
    const q = status ? `?status=${encodeURIComponent(status)}` : '';
    return mfgRequest<{ branches?: unknown[] }>(`/api/v1/manufacturing/retail-branches${q}`);
  },

  myRetailBranches: () =>
    mfgRequest<{ branches?: Array<Record<string, unknown> & { myStaffRole?: string }> }>(
      '/api/v1/manufacturing/my-retail-branches',
    ),

  retailBranchDashboard: () =>
    mfgRequest<{
      summary?: {
        branchCount: number;
        monthSales: number;
        pendingAudits: number;
        draftIncentives: number;
        lowStockBranches: number;
        movingNeedsClose: number;
        healthAlertCount?: number;
        criticalAlertCount?: number;
        pendingStockRequests?: number;
      };
      healthAlerts?: Array<{
        id: string;
        type: string;
        severity: string;
        title: string;
        message: string;
        branchId?: string;
        branchCode?: string;
      }>;
      branches?: unknown[];
    }>('/api/v1/manufacturing/retail-branches/dashboard'),

  branchConsolidatedGstr1Json: (month: string) =>
    mfgRequest<Record<string, unknown>>(
      `/api/v1/manufacturing/retail-branches/reports/gstr1-consolidated.json?month=${encodeURIComponent(month)}`,
    ),

  finalizePartnerCommissions: (month: string) =>
    mfgRequest<{
      month?: string;
      finalized?: Array<{ branchId: string; code: string; name: string; netPayable: number }>;
      skipped?: Array<{ branchId: string; code: string; reason: string }>;
      message?: string;
    }>(`/api/v1/manufacturing/retail-branches/commission-finalize?month=${encodeURIComponent(month)}`, {
      method: 'POST',
    }),

  downloadBranchFilingCalendarIcs: async () => {
    const token = getManufacturingToken();
    const res = await fetch(`${getApiUrl()}/api/v1/manufacturing/retail-branches/filing-calendar.ics`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new ApiError(res.status, data?.message ?? 'Calendar export failed');
    }
    const ics = await res.text();
    return { ics, filename: 'branch-filing-calendar.ics' };
  },

  retailBranchTdsReport: (month: string) =>
    mfgRequest<Record<string, unknown>>(
      `/api/v1/manufacturing/retail-branches/reports/tds?month=${encodeURIComponent(month)}`,
    ),

  retailBranchPerformanceReport: (params?: { from?: string; to?: string }) => {
    const q = new URLSearchParams();
    if (params?.from) q.set('from', params.from);
    if (params?.to) q.set('to', params.to);
    const suffix = q.toString() ? `?${q.toString()}` : '';
    return mfgRequest<Record<string, unknown>>(`/api/v1/manufacturing/retail-branches/reports/performance${suffix}`);
  },

  branchExpenses: (branchId: string, params?: { from?: string; to?: string }) => {
    const q = new URLSearchParams();
    if (params?.from) q.set('from', params.from);
    if (params?.to) q.set('to', params.to);
    const suffix = q.toString() ? `?${q.toString()}` : '';
    return mfgRequest<{
      expenses?: unknown[];
      pendingExpenses?: unknown[];
      summary?: {
        count: number;
        total: number;
        approvedCount?: number;
        approvedTotal?: number;
        pendingCount?: number;
        pendingTotal?: number;
      };
    }>(`/api/v1/manufacturing/retail-branches/${branchId}/expenses${suffix}`);
  },

  branchStock: (branchId: string) =>
    mfgRequest<Record<string, unknown>>(`/api/v1/manufacturing/retail-branches/${branchId}/stock`),

  branchReorderSuggestions: () =>
    mfgRequest<{ threshold?: number; suggestions?: unknown[] }>(
      '/api/v1/manufacturing/retail-branches/reorder-suggestions',
    ),

  notifyBranchReorder: (body?: { branchId?: string; toPhone?: string }) =>
    mfgRequest<{ sent?: boolean; message?: string; whatsappUrl?: string; hint?: string }>(
      '/api/v1/manufacturing/retail-branches/reorder-notify',
      { method: 'POST', body: body ?? {} },
    ),

  createReorderTransferDrafts: (body?: { branchId?: string; branchIds?: string[]; autoDispatch?: boolean }) =>
    mfgRequest<{
      message?: string;
      transfers?: Array<{ branchId: string; branchName: string; transferId: string; transferNo: string; lineCount: number }>;
      skipped?: Array<{ branchId: string; branchName: string; reason: string }>;
      autoApproved?: { message?: string; dispatched?: unknown[] };
    }>('/api/v1/manufacturing/retail-branches/reorder-transfer-drafts', {
      method: 'POST',
      body: body ?? {},
    }),

  uploadBranchAuditLinePhoto: async (auditId: string, lineId: string, file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    const token = getManufacturingToken();
    const res = await fetch(
      `${getApiUrl()}/api/v1/manufacturing/retail-branches/stock-audits/${auditId}/lines/${lineId}/photo-upload`,
      { method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {}, body: fd },
    );
    const json = (await res.json()) as { success?: boolean; message?: string; data?: unknown };
    if (!res.ok || json.success === false) throw new ApiError(res.status, json.message || 'Upload failed');
    return json.data ?? json;
  },

  exportBranchPerformanceCsv: (params?: { from?: string; to?: string }) => {
    const q = new URLSearchParams();
    if (params?.from) q.set('from', params.from);
    if (params?.to) q.set('to', params.to);
    const suffix = q.toString() ? `?${q.toString()}` : '';
    return mfgRequest<{ csv?: string; filename?: string }>(
      `/api/v1/manufacturing/retail-branches/reports/performance.csv${suffix}`,
    );
  },

  exportBranchTdsCsv: (month: string) =>
    mfgRequest<{ csv?: string; filename?: string }>(
      `/api/v1/manufacturing/retail-branches/reports/tds.csv?month=${encodeURIComponent(month)}`,
    ),

  exportBranchSalesCsv: (params?: { branchId?: string; from?: string; to?: string }) => {
    const q = new URLSearchParams();
    if (params?.branchId) q.set('branchId', params.branchId);
    if (params?.from) q.set('from', params.from);
    if (params?.to) q.set('to', params.to);
    const suffix = q.toString() ? `?${q.toString()}` : '';
    return mfgRequest<{ csv?: string; filename?: string }>(
      `/api/v1/manufacturing/retail-branches/reports/sales.csv${suffix}`,
    );
  },

  branchDayCloses: (branchId: string) =>
    mfgRequest<{ dayCloses?: unknown[] }>(`/api/v1/manufacturing/retail-branches/${branchId}/day-closes`),

  closeBranchDay: (branchId: string, body: { closeDate?: string; notes?: string; createReturnTransfer?: boolean }) =>
    mfgRequest(`/api/v1/manufacturing/retail-branches/${branchId}/day-close`, { method: 'POST', body }),

  getRetailBranch: (id: string) =>
    mfgRequest<{ branch?: unknown }>(`/api/v1/manufacturing/retail-branches/${id}`),

  createRetailBranch: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/retail-branches', { method: 'POST', body }),

  updateRetailBranch: (id: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/retail-branches/${id}`, { method: 'PUT', body }),

  updateBranchProfile: (id: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/retail-branches/${id}/profile`, { method: 'PUT', body }),

  listPendingBranchStaff: (branchId?: string) => {
    const q = branchId ? `?branchId=${branchId}` : '';
    return mfgRequest<{ pending?: unknown[] }>(`/api/v1/manufacturing/retail-branches/staff/pending${q}`);
  },

  approveBranchStaff: (branchId: string, employeeId: string) =>
    mfgRequest(`/api/v1/manufacturing/retail-branches/${branchId}/staff/${employeeId}/approve`, { method: 'POST' }),

  rejectBranchStaff: (branchId: string, employeeId: string, reason: string) =>
    mfgRequest(`/api/v1/manufacturing/retail-branches/${branchId}/staff/${employeeId}/reject`, {
      method: 'POST',
      body: { reason },
    }),

  listRetailDiscountCodes: (params?: { branchId?: string; includeUsed?: boolean }) => {
    const q = new URLSearchParams();
    if (params?.branchId) q.set('branchId', params.branchId);
    if (params?.includeUsed) q.set('includeUsed', 'true');
    const qs = q.toString();
    return mfgRequest<{ codes?: Array<Record<string, unknown>> }>(
      `/api/v1/manufacturing/retail-branches/discount-codes${qs ? `?${qs}` : ''}`,
    );
  },
  createRetailDiscountCode: (body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/retail-branches/discount-codes`, { method: 'POST', body }),

  listBranchStockRequests: (params?: {
    branchId?: string;
    status?: string;
    legalEntityId?: string;
  }) => {
    const q = new URLSearchParams();
    if (params?.branchId) q.set('branchId', params.branchId);
    if (params?.status) q.set('status', params.status);
    if (params?.legalEntityId) q.set('legalEntityId', params.legalEntityId);
    const suffix = q.toString() ? `?${q.toString()}` : '';
    return mfgRequest<{ requests?: unknown[] }>(`/api/v1/manufacturing/retail-branches/stock-requests${suffix}`);
  },

  createBranchStockRequest: (
    branchId: string,
    body: {
      lines: Array<{ variantId: string; productName: string; variantName?: string; quantity: number }>;
      notes?: string;
    },
  ) =>
    mfgRequest(`/api/v1/manufacturing/retail-branches/${branchId}/stock-requests`, { method: 'POST', body }),

  approveBranchStockRequest: (
    requestId: string,
    body?: {
      lines?: Array<{
        variantId: string;
        quantity: number;
        unitCost?: number;
        allocations?: Array<{
          productionBatchId: string;
          quantity: number;
          lotNo?: string;
          expiryDate?: string;
        }>;
      }>;
      autoDispatch?: boolean;
      fleetVehicleId?: string;
      vehicleNo?: string;
      transporterName?: string;
      driverName?: string;
      driverMobile?: string;
    },
  ) =>
    mfgRequest(`/api/v1/manufacturing/retail-branches/stock-requests/${requestId}/approve`, {
      method: 'POST',
      body: body ?? {},
    }),

  receiveBranchStockRequest: (
    branchId: string,
    requestId: string,
    body: {
      lines: Array<{
        variantId: string;
        receivedQty: number;
        damageQty?: number;
        damageNote?: string;
      }>;
      notes?: string;
    },
  ) =>
    mfgRequest(
      `/api/v1/manufacturing/retail-branches/${branchId}/stock-requests/${requestId}/receive`,
      { method: 'POST', body },
    ),

  rejectBranchStockRequest: (requestId: string, reason: string) =>
    mfgRequest(`/api/v1/manufacturing/retail-branches/stock-requests/${requestId}/reject`, {
      method: 'POST',
      body: { reason },
    }),

  listBranchStockReturns: (params?: { branchId?: string; status?: string; legalEntityId?: string }) => {
    const q = new URLSearchParams();
    if (params?.branchId) q.set('branchId', params.branchId);
    if (params?.status) q.set('status', params.status);
    if (params?.legalEntityId) q.set('legalEntityId', params.legalEntityId);
    const suffix = q.toString() ? `?${q.toString()}` : '';
    return mfgRequest<{ returns?: unknown[] }>(
      `/api/v1/manufacturing/retail-branches/stock-returns${suffix}`,
    );
  },

  approveBranchStockReturn: (returnId: string) =>
    mfgRequest(`/api/v1/manufacturing/retail-branches/stock-returns/${returnId}/approve`, {
      method: 'POST',
      body: {},
    }),

  rejectBranchStockReturn: (returnId: string, reason: string) =>
    mfgRequest(`/api/v1/manufacturing/retail-branches/stock-returns/${returnId}/reject`, {
      method: 'POST',
      body: { reason },
    }),

  getInterCompanyPurchaseOrder: (poId: string) =>
    mfgRequest<{ purchaseOrder?: unknown }>(
      `/api/v1/manufacturing/org/inter-company/purchase-orders/${poId}`,
    ),

  listInterCompanyPurchaseOrders: (params?: {
    role?: 'buyer' | 'seller' | 'all';
    legalEntityId?: string;
    status?: string;
  }) => {
    const q = new URLSearchParams();
    if (params?.role) q.set('role', params.role);
    if (params?.legalEntityId) q.set('legalEntityId', params.legalEntityId);
    if (params?.status) q.set('status', params.status);
    const suffix = q.toString() ? `?${q.toString()}` : '';
    return mfgRequest<{ purchaseOrders?: unknown[] }>(
      `/api/v1/manufacturing/org/inter-company/purchase-orders${suffix}`,
    );
  },

  fulfillInterCompanyPurchaseOrder: (
    poId: string,
    body?: { fromWarehouseId?: string; lineQty?: Array<{ lineId: string; quantity: number }> },
  ) =>
    mfgRequest<{
      message?: string;
      shortfalls?: Array<{ productName: string; shortfall: number }>;
      needsProduction?: boolean;
    }>(`/api/v1/manufacturing/org/inter-company/purchase-orders/${poId}/fulfill`, {
      method: 'POST',
      body: body ?? {},
    }),

  listBranchStockDamages: (params?: { branchId?: string; status?: string }) => {
    const q = new URLSearchParams();
    if (params?.branchId) q.set('branchId', params.branchId);
    if (params?.status) q.set('status', params.status);
    const suffix = q.toString() ? `?${q.toString()}` : '';
    return mfgRequest<{ claims?: unknown[] }>(
      `/api/v1/manufacturing/retail-branches/stock-damages${suffix}`,
    );
  },

  approveBranchStockDamageSettlement: (
    requestId: string,
    body: {
      action: 'WAIVE' | 'CHARGE_BRANCH' | 'CHARGE_EMPLOYEE';
      chargeAmount?: number;
      employeeId?: string;
      notes?: string;
    },
  ) =>
    mfgRequest(
      `/api/v1/manufacturing/retail-branches/stock-requests/${requestId}/damage-settlement/approve`,
      { method: 'POST', body },
    ),

  assignRetailBranchStaff: (branchId: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/retail-branches/${branchId}/staff`, { method: 'POST', body }),

  removeRetailBranchStaff: (branchId: string, employeeId: string) =>
    mfgRequest(`/api/v1/manufacturing/retail-branches/${branchId}/staff/${employeeId}`, { method: 'DELETE' }),

  retailBranchDiscountReport: (params?: {
    branchId?: string;
    from?: string;
    to?: string;
    employeeId?: string;
    partnerId?: string;
    mineOnly?: boolean;
  }) => {
    const q = new URLSearchParams();
    if (params?.branchId) q.set('branchId', params.branchId);
    if (params?.from) q.set('from', params.from);
    if (params?.to) q.set('to', params.to);
    if (params?.employeeId) q.set('employeeId', params.employeeId);
    if (params?.partnerId) q.set('partnerId', params.partnerId);
    if (params?.mineOnly) q.set('mineOnly', 'true');
    const suffix = q.toString() ? `?${q}` : '';
    return mfgRequest(`/api/v1/manufacturing/retail-branches/reports/discounts${suffix}`);
  },

  exportRetailBranchDiscountCsv: (params?: {
    branchId?: string;
    from?: string;
    to?: string;
    employeeId?: string;
    partnerId?: string;
  }) => {
    const q = new URLSearchParams();
    if (params?.branchId) q.set('branchId', params.branchId);
    if (params?.from) q.set('from', params.from);
    if (params?.to) q.set('to', params.to);
    if (params?.employeeId) q.set('employeeId', params.employeeId);
    if (params?.partnerId) q.set('partnerId', params.partnerId);
    const suffix = q.toString() ? `?${q}` : '';
    return mfgRequest<{ csv?: string; filename?: string }>(
      `/api/v1/manufacturing/retail-branches/reports/discounts.csv${suffix}`,
    );
  },

  retailBranchSalesReport: (params?: { branchId?: string; from?: string; to?: string }) => {
    const q = new URLSearchParams();
    if (params?.branchId) q.set('branchId', params.branchId);
    if (params?.from) q.set('from', params.from);
    if (params?.to) q.set('to', params.to);
    const suffix = q.toString() ? `?${q.toString()}` : '';
    return mfgRequest<{
      period?: { from: string; to: string };
      summary?: { billCount: number; grandTotal: number; taxAmount: number };
      byBranch?: unknown[];
      byStaff?: Array<{
        staffName: string;
        employeeCode?: string | null;
        billCount: number;
        grandTotal: number;
        taxAmount?: number;
      }>;
      bills?: Array<{
        id: string;
        billNo: string;
        billDate?: string;
        customerName?: string;
        grandTotal?: number;
        amountPaid?: number;
        paymentMode?: string;
        retailBranchId?: string | null;
        payments?: Array<{ paymentMode?: string | null; amount: number }>;
        soldByName?: string | null;
        soldByCode?: string | null;
      }>;
    }>(`/api/v1/manufacturing/retail-branches/reports/sales${suffix}`);
  },

  branchIncentiveConfig: (branchId: string) =>
    mfgRequest<{ incentiveConfig?: Record<string, unknown>; commissionPct?: number | null; branchType?: string }>(
      `/api/v1/manufacturing/retail-branches/${branchId}/incentive-config`,
    ),

  updateBranchIncentiveConfig: (branchId: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/retail-branches/${branchId}/incentive-config`, { method: 'PUT', body }),

  branchIncentiveRuns: (branchId: string) =>
    mfgRequest<{ runs?: unknown[] }>(`/api/v1/manufacturing/retail-branches/${branchId}/incentive-runs`),

  calculateBranchIncentive: (branchId: string, month: string) =>
    mfgRequest(`/api/v1/manufacturing/retail-branches/${branchId}/incentive-runs/calculate`, {
      method: 'POST',
      body: { month },
    }),

  finalizeBranchIncentive: (runId: string) =>
    mfgRequest(`/api/v1/manufacturing/retail-branches/incentive-runs/${runId}/finalize`, { method: 'POST' }),

  pushBranchIncentiveToPayroll: (runId: string) =>
    mfgRequest<{ pushedCount?: number }>(
      `/api/v1/manufacturing/retail-branches/incentive-runs/${runId}/push-payroll`,
      { method: 'POST' },
    ),

  branchPlReport: (branchId: string, params?: { from?: string; to?: string }) => {
    const q = new URLSearchParams();
    if (params?.from) q.set('from', params.from);
    if (params?.to) q.set('to', params.to);
    const suffix = q.toString() ? `?${q.toString()}` : '';
    return mfgRequest<Record<string, unknown>>(`/api/v1/manufacturing/retail-branches/${branchId}/reports/pl${suffix}`);
  },

  branchDailyDesk: (branchId: string, date: string) => {
    const q = new URLSearchParams({ date: date.slice(0, 10) });
    return mfgRequest<Record<string, unknown>>(
      `/api/v1/manufacturing/retail-branches/${branchId}/reports/daily-desk?${q}`,
    );
  },

  emailBranchPlReport: (branchId: string, body: { to: string; from?: string; toDate?: string }) =>
    mfgRequest<{ sent?: boolean; to?: string }>(
      `/api/v1/manufacturing/retail-branches/${branchId}/reports/pl/email`,
      { method: 'POST', body },
    ),

  branchGstr1Slice: (branchId: string, params?: { from?: string; to?: string }) => {
    const q = new URLSearchParams();
    if (params?.from) q.set('from', params.from);
    if (params?.to) q.set('to', params.to);
    const suffix = q.toString() ? `?${q.toString()}` : '';
    return mfgRequest<Record<string, unknown>>(`/api/v1/manufacturing/retail-branches/${branchId}/reports/gstr1${suffix}`);
  },

  branchGstr1JsonExport: (branchId: string, month: string) =>
    mfgRequest<Record<string, unknown>>(
      `/api/v1/manufacturing/retail-branches/${branchId}/reports/gstr1.json?month=${encodeURIComponent(month)}`,
    ),

  branchCommissionStatement: (branchId: string, month: string) => {
    const q = new URLSearchParams({ month });
    return mfgRequest<{ statement?: Record<string, unknown> }>(
      `/api/v1/manufacturing/retail-branches/${branchId}/commission?${q.toString()}`,
    );
  },

  branchStockAudits: (branchId: string) =>
    mfgRequest<{ audits?: unknown[] }>(`/api/v1/manufacturing/retail-branches/${branchId}/stock-audits`),

  createBranchStockAudit: (branchId: string, body: Record<string, unknown>) =>
    mfgRequest<{ audit?: { id?: string } }>(
      `/api/v1/manufacturing/retail-branches/${branchId}/stock-audits`,
      { method: 'POST', body },
    ),

  getBranchStockAudit: (auditId: string) =>
    mfgRequest<{ audit?: Record<string, unknown> }>(`/api/v1/manufacturing/retail-branches/stock-audits/${auditId}`),

  updateBranchStockAuditLines: (auditId: string, lines: Record<string, unknown>[]) =>
    mfgRequest(`/api/v1/manufacturing/retail-branches/stock-audits/${auditId}/lines`, {
      method: 'PUT',
      body: { lines },
    }),

  submitBranchStockAudit: (auditId: string) =>
    mfgRequest(`/api/v1/manufacturing/retail-branches/stock-audits/${auditId}/submit`, { method: 'POST' }),

  approveBranchStockAudit: (auditId: string) =>
    mfgRequest(`/api/v1/manufacturing/retail-branches/stock-audits/${auditId}/approve`, { method: 'POST' }),

  approveBranchStockAuditAccounts: (auditId: string, body?: { waiveDeduction?: boolean }) =>
    mfgRequest(`/api/v1/manufacturing/retail-branches/stock-audits/${auditId}/approve-accounts`, {
      method: 'POST',
      body: body ?? {},
    }),

  approveBranchStockAuditOwner: (auditId: string) =>
    mfgRequest(`/api/v1/manufacturing/retail-branches/stock-audits/${auditId}/approve-owner`, {
      method: 'POST',
      body: {},
    }),

  branchAuditorDeskMe: () =>
    mfgRequest('/api/v1/manufacturing/branch-auditor-desk/me'),

  branchAuditorMyAudits: () =>
    mfgRequest('/api/v1/manufacturing/branch-auditor-desk/my-audits'),

  branchAuditorStartAudit: (branchId: string, body?: { notes?: string }) =>
    mfgRequest(`/api/v1/manufacturing/branch-auditor-desk/branches/${branchId}/audits`, {
      method: 'POST',
      body: body ?? {},
    }),

  branchAuditorRecordVisit: (branchId: string, body?: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/branch-auditor-desk/branches/${branchId}/visit`, {
      method: 'POST',
      body: body ?? {},
    }),

  branchAuditorTravelClaims: () =>
    mfgRequest('/api/v1/manufacturing/branch-auditor-desk/travel-claims'),

  branchAuditorSaveTravelClaim: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/branch-auditor-desk/travel-claims', { method: 'POST', body }),

  branchAuditorApprovals: (stage: 'accounts' | 'owner') =>
    mfgRequest(`/api/v1/manufacturing/branch-auditor-desk/approvals?stage=${stage}`),

  branchAuditorBranchStaff: (branchId: string) =>
    mfgRequest<{ employees?: Array<{ id: string; fullName: string; employeeCode: string; staffRole: string }> }>(
      `/api/v1/manufacturing/branch-auditor-desk/branches/${branchId}/staff`,
    ),

  branchAuditorPendingTravel: () =>
    mfgRequest<{ claims?: Array<Record<string, unknown>> }>(
      '/api/v1/manufacturing/branch-auditor-desk/travel-claims/pending',
    ),

  branchAuditorApproveTravel: (claimId: string) =>
    mfgRequest(`/api/v1/manufacturing/branch-auditor-desk/travel-claims/${claimId}/approve`, {
      method: 'POST',
      body: {},
    }),

  branchAuditorRejectTravel: (claimId: string, reason?: string) =>
    mfgRequest(`/api/v1/manufacturing/branch-auditor-desk/travel-claims/${claimId}/reject`, {
      method: 'POST',
      body: { reason },
    }),

  rejectBranchStockAudit: (auditId: string, notes?: string) =>
    mfgRequest(`/api/v1/manufacturing/retail-branches/stock-audits/${auditId}/reject`, {
      method: 'POST',
      body: { notes },
    }),

  uploadStaffAgreement: async (branchId: string, employeeId: string, file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    const token = getManufacturingToken();
    const res = await fetch(
      `${getApiUrl()}/api/v1/manufacturing/retail-branches/${branchId}/staff/${employeeId}/agreement-upload`,
      { method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {}, body: fd },
    );
    const json = (await res.json()) as { success?: boolean; message?: string; data?: { url?: string } };
    if (!res.ok || json.success === false) throw new ApiError(res.status, json.message || 'Upload failed');
    const data = json.data ?? json;
    return { url: (data as { url?: string }).url ?? '' };
  },

  uploadBranchAgreement: async (branchId: string, file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    const token = getManufacturingToken();
    const res = await fetch(
      `${getApiUrl()}/api/v1/manufacturing/retail-branches/${branchId}/agreement-upload`,
      { method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {}, body: fd },
    );
    const json = (await res.json()) as { success?: boolean; message?: string; data?: { url?: string } };
    if (!res.ok || json.success === false) throw new ApiError(res.status, json.message || 'Upload failed');
    const data = json.data ?? json;
    return { url: (data as { url?: string }).url ?? '' };
  },

  uploadBranchLogo: async (branchId: string, file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    const token = getManufacturingToken();
    const res = await fetch(
      `${getApiUrl()}/api/v1/manufacturing/retail-branches/${branchId}/logo-upload`,
      { method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {}, body: fd },
    );
    const json = (await res.json()) as { success?: boolean; message?: string; data?: { url?: string } };
    if (!res.ok || json.success === false) throw new ApiError(res.status, json.message || 'Upload failed');
    const data = json.data ?? json;
    return { url: (data as { url?: string }).url ?? '' };
  },

  uploadBranchProfileDocument: async (branchId: string, file: File, label: string) => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('label', label);
    const token = getManufacturingToken();
    const res = await fetch(
      `${getApiUrl()}/api/v1/manufacturing/retail-branches/${branchId}/profile-document-upload`,
      { method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {}, body: fd },
    );
    const json = (await res.json()) as { success?: boolean; message?: string; data?: { url?: string; label?: string } };
    if (!res.ok || json.success === false) throw new ApiError(res.status, json.message || 'Upload failed');
    const data = json.data ?? json;
    return { url: (data as { url?: string }).url ?? '', label: (data as { label?: string }).label ?? label };
  },

  removeBranchProfileDocument: (branchId: string, index: number) =>
    mfgRequest(`/api/v1/manufacturing/retail-branches/${branchId}/profile-documents/${index}`, { method: 'DELETE' }),

  pingDriverLocation: async (body: { token: string; latitude: number; longitude: number; accuracyM?: number }) => {
    const res = await fetch(`${getApiUrl()}/api/v1/manufacturing/stock-transfers/track/ping`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new ApiError(res.status, data?.message ?? 'Location update failed');
    return data;
  },
  products: (opts?: {
    kind?: string;
    rawClass?: string;
    legalEntityId?: string;
    retailBranchId?: string;
  }) => {
    const params = new URLSearchParams();
    if (opts?.kind) params.set('kind', opts.kind);
    if (opts?.rawClass) params.set('rawClass', opts.rawClass);
    if (opts?.legalEntityId) params.set('legalEntityId', opts.legalEntityId);
    if (opts?.retailBranchId) params.set('retailBranchId', opts.retailBranchId);
    const q = params.toString();
    return mfgRequest<{ products?: unknown[] }>(
      `/api/v1/manufacturing/products${q ? `?${q}` : ''}`,
    );
  },
  getProduct: (id: string) =>
    mfgRequest<{ product?: unknown }>(`/api/v1/manufacturing/products/${id}`),
  createProduct: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/products', { method: 'POST', body }),
  cloneProductToBrands: (productId: string, body: { tenantBrandIds: string[] }) =>
    mfgRequest<{ created?: unknown[]; skipped?: unknown[] }>(
      `/api/v1/manufacturing/products/${productId}/clone-brands`,
      { method: 'POST', body },
    ),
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
    groupInternal?: boolean;
  }) => {
    const q = new URLSearchParams();
    if (params?.kind) q.set('kind', params.kind);
    if (params?.group) q.set('group', params.group);
    if (params?.search) q.set('search', params.search);
    if (params?.overCredit) q.set('overCredit', 'true');
    if (params?.activeOnly === false) q.set('activeOnly', 'false');
    if (params?.groupInternal) q.set('groupInternal', 'true');
    const suffix = q.toString() ? `?${q}` : '';
    return mfgRequest<{ partners?: unknown[]; summary?: Record<string, number> }>(
      `/api/v1/manufacturing/partners${suffix}`,
    );
  },

  getPartner: (id: string) =>
    mfgRequest<{ partner?: unknown; ledgerBalance?: number }>(`/api/v1/manufacturing/partners/${id}`),

  createPartner: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/partners', { method: 'POST', body }),

  quickCreateCustomer: (body: { displayName: string; mobile: string; gstin?: string }) =>
    mfgRequest<{ partner?: { id: string; displayName: string; mobile?: string }; existing?: boolean }>(
      '/api/v1/manufacturing/partners/quick-customer',
      { method: 'POST', body },
    ),

  updatePartner: (id: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/partners/${id}`, { method: 'PUT', body }),

  updatePartnerCredit: (id: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/partners/${id}/credit`, { method: 'PUT', body }),

  lookupPartnerGstin: (gstin: string) =>
    mfgRequest<Record<string, unknown>>(`/api/v1/manufacturing/partners/gstin/${encodeURIComponent(gstin)}`),

  previewPartnerCode: (kind: string, name?: string) => {
    const q = new URLSearchParams({ kind });
    if (name?.trim()) q.set('name', name.trim());
    return mfgRequest<{ code?: string }>(`/api/v1/manufacturing/partners/next-code?${q}`);
  },

  partnerDistricts: (state: string) =>
    mfgRequest<{ districts?: Array<{ id: string; name: string; code: string }> }>(
      `/api/v1/manufacturing/partners/districts?state=${encodeURIComponent(state)}`,
    ),

  recordPartnerReceipt: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/partners/receipts', { method: 'POST', body }),

  partnerLedger: (
    partnerId: string,
    params?: {
      page?: number;
      limit?: number;
      dateFrom?: string;
      dateTo?: string;
      entryType?: string;
      legalEntityId?: string;
    },
  ) => {
    const q = new URLSearchParams();
    if (params?.page) q.set('page', String(params.page));
    if (params?.limit) q.set('limit', String(params.limit));
    if (params?.dateFrom) q.set('dateFrom', params.dateFrom);
    if (params?.dateTo) q.set('dateTo', params.dateTo);
    if (params?.entryType && params.entryType !== 'all') q.set('entryType', params.entryType);
    if (params?.legalEntityId) q.set('legalEntityId', params.legalEntityId);
    const suffix = q.toString() ? `?${q.toString()}` : '';
    return mfgRequest<{
      entries?: unknown[];
      balance?: number;
      totalPurchases?: number;
      totalPayments?: number;
      totalSales?: number;
      totalReceipts?: number;
      pagination?: { page: number; limit: number; total: number; totalPages: number };
      pageTotals?: { debit: number; credit: number; count: number };
    }>(`/api/v1/manufacturing/partners/${partnerId}/ledger${suffix}`);
  },

  partnerLedgerStatement: (
    partnerId: string,
    params?: { dateFrom?: string; dateTo?: string; legalEntityId?: string },
  ) => {
    const q = new URLSearchParams();
    if (params?.dateFrom) q.set('dateFrom', params.dateFrom);
    if (params?.dateTo) q.set('dateTo', params.dateTo);
    if (params?.legalEntityId) q.set('legalEntityId', params.legalEntityId);
    const suffix = q.toString() ? `?${q.toString()}` : '';
    return mfgRequest<{
      html: string;
      partner?: { displayName: string; code: string; mobile?: string };
      period?: { from?: string | null; to?: string | null; label?: string };
      entryCount?: number;
      closingBalance?: number;
      whatsappMessage?: string;
    }>(`/api/v1/manufacturing/partners/${partnerId}/ledger/statement${suffix}`);
  },

  sharePartnerLedgerWhatsApp: (
    partnerId: string,
    body?: { dateFrom?: string; dateTo?: string },
  ) =>
    mfgRequest<{
      sent?: boolean;
      message?: string;
      whatsappUrl?: string;
      hint?: string;
      statement?: { html?: string };
    }>(`/api/v1/manufacturing/partners/${partnerId}/ledger/share-whatsapp`, {
      method: 'POST',
      body: body ?? {},
    }),

  applyPartnerSchemeRewards: (partnerId: string) =>
    mfgRequest<{ applied?: unknown[]; totalApplied?: number }>(
      `/api/v1/manufacturing/finance/partners/${partnerId}/apply-scheme-rewards`,
      { method: 'POST' },
    ),

  applyPartnerWallet: (
    partnerId: string,
    body: { billId: string; amount?: number; creditNoteId?: string },
  ) =>
    mfgRequest<{ totalApplied?: number; balanceDue?: number; applications?: unknown[] }>(
      `/api/v1/manufacturing/finance/partners/${partnerId}/apply-wallet`,
      { method: 'POST', body },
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

  printFgLabelThermal: (body: {
    printerUrl: string;
    productName: string;
    batchNo: string;
    mrp?: number;
    mfgDate?: string;
    expiryDate?: string;
    copies?: number;
  }) =>
    mfgRequest<{ ok?: boolean; printer?: string }>('/api/v1/manufacturing/labels/thermal/print', {
      method: 'POST',
      body,
    }),

  testFgLabelPrinter: (body: {
    printerUrl: string;
    productName?: string;
    batchNo?: string;
    mrp?: number;
    mfgDate?: string;
    expiryDate?: string;
  }) =>
    mfgRequest<{ ok?: boolean }>('/api/v1/manufacturing/labels/thermal/test', {
      method: 'POST',
      body,
    }),

  productionBatches: (status?: string) =>
    mfgRequest<{ batches?: unknown[]; summary?: Record<string, number> }>(
      `/api/v1/manufacturing/batches${status ? `?status=${encodeURIComponent(status)}` : ''}`,
    ),

  inventoryOutletOverview: () =>
    mfgRequest<{
      byLegalEntity?: Array<{
        legalEntityId: string;
        legalName: string;
        isPrimary?: boolean;
        depotQty: number;
        outletQty: number;
        combinedQty: number;
        outletCount: number;
        outletsWithStock: number;
        outlets?: Array<{
          retailBranchId: string;
          code: string;
          name: string;
          skuCount: number;
          totalQty: number;
        }>;
      }>;
      totals?: { outlets: number; outletsWithStock: number };
    }>('/api/v1/manufacturing/inventory/outlet-overview'),

  forwardTrace: (rawLotId: string) =>
    mfgRequest<Record<string, unknown>>(`/api/v1/manufacturing/trace/forward/${rawLotId}`),

  backwardTrace: (batchId: string) =>
    mfgRequest<Record<string, unknown>>(`/api/v1/manufacturing/trace/backward/${batchId}`),

  batchGenealogy: (params: { batchId?: string; rawLotId?: string; tankLotId?: string }) => {
    const q = new URLSearchParams();
    if (params.batchId) q.set('batchId', params.batchId);
    if (params.rawLotId) q.set('rawLotId', params.rawLotId);
    if (params.tankLotId) q.set('tankLotId', params.tankLotId);
    return mfgRequest<{
      anchor?: { kind: string; id: string; refNo: string; label: string };
      direction?: string;
      path?: string;
      summary?: string;
      steps?: unknown[];
      stats?: { sourceCount: number; hopCount: number; salesDispatchCount: number };
    }>(`/api/v1/manufacturing/trace/genealogy?${q.toString()}`);
  },

  updateSettings: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/settings', {
      method: 'PUT',
      body: pickMfgSettingsBody(body),
    }),

  lookupPincode: (pin: string) =>
    mfgRequest<{
      pincode: string;
      city: string;
      district: string;
      state: string;
      stateCode: string | null;
    }>(`/api/v1/manufacturing/org/pincode/${pin.replace(/\D/g, '').slice(0, 6)}`),

  agentDesk: (params?: { from?: string; to?: string; legalEntityId?: string }) => {
    const q = new URLSearchParams();
    if (params?.from) q.set('from', params.from);
    if (params?.to) q.set('to', params.to);
    if (params?.legalEntityId) q.set('legalEntityId', params.legalEntityId);
    const suffix = q.toString() ? `?${q}` : '';
    return mfgRequest<{
      period?: { from: string; to: string };
      scope?: { legalEntityId: string | null; label: string };
      totals?: {
        grossSales: number;
        taxCollected: number;
        grossProfit: number;
        expenses: number;
        netProfit: number;
        billCount: number;
      };
      gst?: { outputTaxCollected: number; taxableHint: string; filingNote: string };
      byLegalEntity?: Array<{
        legalEntityId: string | null;
        legalName: string;
        isPrimary: boolean;
        totals: Record<string, number>;
        branches: unknown[];
      }>;
      branches?: Array<{
        branchId: string;
        code: string;
        name: string;
        legalEntityName: string | null;
        grossSales: number;
        taxCollected: number;
        netProfit: number;
      }>;
      lowestSalesBranches?: unknown[];
      note?: string;
    }>(`/api/v1/manufacturing/agent/desk${suffix}`);
  },

  agentAsk: (body: {
    question?: string;
    from?: string;
    to?: string;
    legalEntityId?: string;
    language?: 'te' | 'en' | 'hi' | 'auto';
    messages?: Array<{ role: 'user' | 'assistant'; content: string }>;
    session?: {
      pendingSlot?: 'period' | 'metric' | 'scope' | 'cash_exam';
      draftQuestion?: string;
      cashExam?: Record<string, unknown>;
      branchPaymentSales?: Record<string, unknown>;
    };
  }) =>
    mfgRequest<{
      answer?: string;
      focus?: string;
      suggestions?: string[];
      needsClarification?: boolean;
      clarifyingQuestions?: string[];
      replyOptions?: string[];
      session?: { pendingSlot?: string; draftQuestion?: string; cashExam?: Record<string, unknown> };
      understood?: boolean;
      periodUsed?: { from: string; to: string };
      usedAi?: boolean;
      ttsHeadline?: string;
      desk?: Record<string, unknown>;
      cashExam?: Record<string, unknown>;
      branchPaymentSales?: Record<string, unknown>;
    }>('/api/v1/manufacturing/agent/ask', { method: 'POST', body }),

  agentExportDeskCsv: async (params?: {
    from?: string;
    to?: string;
    legalEntityId?: string;
  }) => {
    const q = new URLSearchParams();
    if (params?.from) q.set('from', params.from);
    if (params?.to) q.set('to', params.to);
    if (params?.legalEntityId) q.set('legalEntityId', params.legalEntityId);
    const suffix = q.toString() ? `?${q}` : '';
    const token = getManufacturingToken();
    const headers: Record<string, string> = { Accept: 'text/csv' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${getApiUrl()}/api/v1/manufacturing/agent/export/csv${suffix}`, {
      headers,
      credentials: 'include',
    });
    if (!res.ok) throw new ApiError(res.status, await res.text());
    const csv = await res.text();
    const dispo = res.headers.get('Content-Disposition') ?? '';
    const match = /filename="([^"]+)"/.exec(dispo);
    return { csv, filename: match?.[1] ?? 'gumasta-agent-desk.csv' };
  },

  agentOpenDeskReport: async (params?: {
    from?: string;
    to?: string;
    legalEntityId?: string;
  }) => {
    const q = new URLSearchParams();
    if (params?.from) q.set('from', params.from);
    if (params?.to) q.set('to', params.to);
    if (params?.legalEntityId) q.set('legalEntityId', params.legalEntityId);
    const suffix = q.toString() ? `?${q}` : '';
    const token = getManufacturingToken();
    const headers: Record<string, string> = { Accept: 'text/html' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${getApiUrl()}/api/v1/manufacturing/agent/export/report${suffix}`, {
      headers,
      credentials: 'include',
    });
    if (!res.ok) throw new ApiError(res.status, await res.text());
    const html = await res.text();
    const w = window.open('', '_blank', 'noopener,noreferrer');
    if (!w) return;
    w.document.write(html);
    w.document.close();
    w.focus();
    w.print();
  },

  orgLegalEntities: () =>
    mfgRequest<{
      legalEntities?: Array<{
        id: string;
        legalName: string;
        gstin: string | null;
        pan: string | null;
        address?: string | null;
        pincode?: string | null;
        stateCode: string | null;
        state: string | null;
        city: string | null;
        district?: string | null;
        isGstRegistered?: boolean;
        isPrimary: boolean;
      }>;
    }>('/api/v1/manufacturing/org/legal-entities'),

  createOrgLegalEntity: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/org/legal-entities', { method: 'POST', body }),

  completeChildLegalEntitySetup: (legalEntityId: string) =>
    mfgRequest<{ provision?: Record<string, unknown> }>(
      `/api/v1/manufacturing/org/legal-entities/${legalEntityId}/complete-child-setup`,
      { method: 'POST' },
    ),

  orgInternalSalesCustomers: () =>
    mfgRequest<{ partners?: Array<Record<string, unknown>> }>(
      '/api/v1/manufacturing/org/internal-sales/customers',
    ),

  updateOrgLegalEntity: (id: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/org/legal-entities/${id}`, { method: 'PUT', body }),

  deleteOrgLegalEntity: (id: string) =>
    mfgRequest<{ removed: boolean; legalName: string }>(
      `/api/v1/manufacturing/org/legal-entities/${id}`,
      { method: 'DELETE' },
    ),

  orgBusinessUnits: () =>
    mfgRequest<{
      data?: Array<{ id: string; name: string; code: string }>;
    }>('/api/v1/manufacturing/org/business-units?limit=200'),

  createOrgBusinessUnit: (body: { name: string; code: string }) =>
    mfgRequest('/api/v1/manufacturing/org/business-units', { method: 'POST', body }),

  updateOrgBusinessUnit: (id: string, body: { name: string; code: string }) =>
    mfgRequest(`/api/v1/manufacturing/org/business-units/${id}`, { method: 'PUT', body }),

  orgUnitFinance: (legalEntityId?: string) => {
    const q = legalEntityId ? `?legalEntityId=${encodeURIComponent(legalEntityId)}` : '';
    return mfgRequest<{ units: Array<Record<string, unknown>> }>(
      `/api/v1/manufacturing/org/unit-finance${q}`,
    );
  },

  seedOrgDemoGroup: () =>
    mfgRequest<Record<string, unknown>>('/api/v1/manufacturing/org/seed-demo-group', {
      method: 'POST',
    }),

  orgTestingGuide: () =>
    mfgRequest<{ guide: Record<string, unknown> }>('/api/v1/manufacturing/org/testing-guide'),

  orgBranches: () =>
    mfgRequest<{
      branches?: Array<{
        id: string;
        name: string;
        code: string;
        state: string | null;
        stateCode: string | null;
        legalEntityId: string | null;
        businessUnitId: string;
        businessUnit: { id: string; name: string; code: string };
      }>;
    }>('/api/v1/manufacturing/org/branches'),

  updateOrgBranch: (id: string, body: { legalEntityId?: string | null; businessUnitId?: string }) =>
    mfgRequest(`/api/v1/manufacturing/org/branches/${id}`, { method: 'PUT', body }),

  orgBrands: (legalEntityId?: string) => {
    const q = legalEntityId ? `?legalEntityId=${legalEntityId}` : '';
    return mfgRequest<{
      brands?: Array<{
        id: string;
        legalEntityId: string;
        code: string;
        name: string;
        legalEntityName?: string | null;
        description?: string | null;
        isPrimary: boolean;
      }>;
    }>(`/api/v1/manufacturing/org/brands${q}`);
  },

  createOrgBrand: (body: {
    name: string;
    legalEntityId?: string;
    code?: string;
    description?: string;
    isPrimary?: boolean;
  }) => mfgRequest('/api/v1/manufacturing/org/brands', { method: 'POST', body }),

  updateOrgBrand: (
    id: string,
    body: { code?: string; name?: string; description?: string; isPrimary?: boolean },
  ) => mfgRequest(`/api/v1/manufacturing/org/brands/${id}`, { method: 'PUT', body }),

  deleteOrgBrand: (id: string) =>
    mfgRequest<{ ok: boolean; brandId: string }>(`/api/v1/manufacturing/org/brands/${id}`, {
      method: 'DELETE',
    }),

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

  approveProcurement: (purchaseId: string) =>
    mfgRequest(`/api/v1/manufacturing/procurement/${purchaseId}/approve`, { method: 'POST' }),

  procurementDuePayables: () =>
    mfgRequest<{
      summary?: { count: number; totalDue: number; overdueCount: number };
      rows?: Array<{
        purchaseId: string;
        purchaseNo: string;
        supplierName: string | null;
        dueDate: string;
        balanceDue: number;
        overdueDays: number;
        reminderStatus: string;
      }>;
    }>('/api/v1/manufacturing/procurement/due-payables'),

  scanProcurementInvoice: async (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    const token = getManufacturingToken();
    const res = await fetch(`${getApiUrl()}/api/v1/manufacturing/procurement/scan-invoice`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: fd,
    });
    const json = (await res.json()) as { success?: boolean; message?: string; data?: unknown };
    if (!res.ok || json.success === false) {
      throw new ApiError(res.status, json.message || 'OCR scan failed');
    }
    return (json.data ?? json) as Record<string, unknown>;
  },

  uploadProcurementDocument: async (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    const token = getManufacturingToken();
    const res = await fetch(`${getApiUrl()}/api/v1/manufacturing/procurement/document-uploads`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: fd,
    });
    const json = (await res.json()) as {
      success?: boolean;
      message?: string;
      data?: { url?: string; fileName?: string };
      url?: string;
    };
    if (!res.ok || json.success === false) {
      throw new ApiError(res.status, json.message || 'Upload failed');
    }
    const data = json.data ?? json;
    return { url: (data as { url?: string }).url ?? '' };
  },

  inventory: (opts?: {
    kind?: string;
    legalEntityId?: string;
    tenantBrandId?: string;
    retailBranchId?: string;
    locationScope?: 'all' | 'factory' | 'outlet';
    salesDays?: number;
  }) => {
    const params = new URLSearchParams();
    if (opts?.kind) params.set('kind', opts.kind);
    if (opts?.legalEntityId) params.set('legalEntityId', opts.legalEntityId);
    if (opts?.tenantBrandId) params.set('tenantBrandId', opts.tenantBrandId);
    if (opts?.retailBranchId) params.set('retailBranchId', opts.retailBranchId);
    if (opts?.locationScope && opts.locationScope !== 'all') {
      params.set('locationScope', opts.locationScope);
    }
    if (opts?.salesDays && opts.salesDays !== 1) {
      params.set('salesDays', String(opts.salesDays));
    }
    const q = params.toString();
    return mfgRequest<{ items?: unknown[]; summary?: Record<string, number>; warehouses?: unknown[] }>(
      `/api/v1/manufacturing/inventory${q ? `?${q}` : ''}`,
    );
  },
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

  gstr1Summary: (from?: string, to?: string, legalEntityId?: string) => {
    const q = new URLSearchParams();
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    if (legalEntityId) q.set('legalEntityId', legalEntityId);
    const suffix = q.toString() ? `?${q}` : '';
    return mfgRequest<Record<string, unknown>>(`/api/v1/manufacturing/gst/gstr1${suffix}`);
  },

  gstr2Summary: (from?: string, to?: string, legalEntityId?: string) => {
    const q = new URLSearchParams();
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    if (legalEntityId) q.set('legalEntityId', legalEntityId);
    const suffix = q.toString() ? `?${q}` : '';
    return mfgRequest<Record<string, unknown>>(`/api/v1/manufacturing/gst/gstr2${suffix}`);
  },

  gstr3bSummary: (from?: string, to?: string, legalEntityId?: string) => {
    const q = new URLSearchParams();
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    if (legalEntityId) q.set('legalEntityId', legalEntityId);
    const suffix = q.toString() ? `?${q}` : '';
    return mfgRequest<Record<string, unknown>>(`/api/v1/manufacturing/gst/gstr3b${suffix}`);
  },

  gstComplianceOverview: (from?: string, to?: string, legalEntityId?: string) => {
    const q = new URLSearchParams();
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    if (legalEntityId) q.set('legalEntityId', legalEntityId);
    const suffix = q.toString() ? `?${q}` : '';
    return mfgRequest<Record<string, unknown>>(`/api/v1/manufacturing/gst/compliance-overview${suffix}`);
  },

  branchStockValuation: () =>
    mfgRequest<Record<string, unknown>>('/api/v1/manufacturing/branches/stock-valuation'),

  downloadBranchStockValuationCsv: async () => {
    const token = getManufacturingToken();
    const res = await fetch(`${getApiUrl()}/api/v1/manufacturing/branches/stock-valuation.csv`, {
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
    a.download = `mfg-branch-stock-valuation.csv`;
    a.click();
    URL.revokeObjectURL(url);
  },

  gstPortalStatus: () =>
    mfgRequest<Record<string, unknown>>('/api/v1/manufacturing/gst/portal/status'),

  gstPortalRequestOtp: (username: string) =>
    mfgRequest<Record<string, unknown>>('/api/v1/manufacturing/gst/portal/otp/request', {
      method: 'POST',
      body: { username },
    }),

  gstPortalVerifyOtp: (otp: string) =>
    mfgRequest<Record<string, unknown>>('/api/v1/manufacturing/gst/portal/otp/verify', {
      method: 'POST',
      body: { otp },
    }),

  gstPortalLogout: () =>
    mfgRequest<Record<string, unknown>>('/api/v1/manufacturing/gst/portal/logout', {
      method: 'POST',
      body: {},
    }),

  gstPortalSaveGstr1: (from?: string, to?: string) =>
    mfgRequest<Record<string, unknown>>('/api/v1/manufacturing/gst/portal/gstr1/save', {
      method: 'POST',
      body: { from, to },
    }),

  ewayBillStatus: () =>
    mfgRequest<Record<string, unknown>>('/api/v1/manufacturing/eway-bill/status'),

  ewayBillUpdateSettings: (body: {
    enabled?: boolean;
    sandbox?: boolean;
    email?: string;
    username?: string;
    password?: string;
  }) =>
    mfgRequest<Record<string, unknown>>('/api/v1/manufacturing/eway-bill/settings', {
      method: 'PATCH',
      body,
    }),

  ewayBillTestAuth: (body?: { gstStateCode?: string; gstin?: string }) =>
    mfgRequest<Record<string, unknown>>('/api/v1/manufacturing/eway-bill/test-auth', {
      method: 'POST',
      body: body ?? {},
    }),

  ewayBillGenerateForTransfer: (transferId: string) =>
    mfgRequest<{ ewayBillNo?: string; validUpto?: string | null; mockMode?: boolean }>(
      `/api/v1/manufacturing/eway-bill/stock-transfers/${transferId}/generate`,
      { method: 'POST', body: {} },
    ),

  ewayBillGenerateForSupplyBill: (billId: string, body?: { vehicleNo?: string; allowMockOnFailure?: boolean }) =>
    mfgRequest<{
      ok?: boolean;
      ewayBillNo?: string;
      validUpto?: string | null;
      previewOnly?: boolean;
      apiError?: string;
      message?: string;
      print?: { html?: string; ewayBillNo?: string; layout?: string };
    }>(`/api/v1/manufacturing/eway-bill/supply-bills/${billId}/generate`, {
      method: 'POST',
      body: body ?? {},
    }),

  ewayBillPrintSupplyBill: (billId: string) =>
    mfgRequest<{ html?: string; ewayBillNo?: string; layout?: string }>(
      `/api/v1/manufacturing/eway-bill/supply-bills/${billId}/print`,
    ),

  ewayBillSandboxSample: (gstStateCode?: string) => {
    const q = gstStateCode ? `?gstStateCode=${encodeURIComponent(gstStateCode)}` : '';
    return mfgRequest<Record<string, unknown>>(`/api/v1/manufacturing/eway-bill/sandbox/sample${q}`);
  },

  ewayBillSandboxGenerate: (body: {
    gstStateCode?: string;
    vehicleNo?: string;
    docNo?: string;
    isInterState?: boolean;
    allowMockOnFailure?: boolean;
  }) =>
    mfgRequest<{
      ok?: boolean;
      ewayBillNo?: string;
      validUpto?: string | null;
      previewOnly?: boolean;
      apiError?: string;
      message?: string;
      invoice?: Record<string, unknown>;
      ewayPayload?: Record<string, unknown>;
      print?: { html?: string; ewayBillNo?: string; layout?: string };
    }>('/api/v1/manufacturing/eway-bill/sandbox/generate', {
      method: 'POST',
      body,
    }),

  ewayBillSandboxPrint: (params?: { ewayBillNo?: string; gstStateCode?: string; vehicleNo?: string }) => {
    const q = new URLSearchParams();
    if (params?.ewayBillNo) q.set('ewayBillNo', params.ewayBillNo);
    if (params?.gstStateCode) q.set('gstStateCode', params.gstStateCode);
    if (params?.vehicleNo) q.set('vehicleNo', params.vehicleNo);
    const suffix = q.toString() ? `?${q.toString()}` : '';
    return mfgRequest<{ html?: string; ewayBillNo?: string; layout?: string }>(
      `/api/v1/manufacturing/eway-bill/sandbox/print${suffix}`,
    );
  },

  downloadGstCsv: async (
    kind: 'gstr1' | 'gstr1-b2b' | 'gstr1-hsn' | 'gstr2' | 'gstr3b',
    from?: string,
    to?: string,
    legalEntityId?: string,
  ) => {
    const token = getManufacturingToken();
    const q = new URLSearchParams();
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    if (legalEntityId) q.set('legalEntityId', legalEntityId);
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

  processableCans: (linkedFinishedProductIds?: string[]) => {
    const ids = (linkedFinishedProductIds ?? []).filter(Boolean);
    const q =
      ids.length > 1
        ? `?linkedFinishedProductIds=${encodeURIComponent(ids.join(','))}`
        : ids.length === 1
          ? `?linkedFinishedProductId=${encodeURIComponent(ids[0])}`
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
    mfgRequest<{
      batchNo?: string;
      tankLotNo?: string | null;
      runNo?: string;
    }>('/api/v1/manufacturing/packing/runs', { method: 'POST', body }),

  createBulkPackingRuns: (body: {
    tankLotId: string;
    warehouseId: string;
    lines: Array<{ bomId: string; qtyBottles: number }>;
  }) =>
    mfgRequest<{
      lineCount: number;
      runs: Array<{ runNo: string; batchNo: string; tankLotNo: string | null }>;
    }>('/api/v1/manufacturing/packing/runs/bulk', { method: 'POST', body }),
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

  internalChildSalesDesk: () =>
    mfgRequest<{ bills?: unknown[] }>('/api/v1/manufacturing/sales/internal-desk'),

  supplyBills: (params?: {
    status?: string;
    overdue?: boolean;
    partnerId?: string;
    saleChannel?: string;
    excludeInternal?: boolean;
  }) => {
    const q = new URLSearchParams();
    if (params?.status) q.set('status', params.status);
    if (params?.overdue) q.set('overdue', 'true');
    if (params?.partnerId) q.set('partnerId', params.partnerId);
    if (params?.saleChannel) q.set('saleChannel', params.saleChannel);
    if (params?.excludeInternal) q.set('excludeInternal', 'true');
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

  previewGatePass: (token: string) =>
    mfgRequest<Record<string, unknown>>(
      `/api/v1/manufacturing/gate/preview?token=${encodeURIComponent(token)}`,
    ),

  uploadGateExitPhoto: async (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    const token = getManufacturingToken();
    const res = await fetch(`${getApiUrl()}/api/v1/manufacturing/gate/exit-photo/uploads`, {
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

  scanGatePass: (body: {
    qrToken: string;
    notes?: string;
    exitPhotoUrl?: string;
    exitPhotoName?: string;
  }) => mfgRequest('/api/v1/manufacturing/gate/scan', { method: 'POST', body }),

  approveGatePassExit: (
    passId: string,
    body?: { notes?: string; exitPhotoUrl?: string; exitPhotoName?: string },
  ) =>
    mfgRequest(`/api/v1/manufacturing/gate/passes/${passId}/approve`, {
      method: 'POST',
      body: body ?? {},
    }),

  hrmRoles: () =>
    mfgRequest<{ roles?: { code: string; name: string; description?: string; group?: string }[] }>(
      '/api/v1/manufacturing/hrm/roles',
    ),

  hrmDepartments: (activeOnly = false) =>
    mfgRequest(`/api/v1/manufacturing/hrm/departments?activeOnly=${activeOnly}`),
  createHrmDepartment: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/hrm/departments', { method: 'POST', body }),
  updateHrmDepartment: (id: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/hrm/departments/${id}`, { method: 'PUT', body }),
  deleteHrmDepartment: (id: string) =>
    mfgRequest(`/api/v1/manufacturing/hrm/departments/${id}`, { method: 'DELETE' }),

  hrmDesignations: (departmentId?: string) => {
    const q = departmentId ? `?departmentId=${departmentId}` : '';
    return mfgRequest(`/api/v1/manufacturing/hrm/designations${q}`);
  },
  createHrmDesignation: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/hrm/designations', { method: 'POST', body }),
  updateHrmDesignation: (id: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/hrm/designations/${id}`, { method: 'PUT', body }),
  deleteHrmDesignation: (id: string) =>
    mfgRequest(`/api/v1/manufacturing/hrm/designations/${id}`, { method: 'DELETE' }),

  hrmShifts: (activeOnly = false) =>
    mfgRequest(`/api/v1/manufacturing/hrm/shifts?activeOnly=${activeOnly}`),
  createHrmShift: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/hrm/shifts', { method: 'POST', body }),
  updateHrmShift: (id: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/hrm/shifts/${id}`, { method: 'PUT', body }),
  deleteHrmShift: (id: string) =>
    mfgRequest(`/api/v1/manufacturing/hrm/shifts/${id}`, { method: 'DELETE' }),

  employees: (
    activeOnly = true,
    filters?: {
      departmentId?: string;
      employeeType?: string;
      fieldOnly?: boolean;
      legalEntityId?: string;
      workPlacement?: string;
      retailBranchId?: string;
      workforceScope?: 'branch' | 'company';
    },
  ) => {
    const params = new URLSearchParams({ activeOnly: String(activeOnly) });
    if (filters?.departmentId) params.set('departmentId', filters.departmentId);
    if (filters?.employeeType) params.set('employeeType', filters.employeeType);
    if (filters?.fieldOnly) params.set('fieldOnly', 'true');
    if (filters?.legalEntityId) params.set('legalEntityId', filters.legalEntityId);
    if (filters?.workPlacement) params.set('workPlacement', filters.workPlacement);
    if (filters?.retailBranchId) params.set('retailBranchId', filters.retailBranchId);
    if (filters?.workforceScope) params.set('workforceScope', filters.workforceScope);
    return mfgRequest<{ employees?: unknown[] }>(`/api/v1/manufacturing/hrm/employees?${params}`);
  },

  hrmEmployeeIdCard: (employeeId: string, retailBranchId?: string) => {
    const q = retailBranchId ? `?retailBranchId=${encodeURIComponent(retailBranchId)}` : '';
    return mfgRequest<{
      html?: string;
      fileName?: string;
      layout?: string;
      orientation?: string;
      idCardDisplayNumber?: string;
      employee?: { employeeCode?: string; fullName?: string; id?: string };
    }>(`/api/v1/manufacturing/hrm/employees/${employeeId}/id-card${q}`);
  },

  hrmIdCardSettingsPreview: (params?: {
    orientation?: 'vertical' | 'horizontal';
    primaryColor?: string;
    accentColor?: string;
  }) => {
    const q = new URLSearchParams();
    if (params?.orientation) q.set('orientation', params.orientation);
    if (params?.primaryColor) q.set('primaryColor', params.primaryColor);
    if (params?.accentColor) q.set('accentColor', params.accentColor);
    const suffix = q.toString() ? `?${q}` : '';
    return mfgRequest<{
      html?: string;
      layout?: string;
      orientation?: string;
      idCardDisplayNumber?: string;
      sampleBranchCode?: string;
    }>(`/api/v1/manufacturing/hrm/id-card/settings-preview${suffix}`);
  },

  listEmployeeBranchMovements: (params?: {
    status?: string;
    employeeId?: string;
    movementType?: string;
  }) => {
    const q = new URLSearchParams();
    if (params?.status) q.set('status', params.status);
    if (params?.employeeId) q.set('employeeId', params.employeeId);
    if (params?.movementType) q.set('movementType', params.movementType);
    const suffix = q.toString() ? `?${q}` : '';
    return mfgRequest<{ movements?: unknown[] }>(
      `/api/v1/manufacturing/hrm/employee-movements${suffix}`,
    );
  },

  createEmployeeBranchMovement: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/hrm/employee-movements', { method: 'POST', body }),

  approveEmployeeBranchMovement: (id: string) =>
    mfgRequest(`/api/v1/manufacturing/hrm/employee-movements/${id}/approve`, { method: 'POST' }),

  rejectEmployeeBranchMovement: (id: string, reason: string) =>
    mfgRequest(`/api/v1/manufacturing/hrm/employee-movements/${id}/reject`, {
      method: 'POST',
      body: { reason },
    }),

  getEmployee: (id: string) => mfgRequest(`/api/v1/manufacturing/hrm/employees/${id}`),
  myEmployee: () => mfgRequest('/api/v1/manufacturing/hrm/employees/me'),
  setMpin: (body: { mpin: string; currentMpin?: string }) =>
    mfgRequest<{ message?: string }>('/api/v1/auth/mpin', { method: 'POST', body }),
  myLeaveBalances: () => mfgRequest('/api/v1/manufacturing/hrm/leave/me/balances'),
  myLeaveRequests: () => mfgRequest('/api/v1/manufacturing/hrm/leave/me/requests'),
  applyMyLeave: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/hrm/leave/me/requests', { method: 'POST', body }),

  createEmployee: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/hrm/employees', { method: 'POST', body }),

  updateEmployee: (id: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/hrm/employees/${id}`, { method: 'PUT', body }),

  deleteEmployee: (id: string) =>
    mfgRequest(`/api/v1/manufacturing/hrm/employees/${id}`, { method: 'DELETE' }),

  inviteEmployee: (id: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/hrm/employees/${id}/invite`, { method: 'POST', body }),

  addEmployeeDocument: (employeeId: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/hrm/employees/${employeeId}/documents`, { method: 'POST', body }),

  deleteEmployeeDocument: (employeeId: string, docId: string) =>
    mfgRequest(`/api/v1/manufacturing/hrm/employees/${employeeId}/documents/${docId}`, { method: 'DELETE' }),

  addEmployeeExperience: (employeeId: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/hrm/employees/${employeeId}/experience`, { method: 'POST', body }),

  hrmAttendance: (from: string, to: string, employeeId?: string) => {
    const params = new URLSearchParams({ from, to });
    if (employeeId) params.set('employeeId', employeeId);
    return mfgRequest(`/api/v1/manufacturing/hrm/attendance?${params}`);
  },

  markHrmAttendance: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/hrm/attendance', { method: 'POST', body }),

  fieldHrmCheckIn: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/hrm/attendance/field-check-in', { method: 'POST', body }),

  faceHrmCheckIn: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/hrm/attendance/face-check-in', { method: 'POST', body }),

  hrmGeoConfig: () => mfgRequest<{ hrmConfig?: Record<string, unknown> }>('/api/v1/manufacturing/hrm/geo-config'),

  hrmFieldRoutes: (from: string, to: string, employeeId?: string) => {
    const params = new URLSearchParams({ from, to });
    if (employeeId) params.set('employeeId', employeeId);
    return mfgRequest<{ pings?: unknown[] }>(`/api/v1/manufacturing/hrm/field-routes?${params}`);
  },

  fieldRoutePing: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/hrm/field-routes/ping', { method: 'POST', body }),

  hrmAttendancePunches: (from: string, to: string, employeeId?: string) => {
    const params = new URLSearchParams({ from, to });
    if (employeeId) params.set('employeeId', employeeId);
    return mfgRequest<{ punches?: unknown[] }>(`/api/v1/manufacturing/hrm/attendance/punches?${params}`);
  },

  hrmAttendanceFaceLog: (from: string, to: string, employeeId?: string) => {
    const params = new URLSearchParams({ from, to });
    if (employeeId) params.set('employeeId', employeeId);
    return mfgRequest<{
      from: string;
      to: string;
      summary: { total: number; success: number; failed: number };
      entries: unknown[];
    }>(`/api/v1/manufacturing/hrm/attendance/face-log?${params}`);
  },

  hrmAttendancePunch: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/hrm/attendance/punch', { method: 'POST', body }),

  hrmAttendanceSync: (punches: Record<string, unknown>[]) =>
    mfgRequest('/api/v1/manufacturing/hrm/attendance/sync', {
      method: 'POST',
      body: { punches },
    }),

  hrmBindDevice: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/hrm/devices/bind', { method: 'POST', body }),

  hrmEnrollFace: (employeeId: string, photoUrl: string) =>
    mfgRequest(`/api/v1/manufacturing/hrm/employees/${employeeId}/face/enroll`, {
      method: 'POST',
      body: { photoUrl },
    }),

  hrmFaceEnrollment: (employeeId: string) =>
    mfgRequest<{ enrollment?: { status?: string; photoUrl?: string }; punchReady?: boolean }>(
      `/api/v1/manufacturing/hrm/employees/${employeeId}/face/enrollment`,
    ),

  hrmPendingFaceEnrollments: () =>
    mfgRequest<{ enrollments?: Array<Record<string, unknown>> }>(
      '/api/v1/manufacturing/hrm/face/enrollments/pending',
    ),

  hrmReviewFaceEnrollment: (enrollmentId: string, decision: 'APPROVED' | 'REJECTED') =>
    mfgRequest(`/api/v1/manufacturing/hrm/face/enrollments/${enrollmentId}/review`, {
      method: 'PATCH',
      body: { decision },
    }),

  hrmAttendanceCorrections: (status?: string) => {
    const q = status ? `?status=${status}` : '';
    return mfgRequest(`/api/v1/manufacturing/hrm/attendance/corrections${q}`);
  },

  hrmRequestAttendanceCorrection: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/hrm/attendance/corrections', { method: 'POST', body }),

  hrmReviewAttendanceCorrection: (id: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/hrm/attendance/corrections/${id}`, { method: 'PATCH', body }),

  hrmAttendanceFlags: (reviewed?: boolean) => {
    const q = reviewed !== undefined ? `?reviewed=${reviewed}` : '';
    return mfgRequest(`/api/v1/manufacturing/hrm/attendance/flags${q}`);
  },

  hrmReviewAttendanceFlag: (id: string) =>
    mfgRequest(`/api/v1/manufacturing/hrm/attendance/flags/${id}/review`, { method: 'PATCH', body: {} }),

  hrmReviewHrVerifyAttendanceFlag: (
    id: string,
    body: { decision: 'APPROVED' | 'REJECTED'; reviewNote?: string },
  ) =>
    mfgRequest(`/api/v1/manufacturing/hrm/attendance/flags/${id}/hr-verify`, {
      method: 'PATCH',
      body,
    }),

  hrmWorkSites: (activeOnly = true) =>
    mfgRequest(`/api/v1/manufacturing/hrm/work-sites?activeOnly=${activeOnly}`),

  createHrmWorkSite: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/hrm/work-sites', { method: 'POST', body }),

  updateHrmWorkSite: (workSiteId: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/hrm/work-sites/${workSiteId}`, { method: 'PATCH', body }),

  retireHrmWorkSite: (workSiteId: string) =>
    mfgRequest(`/api/v1/manufacturing/hrm/work-sites/${workSiteId}`, { method: 'DELETE' }),

  assignHrmWorkSite: (workSiteId: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/hrm/work-sites/${workSiteId}/assign`, { method: 'POST', body }),

  hrmRosters: (from: string, to: string, employeeId?: string) => {
    const params = new URLSearchParams({ from, to });
    if (employeeId) params.set('employeeId', employeeId);
    return mfgRequest(`/api/v1/manufacturing/hrm/rosters?${params}`);
  },

  upsertHrmRoster: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/hrm/rosters', { method: 'POST', body }),

  hrmLeaveTypes: () => mfgRequest('/api/v1/manufacturing/hrm/leave/types'),
  createHrmLeaveType: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/hrm/leave/types', { method: 'POST', body }),

  hrmLeavePolicies: () => mfgRequest('/api/v1/manufacturing/hrm/leave/policies'),
  createHrmLeavePolicy: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/hrm/leave/policies', { method: 'POST', body }),
  updateHrmLeavePolicy: (id: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/hrm/leave/policies/${id}`, { method: 'PATCH', body }),
  setHrmLeavePolicyRoleRule: (body: { roleCode: string; policyId: string }) =>
    mfgRequest('/api/v1/manufacturing/hrm/leave/policies/role-rules', { method: 'PUT', body }),
  previewHrmEmployeeLeavePolicy: (employeeId: string) =>
    mfgRequest(`/api/v1/manufacturing/hrm/leave/policies/preview?employeeId=${employeeId}`),

  hrmLeaveBalances: (employeeId?: string) => {
    const q = employeeId ? `?employeeId=${employeeId}` : '';
    return mfgRequest(`/api/v1/manufacturing/hrm/leave/balances${q}`);
  },
  initHrmLeaveBalances: (body: { employeeId?: string; year?: number; syncFromPolicy?: boolean }) =>
    mfgRequest('/api/v1/manufacturing/hrm/leave/balances/init', { method: 'POST', body }),
  updateHrmLeaveBalance: (id: string, body: { allotted: number }) =>
    mfgRequest(`/api/v1/manufacturing/hrm/leave/balances/${id}`, { method: 'PATCH', body }),
  hrmLeaveRequests: (status?: string) => {
    const q = status ? `?status=${status}` : '';
    return mfgRequest(`/api/v1/manufacturing/hrm/leave/requests${q}`);
  },
  applyHrmLeave: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/hrm/leave/requests', { method: 'POST', body }),
  reviewHrmLeave: (id: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/hrm/leave/requests/${id}`, { method: 'PATCH', body }),

  revokeHrmLeave: (id: string, body?: { reason?: string }) =>
    mfgRequest(`/api/v1/manufacturing/hrm/leave/requests/${id}/revoke`, {
      method: 'POST',
      body: body ?? {},
    }),

  hrmAdvances: (employeeId?: string) => {
    const q = employeeId ? `?employeeId=${employeeId}` : '';
    return mfgRequest(`/api/v1/manufacturing/hrm/advances${q}`);
  },
  createHrmAdvance: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/hrm/advances', { method: 'POST', body }),

  hrmDeductions: (employeeId?: string, pendingOnly = false) => {
    const params = new URLSearchParams();
    if (employeeId) params.set('employeeId', employeeId);
    if (pendingOnly) params.set('pendingOnly', 'true');
    const q = params.toString() ? `?${params}` : '';
    return mfgRequest(`/api/v1/manufacturing/hrm/deductions${q}`);
  },
  createHrmDeduction: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/hrm/deductions', { method: 'POST', body }),

  hrmExitClearances: (status?: string) => {
    const q = status ? `?status=${status}` : '';
    return mfgRequest(`/api/v1/manufacturing/hrm/exit${q}`);
  },
  initiateHrmExit: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/hrm/exit', { method: 'POST', body }),
  updateHrmExitChecklist: (id: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/hrm/exit/${id}`, { method: 'PATCH', body }),

  hrmPayrollPreview: (
    from: string,
    to: string,
    filters?: { legalEntityId?: string; retailBranchId?: string; employeeId?: string },
  ) => {
    const params = new URLSearchParams({ from, to });
    if (filters?.legalEntityId) params.set('legalEntityId', filters.legalEntityId);
    if (filters?.retailBranchId) params.set('retailBranchId', filters.retailBranchId);
    if (filters?.employeeId) params.set('employeeId', filters.employeeId);
    return mfgRequest(`/api/v1/manufacturing/hrm/payroll/preview?${params}`);
  },

  createHrmPayrollRun: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/hrm/payroll/runs', { method: 'POST', body }),

  hrmPayrollRuns: () => mfgRequest('/api/v1/manufacturing/hrm/payroll/runs'),

  getHrmPayrollRun: (id: string) => mfgRequest(`/api/v1/manufacturing/hrm/payroll/runs/${id}`),

  updateHrmPayrollLine: (runId: string, lineId: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/hrm/payroll/runs/${runId}/lines/${lineId}`, { method: 'PATCH', body }),

  updateHrmPayrollStatus: (id: string, status: 'APPROVED' | 'PAID') =>
    mfgRequest(`/api/v1/manufacturing/hrm/payroll/runs/${id}/status`, { method: 'PATCH', body: { status } }),

  uploadHrmDocument: async (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    const token = getManufacturingToken();
    const res = await fetch(`${getApiUrl()}/api/v1/manufacturing/hrm/documents/uploads`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: fd,
    });
    const json = (await res.json()) as { success?: boolean; message?: string; data?: { url?: string; fileName?: string } };
    if (!res.ok || json.success === false) {
      throw new ApiError(res.status, json.message || 'Upload failed');
    }
    const data = json.data ?? json;
    return {
      url: (data as { url?: string }).url ?? '',
      fileName: (data as { fileName?: string }).fileName ?? file.name,
    };
  },

  uploadExpenseReceipt: async (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    const token = getManufacturingToken();
    const res = await fetch(`${getApiUrl()}/api/v1/manufacturing/expenses/receipts/uploads`, {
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

  expenseCategories: () =>
    mfgRequest<{
      categories?: Array<{ id: string; name: string; slug: string }>;
      systemCategories?: string[];
      incomeCategories?: string[];
    }>('/api/v1/manufacturing/expenses/categories'),

  createExpenseCategory: (name: string) =>
    mfgRequest('/api/v1/manufacturing/expenses/categories', {
      method: 'POST',
      body: { name },
    }),

  expenses: (params?: {
    from?: string;
    to?: string;
    category?: string;
    status?: string;
    employeeId?: string;
    retailBranchId?: string;
    search?: string;
  }) => {
    const q = new URLSearchParams();
    if (params?.from) q.set('from', params.from);
    if (params?.to) q.set('to', params.to);
    if (params?.category) q.set('category', params.category);
    if (params?.status) q.set('status', params.status);
    if (params?.employeeId) q.set('employeeId', params.employeeId);
    if (params?.retailBranchId) q.set('retailBranchId', params.retailBranchId);
    if (params?.search) q.set('search', params.search);
    const suffix = q.toString() ? `?${q}` : '';
    return mfgRequest<{
      expenses?: unknown[];
      summary?: Record<string, number>;
      pendingCount?: number;
    }>(`/api/v1/manufacturing/expenses${suffix}`);
  },

  createExpense: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/expenses', { method: 'POST', body }),

  updateExpense: (id: string, body: { retailBranchId?: string; description?: string }) =>
    mfgRequest(`/api/v1/manufacturing/expenses/${id}`, { method: 'PUT', body }),

  approveExpense: (id: string) =>
    mfgRequest(`/api/v1/manufacturing/expenses/${id}/approve`, { method: 'POST' }),

  rejectExpense: (id: string, reason?: string) =>
    mfgRequest(`/api/v1/manufacturing/expenses/${id}/reject`, {
      method: 'POST',
      body: { reason },
    }),

  incomes: (params?: { from?: string; to?: string; status?: string }) => {
    const q = new URLSearchParams();
    if (params?.from) q.set('from', params.from);
    if (params?.to) q.set('to', params.to);
    if (params?.status) q.set('status', params.status);
    const suffix = q.toString() ? `?${q}` : '';
    return mfgRequest<{
      incomes?: unknown[];
      summary?: Record<string, number>;
      pendingCount?: number;
    }>(`/api/v1/manufacturing/income${suffix}`);
  },

  createIncome: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/income', { method: 'POST', body }),

  approveIncome: (id: string) =>
    mfgRequest(`/api/v1/manufacturing/income/${id}/approve`, { method: 'POST' }),

  rejectIncome: (id: string, reason?: string) =>
    mfgRequest(`/api/v1/manufacturing/income/${id}/reject`, {
      method: 'POST',
      body: { reason },
    }),

  dayBook: (from?: string, to?: string, retailBranchId?: string, legalEntityId?: string) => {
    const q = new URLSearchParams();
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    if (retailBranchId) q.set('retailBranchId', retailBranchId);
    if (legalEntityId) q.set('legalEntityId', legalEntityId);
    const suffix = q.toString() ? `?${q}` : '';
    return mfgRequest<{
      branchScope?: string;
      balances?: Array<{ account: string; balance: number; label?: string; bankAccountId?: string }>;
      periodIn?: number;
      periodOut?: number;
      netFlow?: number;
      dailySummary?: Array<{ date: string; moneyIn: number; moneyOut: number; net: number; count: number }>;
      entries?: unknown[];
    }>(`/api/v1/manufacturing/treasury/day-book${suffix}`);
  },

  businessSalesReport: (retailBranchId?: string, legalEntityId?: string) => {
    const q = new URLSearchParams();
    if (retailBranchId) q.set('retailBranchId', retailBranchId);
    if (legalEntityId) q.set('legalEntityId', legalEntityId);
    const suffix = q.toString() ? `?${q}` : '';
    return mfgRequest<{
      asOf?: string;
      branchScope?: string;
      dtd?: Record<string, number | string>;
      mtd?: Record<string, number | string>;
      ytd?: Record<string, number | string>;
    }>(`/api/v1/manufacturing/treasury/business-sales-report${suffix}`);
  },

  cashLedger: (
    account = 'CASH',
    from?: string,
    to?: string,
    retailBranchId?: string,
    bankAccountId?: string,
    legalEntityId?: string,
  ) => {
    const q = new URLSearchParams({ account });
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    if (retailBranchId) q.set('retailBranchId', retailBranchId);
    if (bankAccountId) q.set('bankAccountId', bankAccountId);
    if (legalEntityId) q.set('legalEntityId', legalEntityId);
    return mfgRequest<{
      account?: string;
      balance?: number;
      periodIn?: number;
      periodOut?: number;
      entries?: unknown[];
    }>(`/api/v1/manufacturing/treasury/cash-ledger?${q}`);
  },

  treasuryCashPosition: (retailBranchId: string) => {
    const q = new URLSearchParams({ retailBranchId });
    return mfgRequest<Record<string, unknown>>(`/api/v1/manufacturing/treasury/cash-position?${q}`);
  },

  previewLegacyCashLedgerSync: (body: {
    retailBranchId?: string;
    from?: string;
    to?: string;
  }) =>
    mfgRequest<Record<string, unknown>>('/api/v1/manufacturing/treasury/legacy-cash-ledger/preview', {
      method: 'POST',
      body,
    }),

  applyLegacyCashLedgerSync: (body: {
    retailBranchId?: string;
    from?: string;
    to?: string;
    confirm: boolean;
  }) =>
    mfgRequest<Record<string, unknown>>('/api/v1/manufacturing/treasury/legacy-cash-ledger/apply', {
      method: 'POST',
      body,
    }),

  listTreasuryBankAccounts: (legalEntityId?: string) => {
    const q = legalEntityId ? `?legalEntityId=${encodeURIComponent(legalEntityId)}` : '';
    return mfgRequest<{ accounts?: Array<Record<string, unknown>> }>(
      `/api/v1/manufacturing/treasury/bank-accounts${q}`,
    );
  },

  createTreasuryBankAccount: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/treasury/bank-accounts', { method: 'POST', body }),

  updateTreasuryBankAccount: (id: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/treasury/bank-accounts/${id}`, { method: 'PATCH', body }),

  branchDigitalLedger: (
    from?: string,
    to?: string,
    retailBranchId?: string,
    bankAccountId?: string,
    legalEntityId?: string,
  ) => {
    const q = new URLSearchParams();
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    if (retailBranchId) q.set('retailBranchId', retailBranchId);
    if (bankAccountId) q.set('bankAccountId', bankAccountId);
    if (legalEntityId) q.set('legalEntityId', legalEntityId);
    const suffix = q.toString() ? `?${q}` : '';
    return mfgRequest<Record<string, unknown>>(
      `/api/v1/manufacturing/treasury/branch-digital-ledger${suffix}`,
    );
  },

  treasuryBankLedger: (id: string, from?: string, to?: string, retailBranchId?: string) => {
    const q = new URLSearchParams();
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    if (retailBranchId) q.set('retailBranchId', retailBranchId);
    const suffix = q.toString() ? `?${q}` : '';
    return mfgRequest<{
      balance?: number;
      entries?: unknown[];
    }>(`/api/v1/manufacturing/treasury/bank-accounts/${id}/ledger${suffix}`);
  },

  listCashTransfers: (params?: {
    retailBranchId?: string;
    status?: string;
    legalEntityId?: string;
  }) => {
    const q = new URLSearchParams();
    if (params?.retailBranchId) q.set('retailBranchId', params.retailBranchId);
    if (params?.status) q.set('status', params.status);
    if (params?.legalEntityId) q.set('legalEntityId', params.legalEntityId);
    const suffix = q.toString() ? `?${q}` : '';
    return mfgRequest<{ transfers?: Array<Record<string, unknown>> }>(
      `/api/v1/manufacturing/treasury/cash-transfers${suffix}`,
    );
  },

  approveCashTransfer: (id: string) =>
    mfgRequest(`/api/v1/manufacturing/treasury/cash-transfers/${id}/approve`, { method: 'POST' }),

  rejectCashTransfer: (id: string, reason?: string) =>
    mfgRequest(`/api/v1/manufacturing/treasury/cash-transfers/${id}/reject`, {
      method: 'POST',
      body: { reason },
    }),

  createTreasuryVoucher: (body: {
    direction: 'IN' | 'OUT';
    account: 'CASH' | 'BANK' | 'UPI';
    amount: number;
    narration: string;
    entryDate?: string;
    refNo?: string;
    retailBranchId?: string;
    legalEntityId?: string;
    bankAccountId?: string;
  }) => mfgRequest('/api/v1/manufacturing/treasury/vouchers', { method: 'POST', body }),

  profitAndLoss: (from?: string, to?: string, legalEntityId?: string) => {
    const q = new URLSearchParams();
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    if (legalEntityId) q.set('legalEntityId', legalEntityId);
    const suffix = q.toString() ? `?${q}` : '';
    return mfgRequest<Record<string, unknown>>(
      `/api/v1/manufacturing/treasury/profit-loss${suffix}`,
    );
  },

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

  getPaymentCollectSettings: () =>
    mfgRequest<Record<string, unknown>>('/api/v1/manufacturing/finance/payment-collect/settings'),

  updatePaymentCollectSettings: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/finance/payment-collect/settings', { method: 'PATCH', body }),

  getPaymentCollectDesk: () =>
    mfgRequest<{
      upiDynamicQrEnabled?: boolean;
      cashfreeConfigured?: boolean;
      razorpayConfigured?: boolean;
      razorpayCheckoutEnabled?: boolean;
      razorpayKeyId?: string | null;
      razorpayMode?: 'test' | 'live' | null;
      preferredCollectProvider?: 'RAZORPAY' | 'CASHFREE' | 'MANUAL';
      upiDynamicQrSetting?: boolean;
    }>('/api/v1/manufacturing/finance/payment-collect/desk'),

  createRazorpayCollectOrder: (body: {
    retailBranchId: string;
    amountInr: number;
    customerMobile?: string;
    customerName?: string;
  }) =>
    mfgRequest<{
      orderId: string;
      amount: number;
      amountInr: number;
      currency: string;
      keyId: string;
      mode?: string;
      qrId?: string | null;
      qrImageUrl?: string | null;
      qrUrl?: string | null;
      paymentLinkId?: string | null;
    }>('/api/v1/manufacturing/finance/payment-collect/razorpay/create-order', {
      method: 'POST',
      body,
    }),

  verifyRazorpayCollect: (body: {
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
  }) =>
    mfgRequest<{ success?: boolean; razorpayOrderId?: string; razorpayPaymentId?: string }>(
      '/api/v1/manufacturing/finance/payment-collect/razorpay/verify',
      { method: 'POST', body },
    ),

  getRazorpayCollectOrderStatus: (
    orderId: string,
    opts?: { paymentLinkId?: string; qrId?: string },
  ) => {
    const params = new URLSearchParams();
    if (opts?.paymentLinkId) params.set('paymentLinkId', opts.paymentLinkId);
    if (opts?.qrId) params.set('qrId', opts.qrId);
    const q = params.toString() ? `?${params.toString()}` : '';
    return mfgRequest<{
      orderId: string;
      orderStatus: string;
      paid: boolean;
      paymentId?: string | null;
    }>(
      `/api/v1/manufacturing/finance/payment-collect/razorpay/orders/${encodeURIComponent(orderId)}${q}`,
    );
  },

  createRetailCashfreeUpiQr: (body: {
    retailBranchId: string;
    amountInr: number;
    customerMobile?: string;
    customerName?: string;
  }) =>
    mfgRequest<{
      orderId: string;
      amountInr: number;
      qrBase64?: string | null;
      qrUrl?: string | null;
      legalEntityId?: string | null;
      sandbox?: boolean;
    }>('/api/v1/manufacturing/finance/payment-collect/cashfree/retail-upi-qr', {
      method: 'POST',
      body,
    }),

  getCashfreeOrderStatus: (orderId: string, legalEntityId?: string) => {
    const q = legalEntityId ? `?legalEntityId=${encodeURIComponent(legalEntityId)}` : '';
    return mfgRequest<{ orderId: string; orderStatus: string; paid: boolean }>(
      `/api/v1/manufacturing/finance/payment-collect/cashfree/orders/${encodeURIComponent(orderId)}${q}`,
    );
  },

  cashfreePgHealth: () =>
    mfgRequest<{
      ok?: boolean;
      configured?: boolean;
      sandbox?: boolean;
      clientIdPrefix?: string;
      message?: string;
    }>('/api/v1/manufacturing/finance/payment-collect/cashfree/health'),

  testCashfreeUpiQr: (body: { amountInr?: number; legalEntityId?: string }) =>
    mfgRequest<Record<string, unknown>>(
      '/api/v1/manufacturing/finance/payment-collect/cashfree/test-upi-qr',
      { method: 'POST', body },
    ),

  testCashfreePaymentLink: (body: { amountInr?: number; legalEntityId?: string }) =>
    mfgRequest<{
      path?: string;
      linkId?: string;
      linkUrl?: string;
      linkQrBase64?: string | null;
      amountInr?: number;
      notifyUrl?: string;
      hint?: string;
      sandbox?: boolean;
      usedSandboxTestKeys?: boolean;
    }>('/api/v1/manufacturing/finance/payment-collect/cashfree/test-payment-link', {
      method: 'POST',
      body,
    }),

  testDeskCollectionPaths: (body: { amountInr?: number; legalEntityId?: string }) =>
    mfgRequest<{
      desk?: {
        upiDynamicQrEnabled?: boolean;
        upiPaymentLinkEnabled?: boolean;
        cashfreeConfigured?: boolean;
      };
      paymentLink?: { ok?: boolean; message?: string; linkUrl?: string; linkQrBase64?: string | null };
      dynamicQr?: { ok?: boolean; message?: string };
      effectivePath?: 'payment_link' | 'dynamic_qr' | 'manual_fallback';
      fallbackManual?: { ok?: boolean; message?: string };
    }>('/api/v1/manufacturing/finance/payment-collect/cashfree/test-desk-paths', {
      method: 'POST',
      body,
    }),

  probeCashfreeKeys: (body: {
    target: 'default' | 'sandboxTest';
    clientId?: string;
    clientSecret?: string;
    sandbox?: boolean;
    testUpiQr?: boolean;
    sandboxTestClientId?: string;
    sandboxTestClientSecret?: string;
  }) =>
    mfgRequest<{
      ok?: boolean;
      message?: string;
      sandbox?: boolean;
      clientIdPrefix?: string;
      upiQrOk?: boolean;
      upiQrMessage?: string;
      usedSandboxTestKeys?: boolean;
    }>('/api/v1/manufacturing/finance/payment-collect/cashfree/probe', { method: 'POST', body }),

  getPgUiSettings: () =>
    mfgRequest<Record<string, unknown>>('/api/v1/manufacturing/finance/payment-collect/pg-ui/settings'),

  patchPgUiSettings: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/finance/payment-collect/pg-ui/settings', { method: 'PATCH', body }),

  putPgUiRazorpayKeys: (body: {
    keyId: string;
    keySecret?: string;
    webhookSecret?: string;
    companyId?: string;
  }) =>
    mfgRequest('/api/v1/manufacturing/finance/payment-collect/pg-ui/razorpay-keys', {
      method: 'PUT',
      body,
    }),

  verifyPgUiRazorpayKeys: (body?: { companyId?: string }) =>
    mfgRequest<{ ok: boolean; message?: string; mode?: 'test' | 'live' }>(
      '/api/v1/manufacturing/finance/payment-collect/pg-ui/razorpay-keys/verify',
      { method: 'POST', body: body ?? {} },
    ),

  putPgUiKeys: (env: 'production' | 'sandbox', body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/finance/payment-collect/pg-ui/keys/${env}`, {
      method: 'PUT',
      body,
    }),

  verifyPgUiKeys: (env: 'production' | 'sandbox') =>
    mfgRequest<{ ok: boolean; message?: string }>(
      `/api/v1/manufacturing/finance/payment-collect/pg-ui/keys/${env}/verify`,
      { method: 'POST' },
    ),

  runPgUiTest: (body: Record<string, unknown>) =>
    mfgRequest<Record<string, unknown>>('/api/v1/manufacturing/finance/payment-collect/pg-ui/test', {
      method: 'POST',
      body,
    }),

  getPgUiTestStatus: (link: string) =>
    mfgRequest<{ paid: boolean }>(
      `/api/v1/manufacturing/finance/payment-collect/pg-ui/test/status?link=${encodeURIComponent(link)}`,
    ),

  runPgUiRazorpayTestQr: (body: {
    amountInr?: number;
    companyId?: string;
    confirmLive?: boolean;
  }) =>
    mfgRequest<{
      orderId: string;
      amountInr: number;
      qrId?: string | null;
      paymentLinkId?: string | null;
      qrCollectMode?: 'upi_qr' | 'payment_link';
      qrImageUrl?: string | null;
      qrUrl?: string | null;
      mode?: 'live' | 'test';
      hint?: string;
    }>('/api/v1/manufacturing/finance/payment-collect/pg-ui/razorpay/test-qr', {
      method: 'POST',
      body,
    }),

  getPgUiRazorpayTestStatus: (orderId: string, opts?: { qrId?: string; paymentLinkId?: string }) => {
    const params = new URLSearchParams({ orderId });
    if (opts?.qrId) params.set('qrId', opts.qrId);
    if (opts?.paymentLinkId) params.set('paymentLinkId', opts.paymentLinkId);
    return mfgRequest<{ paid: boolean; paymentId?: string | null; orderStatus?: string }>(
      `/api/v1/manufacturing/finance/payment-collect/pg-ui/razorpay/test-status?${params.toString()}`,
    );
  },

  interestSlabs: () =>
    mfgRequest<{ slabs?: unknown[] }>('/api/v1/manufacturing/finance/interest-slabs'),

  createInterestSlab: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/finance/interest-slabs', { method: 'POST', body }),

  updateInterestSlab: (id: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/finance/interest-slabs/${id}`, { method: 'PATCH', body }),

  cashDiscountSlabs: () =>
    mfgRequest<{ slabs?: unknown[] }>('/api/v1/manufacturing/finance/cash-discount-slabs'),

  createCashDiscountSlab: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/finance/cash-discount-slabs', { method: 'POST', body }),

  updateCashDiscountSlab: (id: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/finance/cash-discount-slabs/${id}`, { method: 'PATCH', body }),

  cashDiscountPreview: (billId: string, paymentDate?: string) => {
    const q = paymentDate ? `?paymentDate=${encodeURIComponent(paymentDate)}` : '';
    return mfgRequest<Record<string, unknown>>(
      `/api/v1/manufacturing/sales/bills/${billId}/cash-discount-preview${q}`,
    );
  },

  settlementPreview: (billId: string, paymentDate?: string) => {
    const q = paymentDate ? `?paymentDate=${encodeURIComponent(paymentDate)}` : '';
    return mfgRequest<Record<string, unknown>>(
      `/api/v1/manufacturing/sales/bills/${billId}/settlement-preview${q}`,
    );
  },

  settlementExample: (amount = 100_000, planId?: string) => {
    const params = new URLSearchParams({ amount: String(amount) });
    if (planId) params.set('planId', planId);
    return mfgRequest<{ amount: number; annualRatePercent: number; rows: unknown[] }>(
      `/api/v1/manufacturing/finance/settlement-example?${params}`,
    );
  },

  partnerSalesSummary: (partnerId: string) =>
    mfgRequest<Record<string, unknown>>(`/api/v1/manufacturing/partners/${partnerId}/sales-summary`),

  runInterest: (body?: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/finance/run-interest', { method: 'POST', body: body ?? {} }),

  partnerInterestSummary: (partnerId: string) =>
    mfgRequest<Record<string, unknown>>(
      `/api/v1/manufacturing/finance/partners/${partnerId}/interest-summary`,
    ),

  settlePartnerInterest: (partnerId: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/finance/partners/${partnerId}/interest/settle`, {
      method: 'POST',
      body,
    }),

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

  purchaseGstPreview: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/purchase-gst/preview', { method: 'POST', body }),

  createPurchaseGstInvoice: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/purchase-gst/invoices', { method: 'POST', body }),

  purchaseGstRegister: (params?: Record<string, string | undefined>) => {
    const q = new URLSearchParams();
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        if (v) q.set(k, v);
      }
    }
    const suffix = q.toString() ? `?${q}` : '';
    return mfgRequest<{ rows?: unknown[]; summary?: Record<string, unknown> }>(
      `/api/v1/purchase-gst/register${suffix}`,
    );
  },

  purchaseGstCaReport: (from?: string, to?: string) => {
    const q = new URLSearchParams();
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    const suffix = q.toString() ? `?${q}` : '';
    return mfgRequest<Record<string, unknown>>(`/api/v1/purchase-gst/reports/ca-purchase${suffix}`);
  },

  productGstClassifications: (variantId?: string, productId?: string) => {
    const q = new URLSearchParams();
    if (variantId) q.set('variantId', variantId);
    if (productId) q.set('productId', productId);
    const suffix = q.toString() ? `?${q}` : '';
    return mfgRequest(`/api/v1/purchase-gst/product-classifications${suffix}`);
  },

  fleetListVehicles: (retailBranchId?: string) => {
    const q = retailBranchId ? `?retailBranchId=${encodeURIComponent(retailBranchId)}` : '';
    return mfgRequest<{ vehicles?: Array<Record<string, unknown>> }>(`/api/v1/manufacturing/fleet/vehicles${q}`);
  },

  fleetCreateVehicle: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/fleet/vehicles', { method: 'POST', body }),

  fleetUpdateVehicle: (id: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/fleet/vehicles/${id}`, { method: 'PATCH', body }),

  fleetRetireVehicle: (id: string) =>
    mfgRequest(`/api/v1/manufacturing/fleet/vehicles/${id}`, { method: 'DELETE' }),

  fleetUploadVehiclePhoto: async (vehicleId: string, file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    const token = getManufacturingToken();
    const res = await fetch(`${getApiUrl()}/api/v1/manufacturing/fleet/vehicles/${vehicleId}/photo`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: fd,
    });
    const json = (await res.json()) as { success?: boolean; message?: string; data?: unknown };
    if (!res.ok || json.success === false) {
      throw new ApiError(res.status, json.message || 'Photo upload failed');
    }
    return json.data ?? json;
  },

  fleetDashboard: (retailBranchId: string, logDate?: string) => {
    const q = new URLSearchParams({ retailBranchId });
    if (logDate) q.set('logDate', logDate);
    return mfgRequest<Record<string, unknown>>(`/api/v1/manufacturing/fleet/dashboard?${q}`);
  },

  fleetListLogs: (params: Record<string, string | undefined>) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v) q.set(k, v);
    }
    const suffix = q.toString() ? `?${q}` : '';
    return mfgRequest<{ logs?: Array<Record<string, unknown>> }>(
      `/api/v1/manufacturing/fleet/odometer-logs${suffix}`,
    );
  },

  fleetReviewLog: (id: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/fleet/odometer-logs/${id}/review`, { method: 'POST', body }),

  fleetKmReport: (from: string, to: string, retailBranchId?: string) => {
    const q = new URLSearchParams({ from, to });
    if (retailBranchId) q.set('retailBranchId', retailBranchId);
    return mfgRequest<{
      from?: string;
      to?: string;
      totalKm?: number;
      days?: Array<{
        retailBranchId?: string;
        branchCode?: string;
        branchName?: string;
        vehicleRegistrationNo: string;
        logDate: string;
        km: number;
      }>;
      byBranch?: Array<{
        branchId: string;
        branchCode?: string;
        branchName?: string;
        totalKm: number;
      }>;
    }>(`/api/v1/manufacturing/fleet/reports/km?${q}`);
  },

  fleetOverviewReport: (retailBranchId?: string) => {
    const q = retailBranchId ? `?retailBranchId=${encodeURIComponent(retailBranchId)}` : '';
    return mfgRequest<Record<string, unknown>>(`/api/v1/manufacturing/fleet/reports/overview${q}`);
  },

  fleetVehicleReport: (vehicleId: string, logDate?: string) => {
    const q = logDate ? `?logDate=${encodeURIComponent(logDate)}` : '';
    return mfgRequest<Record<string, unknown>>(`/api/v1/manufacturing/fleet/vehicles/${vehicleId}/report${q}`);
  },

  fleetListVehicleDocuments: (vehicleId: string) =>
    mfgRequest<{ documents?: Array<Record<string, unknown>> }>(
      `/api/v1/manufacturing/fleet/vehicles/${vehicleId}/documents`,
    ),

  fleetUpsertVehicleDocument: (vehicleId: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/fleet/vehicles/${vehicleId}/documents`, { method: 'POST', body }),

  fleetDeleteVehicleDocument: (documentId: string) =>
    mfgRequest(`/api/v1/manufacturing/fleet/documents/${documentId}`, { method: 'DELETE' }),

  fleetUploadVehicleDocumentFile: async (vehicleId: string, documentId: string, file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    const token = getManufacturingToken();
    const res = await fetch(
      `${getApiUrl()}/api/v1/manufacturing/fleet/vehicles/${vehicleId}/documents/${documentId}/file`,
      {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: fd,
      },
    );
    const json = (await res.json()) as { success?: boolean; message?: string; data?: unknown };
    if (!res.ok || json.success === false) {
      throw new ApiError(res.status, json.message || 'Document upload failed');
    }
    return json.data ?? json;
  },

  fleetCreateMaintenance: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/fleet/maintenance', { method: 'POST', body }),

  branchOpsCatalogAdmin: () =>
    mfgRequest<{ items?: Array<Record<string, unknown>> }>('/api/v1/manufacturing/branch-ops/catalog'),

  branchOpsCreateCatalogItem: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/branch-ops/catalog', { method: 'POST', body }),

  branchOpsUpdateCatalogItem: (id: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/branch-ops/catalog/${id}`, { method: 'PATCH', body }),

  branchOpsComplianceOverview: () =>
    mfgRequest<Record<string, unknown>>('/api/v1/manufacturing/branch-ops/compliance-overview'),

  branchOpsDesk: (retailBranchId: string, kind?: string) => {
    const q = new URLSearchParams({ retailBranchId });
    if (kind) q.set('kind', kind);
    return mfgRequest<Record<string, unknown>>(`/api/v1/manufacturing/branch-ops/desk?${q}`);
  },

  branchOpsLogs: (params: Record<string, string | number | undefined>) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v != null && v !== '') q.set(k, String(v));
    }
    return mfgRequest<{ logs?: Array<Record<string, unknown>> }>(`/api/v1/manufacturing/branch-ops/logs?${q}`);
  },

  branchOpsReportLogs: (params: Record<string, string | number | undefined>) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v != null && v !== '') q.set(k, String(v));
    }
    return mfgRequest<{ logs?: Array<Record<string, unknown>> }>(
      `/api/v1/manufacturing/branch-ops/report-logs?${q}`,
    );
  },

  branchOpsComplianceReport: (params: {
    from: string;
    to?: string;
    retailBranchId?: string;
  }) => {
    const q = new URLSearchParams({ from: params.from });
    if (params.to) q.set('to', params.to);
    if (params.retailBranchId) q.set('retailBranchId', params.retailBranchId);
    return mfgRequest<Record<string, unknown>>(`/api/v1/manufacturing/branch-ops/compliance-report?${q}`);
  },

  exportBranchOpsComplianceCsv: async (params: {
    from: string;
    to?: string;
    retailBranchId?: string;
    section?: 'all' | 'odometer' | 'ops-logs' | 'ops-schedule' | 'summary';
  }) => {
    const q = new URLSearchParams({ from: params.from });
    if (params.to) q.set('to', params.to);
    if (params.retailBranchId) q.set('retailBranchId', params.retailBranchId);
    if (params.section) q.set('section', params.section);
    const token = getManufacturingToken();
    const res = await fetch(
      `${getApiUrl()}/api/v1/manufacturing/branch-ops/compliance-report/export?${q}`,
      { headers: token ? { Authorization: `Bearer ${token}` } : {} },
    );
    if (!res.ok) {
      const json = (await res.json().catch(() => ({}))) as { message?: string };
      throw new ApiError(res.status, json.message || 'Export failed');
    }
    const csv = await res.text();
    const disposition = res.headers.get('Content-Disposition') ?? '';
    const match = disposition.match(/filename="([^"]+)"/);
    return { csv, filename: match?.[1] ?? 'compliance-report.csv' };
  },

  branchOpsCreateLog: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/branch-ops/logs', { method: 'POST', body }),

  fleetListMaintenance: (vehicleId: string) =>
    mfgRequest<{ maintenance?: Array<Record<string, unknown>> }>(
      `/api/v1/manufacturing/fleet/maintenance?vehicleId=${encodeURIComponent(vehicleId)}`,
    ),

  fleetLinkStockTransfer: (transferId: string, fleetVehicleId: string) =>
    mfgRequest(`/api/v1/manufacturing/fleet/stock-transfers/${transferId}/link-vehicle`, {
      method: 'POST',
      body: { fleetVehicleId },
    }),

  fieldListCashHandovers: (status?: string) => {
    const q = status ? `?status=${encodeURIComponent(status)}` : '';
    return mfgRequest<{ handovers?: Array<Record<string, unknown>> }>(
      `/api/v1/manufacturing/field-desk/cash-handovers${q}`,
    );
  },

  fieldApproveCashHandoverAccountant: (id: string) =>
    mfgRequest(`/api/v1/manufacturing/field-desk/cash-handovers/${id}/approve-accountant`, {
      method: 'POST',
    }),

  fieldApproveCashHandoverOwner: (id: string) =>
    mfgRequest(`/api/v1/manufacturing/field-desk/cash-handovers/${id}/approve-owner`, {
      method: 'POST',
    }),

  fieldAssignFleetVehicle: (body: { employeeId: string; vehicleId: string }) =>
    mfgRequest('/api/v1/manufacturing/field-desk/fleet-assignments', { method: 'POST', body }),

  fieldPendingOwnerPayments: () =>
    mfgRequest<{ payments?: Array<Record<string, unknown>> }>(
      '/api/v1/manufacturing/field-desk/payments/pending-owner',
    ),

  fieldApproveOwnerPayment: (paymentId: string) =>
    mfgRequest(`/api/v1/manufacturing/field-desk/payments/${paymentId}/approve-owner`, {
      method: 'POST',
    }),

  fieldAdminOverview: () =>
    mfgRequest<{ summary?: Record<string, number>; recentVisits?: Array<Record<string, unknown>> }>(
      '/api/v1/manufacturing/field-desk/admin/overview',
    ),

  fieldListReps: (opts?: { allActive?: boolean }) => {
    const q = opts?.allActive ? '?allActive=true' : '';
    return mfgRequest<{ reps?: Array<Record<string, unknown>> }>(
      `/api/v1/manufacturing/field-desk/admin/reps${q}`,
    );
  },

  fieldPendingAccountsPayments: () =>
    mfgRequest<{ payments?: Array<Record<string, unknown>> }>(
      '/api/v1/manufacturing/field-desk/payments/pending-accounts',
    ),

  fieldApproveAccountsPayment: (paymentId: string) =>
    mfgRequest(`/api/v1/manufacturing/field-desk/payments/${paymentId}/approve-accounts`, {
      method: 'POST',
    }),

  fieldListRoutes: () =>
    mfgRequest<{ routes?: Array<Record<string, unknown>> }>('/api/v1/manufacturing/field-desk/routes'),

  fieldCreateRoute: (body: Record<string, unknown>) =>
    mfgRequest('/api/v1/manufacturing/field-desk/routes', { method: 'POST', body }),

  fieldAssignRoute: (routeId: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/field-desk/routes/${routeId}/assign`, { method: 'POST', body }),

  fieldUpdateRoute: (routeId: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/field-desk/routes/${routeId}`, { method: 'PATCH', body }),

  tradeDepotDeskMe: (legalEntityId?: string) =>
    mfgRequest<{
      employee: {
        id: string;
        fullName: string;
        employeeCode: string;
        legalEntityId: string | null;
        legalEntityName: string | null;
      };
      warehouse: { id: string; name: string; code: string };
      legalEntity: { id: string; legalName: string; isPrimary: boolean } | null;
      retailBranches: Array<{ id: string; code: string; name: string }>;
      summary: {
        skuWithStock: number;
        pendingBranchStockRequests: number;
        openTransfers: number;
        openInterCompanyOrders: number;
        awaitingFactoryRequests?: number;
        brandSkuCount?: number;
        incomingToReceive?: number;
      };
    }>(
      legalEntityId
        ? `/api/v1/manufacturing/trade-depot-desk/me?legalEntityId=${encodeURIComponent(legalEntityId)}`
        : '/api/v1/manufacturing/trade-depot-desk/me',
    ),

  tradeDepotDeskStock: () =>
    mfgRequest<{
      warehouse: { id: string; name: string; code: string };
      items: Array<{
        variantId: string;
        productName: string;
        variantName: string;
        sku: string;
        quantity: number;
      }>;
    }>('/api/v1/manufacturing/trade-depot-desk/stock'),

  tradeDepotDeskTransfers: (status?: string) => {
    const q = status ? `?status=${encodeURIComponent(status)}` : '';
    return mfgRequest<{ transfers: Array<Record<string, unknown>> }>(
      `/api/v1/manufacturing/trade-depot-desk/transfers${q}`,
    );
  },

  tradeDepotDeskInterCompanyOrders: () =>
    mfgRequest<{ orders?: Array<Record<string, unknown>> }>(
      '/api/v1/manufacturing/trade-depot-desk/inter-company/purchase-orders',
    ),

  tradeDepotDeskPurchasePayables: () =>
    mfgRequest<{
      onOrderValue?: number;
      receivedPayable?: number;
      openPurchaseOrders?: number;
      orders?: Array<Record<string, unknown>>;
    }>('/api/v1/manufacturing/trade-depot-desk/purchase-payables'),

  tradeDepotDeskDashboardSnapshot: () =>
    mfgRequest<Record<string, unknown>>('/api/v1/manufacturing/trade-depot-desk/dashboard-snapshot'),

  tradeDepotDeskStockDamages: () =>
    mfgRequest<Record<string, unknown>>('/api/v1/manufacturing/trade-depot-desk/stock-damages'),

  tradeDepotDeskOutletStock: (retailBranchId: string) =>
    mfgRequest<Record<string, unknown>>(
      `/api/v1/manufacturing/trade-depot-desk/outlets/${encodeURIComponent(retailBranchId)}/stock`,
    ),

  tradeDepotDeskBranchStockOverview: () =>
    mfgRequest<{
      depot?: { code: string; name: string; skuCount: number; totalQty: number };
      branches?: Array<{
        branchId: string;
        code: string;
        name: string;
        skuCount: number;
        totalQty: number;
        hasGodown: boolean;
      }>;
      totals?: { outlets: number; outletsWithStock: number };
    }>('/api/v1/manufacturing/trade-depot-desk/branch-stock-overview'),

  tradeDepotDeskCreateInterCompanyPo: (body: {
    lines: Array<{ variantId: string; productName: string; quantity: number; rate?: number }>;
    notes?: string;
  }) =>
    mfgRequest('/api/v1/manufacturing/trade-depot-desk/inter-company/purchase-orders', {
      method: 'POST',
      body,
    }),

  tradeDepotDeskFactoryStockHints: (variantIds: string[]) =>
    mfgRequest<{
      hints?: Record<string, number>;
      batches?: Record<
        string,
        Array<{
          productionBatchId: string;
          batchNo: string;
          lotNo: string;
          expiryDate: string | null;
          quantityRemaining: number;
        }>
      >;
    }>('/api/v1/manufacturing/trade-depot-desk/factory-stock-hints', {
      method: 'POST',
      body: { variantIds },
    }),

  repairInternalChildDelivery: (billId: string) =>
    mfgRequest<{ repaired?: boolean; dispatched?: boolean; transferCreated?: boolean }>(
      `/api/v1/manufacturing/sales/bills/${billId}/repair-child-delivery`,
      { method: 'POST', body: {} },
    ),

  tradeDepotDeskIcPoReceiveContext: (poId: string) =>
    mfgRequest<{
      purchaseOrder?: Record<string, unknown>;
      transfer?: {
        id: string;
        transferNo: string;
        status: string;
        fromWarehouse?: { name?: string; code?: string };
        lines?: Array<{ variantId: string; productName: string; dispatchedQty: number }>;
      } | null;
    }>(`/api/v1/manufacturing/trade-depot-desk/inter-company/purchase-orders/${poId}/receive-context`),

  tradeDepotDeskIcPoReceive: (
    poId: string,
    body: {
      lines: Array<{
        variantId: string;
        receivedQty: number;
        damageQty?: number;
        damageNote?: string;
      }>;
      notes?: string;
    },
  ) =>
    mfgRequest(`/api/v1/manufacturing/trade-depot-desk/inter-company/purchase-orders/${poId}/receive`, {
      method: 'POST',
      body,
    }),

  tradeDepotDeskOpsMonitor: () =>
    mfgRequest<{
      pendingOdometerLogs: Array<{
        id: string;
        logDate: string;
        odometerKm: unknown;
        readingType: string;
        status: string;
        photoUrl?: string | null;
        vehicle?: { registrationNo?: string; nickname?: string };
        retailBranch?: { code?: string; name?: string };
      }>;
      recentHygieneLogs: Array<{
        id: string;
        eventDate: string;
        vendorName?: string | null;
        description?: string | null;
        amountInr?: number | null;
        catalogItem?: { name?: string };
        retailBranch?: { code?: string; name?: string };
      }>;
    }>('/api/v1/manufacturing/trade-depot-desk/ops-monitor'),

  tradeDepotDeskReviewOdometer: (
    logId: string,
    body: { action: 'approve' | 'reject'; reviewNote?: string; correctedOdometerKm?: number },
  ) =>
    mfgRequest(`/api/v1/manufacturing/trade-depot-desk/odometer-logs/${logId}/review`, {
      method: 'POST',
      body,
    }),

  tradeDepotDeskExpenses: (params?: { from?: string; to?: string; status?: string }) => {
    const q = new URLSearchParams();
    if (params?.from) q.set('from', params.from);
    if (params?.to) q.set('to', params.to);
    if (params?.status) q.set('status', params.status);
    const suffix = q.toString() ? `?${q.toString()}` : '';
    return mfgRequest<{
      expenses?: Array<Record<string, unknown>>;
      pendingExpenses?: Array<Record<string, unknown>>;
      rejectedExpenses?: Array<Record<string, unknown>>;
      pendingCount?: number;
    }>(`/api/v1/manufacturing/trade-depot-desk/expenses${suffix}`);
  },

  tradeDepotDeskGatePasses: (params?: { status?: string; legalEntityId?: string }) => {
    const q = new URLSearchParams();
    if (params?.status) q.set('status', params.status);
    if (params?.legalEntityId) q.set('legalEntityId', params.legalEntityId);
    const suffix = q.toString() ? `?${q.toString()}` : '';
    return mfgRequest<{ passes?: unknown[] }>(
      `/api/v1/manufacturing/trade-depot-desk/gate-passes${suffix}`,
    );
  },
  tradeDepotDeskScanGate: (body: { qrToken: string; exitPhotoUrl?: string; notes?: string }) =>
    mfgRequest<Record<string, unknown>>('/api/v1/manufacturing/trade-depot-desk/gate/scan', {
      method: 'POST',
      body,
    }),
  tradeDepotDeskApproveGate: (
    passId: string,
    body: { exitPhotoUrl?: string; exitPhotoName?: string; notes?: string },
  ) =>
    mfgRequest<Record<string, unknown>>(
      `/api/v1/manufacturing/trade-depot-desk/gate-passes/${passId}/approve`,
      { method: 'POST', body },
    ),

  tradeDepotDeskBranchStockRequests: (status?: string) => {
    const q = status ? `?status=${encodeURIComponent(status)}` : '';
    return mfgRequest<{ requests?: Array<Record<string, unknown>> }>(
      `/api/v1/manufacturing/trade-depot-desk/branch-stock-requests${q}`,
    );
  },

  tradeDepotDeskApproveBranchRequest: (requestId: string, body: Record<string, unknown>) =>
    mfgRequest(`/api/v1/manufacturing/trade-depot-desk/branch-stock-requests/${requestId}/approve`, {
      method: 'POST',
      body,
    }),

  tradeDepotDeskDispatchBranchFromDepot: (requestId: string) =>
    mfgRequest<{ message?: string; transferNo?: string }>(
      `/api/v1/manufacturing/trade-depot-desk/branch-stock-requests/${requestId}/dispatch-from-depot`,
      { method: 'POST', body: {} },
    ),

  tradeDepotDeskRejectBranchRequest: (requestId: string, reason: string) =>
    mfgRequest(`/api/v1/manufacturing/trade-depot-desk/branch-stock-requests/${requestId}/reject`, {
      method: 'POST',
      body: { reason },
    }),

  tradeDepotDeskBranchStockReturns: (status?: string) => {
    const q = status ? `?status=${encodeURIComponent(status)}` : '';
    return mfgRequest<{ returns?: Array<Record<string, unknown>> }>(
      `/api/v1/manufacturing/trade-depot-desk/branch-stock-returns${q}`,
    );
  },

  tradeDepotDeskApproveBranchStockReturn: (returnId: string) =>
    mfgRequest(`/api/v1/manufacturing/trade-depot-desk/branch-stock-returns/${returnId}/approve`, {
      method: 'POST',
      body: {},
    }),

  tradeDepotDeskRejectBranchStockReturn: (returnId: string, reason: string) =>
    mfgRequest(`/api/v1/manufacturing/trade-depot-desk/branch-stock-returns/${returnId}/reject`, {
      method: 'POST',
      body: { reason },
    }),
};
