import { ApiError } from './client';
import { getApiUrl, getPortalLoginUrl } from './config';
import { toast } from 'sonner';

const TOKEN_KEY = 'gumasta_cafe_token';
const REFRESH_KEY = 'gumasta_cafe_refresh';
const PERMS_KEY = 'gumasta_cafe_perms';
const ROLES_KEY = 'gumasta_cafe_roles';

export function getCafeToken() {
  if (typeof window === 'undefined') return null;
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token || token === 'undefined' || token === 'null') return null;
  return token;
}

function getCafeRefreshToken() {
  if (typeof window === 'undefined') return null;
  const token = localStorage.getItem(REFRESH_KEY);
  if (!token || token === 'undefined' || token === 'null') return null;
  return token;
}

export function setCafeTokens(access: string, refresh: string) {
  localStorage.setItem(TOKEN_KEY, access);
  localStorage.setItem(REFRESH_KEY, refresh);
}

export function setCafeSession(
  access: string,
  refresh: string,
  user?: { permissions?: string[]; roles?: Array<{ code: string }> },
) {
  setCafeTokens(access, refresh);
  if (user?.permissions) {
    localStorage.setItem(PERMS_KEY, JSON.stringify(user.permissions));
  }
  if (user?.roles) {
    localStorage.setItem(ROLES_KEY, JSON.stringify(user.roles.map((r) => r.code)));
  }
}

export function getCafePermissions(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(PERMS_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export function getCafeRoleCodes(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(ROLES_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export function hasCafePermission(code: string): boolean {
  const roles = getCafeRoleCodes();
  if (roles.includes('TENANT_ADMIN') || roles.includes('CAFE_MANAGER')) {
    return true;
  }

  const perms = getCafePermissions();
  if (perms.includes(code)) return true;
  if (perms.includes('cafe.manage')) return true;

  if (roles.includes('CAFE_COUNTER')) {
    if (['cafe.read', 'cafe.billing', 'cafe.passes'].includes(code)) return true;
  }
  if (roles.includes('CAFE_KITCHEN') && code === 'cafe.read') {
    return true;
  }

  return false;
}

export function clearCafeToken() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(REFRESH_KEY);
  localStorage.removeItem(PERMS_KEY);
  localStorage.removeItem(ROLES_KEY);
}

function t() {
  return getCafeToken();
}

let refreshPromise: Promise<boolean> | null = null;

async function refreshCafeToken(): Promise<boolean> {
  const refreshToken = getCafeRefreshToken();
  if (!refreshToken) return false;

  const res = await fetch(`${getApiUrl()}/api/v1/auth/refresh`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken }),
    cache: 'no-store',
  });

  if (!res.ok) return false;

  const json = (await res.json()) as {
    data?: { accessToken?: string; refreshToken?: string };
  };
  const access = json.data?.accessToken;
  const refresh = json.data?.refreshToken;
  if (!access || !refresh) return false;

  setCafeTokens(access, refresh);
  return true;
}

function redirectCafeLogin() {
  clearCafeToken();
  if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/platform')) {
    window.location.href = getPortalLoginUrl('cafe');
  }
}

async function cafeRequest<T>(
  path: string,
  opts: { method?: string; body?: unknown; token?: string | null; _retried?: boolean } = {},
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;

  const res = await fetch(`${getApiUrl()}${path}`, {
    method: opts.method ?? (opts.body ? 'POST' : 'GET'),
    headers,
    body: opts.body != null ? JSON.stringify(opts.body) : undefined,
    cache: 'no-store',
  });

  const json = (await res.json()) as {
    success?: boolean;
    message?: string;
    data?: T;
  };

  if (res.status === 401 && opts.token && !opts._retried) {
    if (!refreshPromise) {
      refreshPromise = refreshCafeToken().finally(() => {
        refreshPromise = null;
      });
    }
    const ok = await refreshPromise;
    if (ok) {
      return cafeRequest<T>(path, { ...opts, token: t(), _retried: true });
    }
    redirectCafeLogin();
    throw new ApiError(401, 'Session expired — please sign in again');
  }

  if (!res.ok || json?.success === false) {
    if (res.status === 401) redirectCafeLogin();
    throw new ApiError(res.status, json?.message || `Request failed (${res.status})`);
  }

  return (json?.data ?? json) as T;
}

export function printHtml(html: string) {
  if (typeof window === 'undefined') return;

  const clean = html.replace(/<script[\s\S]*?<\/script>/gi, '');

  const iframe = document.createElement('iframe');
  iframe.setAttribute(
    'style',
    'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden',
  );
  document.body.appendChild(iframe);

  const win = iframe.contentWindow;
  const doc = win?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    return;
  }

  doc.open();
  doc.write(clean);
  doc.close();

  const trigger = () => {
    try {
      win?.focus();
      win?.print();
    } catch {
      // ignore — user can re-print from browser
    }
    setTimeout(() => {
      if (iframe.parentNode) document.body.removeChild(iframe);
    }, 1500);
  };

  if (doc.readyState === 'complete') {
    setTimeout(trigger, 250);
  } else {
    iframe.onload = () => setTimeout(trigger, 250);
  }
}

export function printAllHtml(htmls: string[]) {
  htmls.forEach((html, i) => {
    setTimeout(() => printHtml(html), i * 600);
  });
}

export type CafePrintResult = {
  networkPrinted?: boolean;
  printJobs?: Array<{ target: string; ok: boolean; error?: string }>;
  orderPrintHtml?: string | null;
  kotPrintHtmls?: string[];
  billPrintHtml?: string | null;
};

/** WiFi printer first; browser print fallback if network fails or not configured. */
export function applyCafePrintResult(
  res: CafePrintResult,
  opts?: { successMessage?: string; kotOnly?: boolean; billOnly?: boolean },
) {
  if (res.networkPrinted) {
    toast.success(opts?.successMessage ?? 'Sent to WiFi printer');
    return;
  }

  const failed = (res.printJobs ?? []).filter((j) => !j.ok);
  if (failed.length) {
    toast.error(`Printer offline: ${failed[0]?.error ?? 'check IP & WiFi'}`);
  }

  if (opts?.billOnly) {
    if (res.billPrintHtml) printHtml(res.billPrintHtml);
    return;
  }

  if (opts?.kotOnly) {
    if (res.kotPrintHtmls?.length) printAllHtml(res.kotPrintHtmls);
    return;
  }

  if (res.orderPrintHtml) {
    printHtml(res.orderPrintHtml);
  } else if (res.kotPrintHtmls?.length) {
    printAllHtml(res.kotPrintHtmls);
  } else if (res.billPrintHtml) {
    printHtml(res.billPrintHtml);
  }
}

/** Socket.io TV feed — local dev hits Nest on :3000 directly. */
export function getCafeWsUrl() {
  if (typeof window === 'undefined') return 'http://localhost:3000';
  const host = window.location.hostname;
  if (host === 'localhost' || host === '127.0.0.1') {
    return process.env.NEXT_PUBLIC_WS_URL ?? 'http://localhost:3000';
  }
  return getApiUrl();
}

export const cafeApi = {
  login: (mobile: string, mpin: string) =>
    cafeRequest<{
      user: {
        id: string;
        firstName?: string;
        mobile?: string;
        permissions?: string[];
        roles?: Array<{ code: string; name: string }>;
      };
      tokens: { accessToken: string; refreshToken: string };
    }>('/api/v1/cafe/auth/login', { method: 'POST', body: { mobile, mpin } }),

  dashboard: () =>
    cafeRequest<Record<string, unknown>>('/api/v1/cafe/dashboard', { token: t() }),

  settings: () =>
    cafeRequest<{ settings: Record<string, unknown> }>('/api/v1/cafe/settings', { token: t() }),

  updateSettings: (body: Record<string, unknown>) =>
    cafeRequest('/api/v1/cafe/settings', { method: 'PUT', body, token: t() }),

  menu: () => cafeRequest<{ categories: Array<Record<string, unknown>> }>('/api/v1/cafe/menu', { token: t() }),

  createCategory: (body: Record<string, unknown>) =>
    cafeRequest('/api/v1/cafe/menu/categories', { method: 'POST', body, token: t() }),

  createMenuItem: (body: Record<string, unknown>) =>
    cafeRequest('/api/v1/cafe/menu/items', { method: 'POST', body, token: t() }),

  updateMenuItem: (id: string, body: Record<string, unknown>) =>
    cafeRequest(`/api/v1/cafe/menu/items/${id}`, { method: 'PUT', body, token: t() }),

  deleteMenuItem: (id: string) =>
    cafeRequest(`/api/v1/cafe/menu/items/${id}`, { method: 'DELETE', token: t() }),

  generateMenuItemImage: (id: string) =>
    cafeRequest<{ ok: boolean; imageUrl?: string; message?: string }>(
      `/api/v1/cafe/menu/items/${id}/generate-image`,
      { method: 'POST', token: t() },
    ),

  menuAiStatus: () =>
    cafeRequest<{ enabled: boolean }>('/api/v1/cafe/menu/ai-status', { token: t() }),

  async uploadMenuItemImage(id: string, file: File) {
    const fd = new FormData();
    fd.append('file', file);
    const res = await fetch(`${getApiUrl()}/api/v1/cafe/menu/items/${id}/image`, {
      method: 'POST',
      headers: { Accept: 'application/json', Authorization: `Bearer ${t()}` },
      body: fd,
      cache: 'no-store',
    });
    const json = (await res.json()) as { success?: boolean; message?: string; data?: { imageUrl?: string } };
    if (!res.ok || json?.success === false) {
      throw new ApiError(res.status, json?.message || 'Upload failed');
    }
    return (json?.data ?? json) as { imageUrl?: string; item?: Record<string, unknown> };
  },

  createTable: (body: Record<string, unknown>) =>
    cafeRequest('/api/v1/cafe/tables', { method: 'POST', body, token: t() }),

  tables: () =>
    cafeRequest<{ tables: Array<{ id: string; tableNo: string; seats: number; zone?: string }> }>(
      '/api/v1/cafe/tables',
      { token: t() },
    ),

  createOrder: (body: Record<string, unknown>) =>
    cafeRequest<{
      order?: { id?: string; tokenNo?: string; total?: number };
      tokenNo?: string;
      kotPrintHtmls?: string[];
      orderPrintHtml?: string;
      networkPrinted?: boolean;
      printJobs?: Array<{ target: string; ok: boolean; error?: string }>;
    }>('/api/v1/cafe/orders', { method: 'POST', body, token: t() }),

  settleOrder: (id: string, body: Record<string, unknown>) =>
    cafeRequest<{
      billPrintHtml?: string;
      tokenNo?: string;
      networkPrinted?: boolean;
      printJobs?: Array<{ target: string; ok: boolean; error?: string }>;
    }>(`/api/v1/cafe/orders/${id}/settle`, { method: 'POST', body, token: t() }),

  orders: () => cafeRequest<{ orders: Array<Record<string, unknown>> }>('/api/v1/cafe/orders', { token: t() }),

  kots: (status?: string) =>
    cafeRequest<{ kots: Array<Record<string, unknown>> }>(
      `/api/v1/cafe/kots${status ? `?status=${status}` : ''}`,
      { token: t() },
    ),

  kotStatus: (id: string, status: string) =>
    cafeRequest(`/api/v1/cafe/kots/${id}/status`, {
      method: 'PUT',
      body: { status },
      token: t(),
    }),

  async kotPrintHtml(id: string) {
    const res = await cafeRequest<{ html: string }>(`/api/v1/cafe/kots/${id}/print`, { token: t() });
    return res.html;
  },

  activeTokens: () =>
    cafeRequest<{ tokens: Array<Record<string, unknown>> }>('/api/v1/cafe/tokens/active', {
      token: t(),
    }),

  passPlans: () =>
    cafeRequest<{ plans: Array<Record<string, unknown>> }>('/api/v1/cafe/passes/plans', { token: t() }),

  passGroups: () =>
    cafeRequest<{
      groups: Array<{ code: string; label: string; items: Array<{ id: string; name: string }>; itemCount: number }>;
      ungroupedPassItems: Array<{ id: string; name: string }>;
    }>('/api/v1/cafe/passes/groups', { token: t() }),

  createPassPlan: (body: Record<string, unknown>) =>
    cafeRequest('/api/v1/cafe/passes/plans', { method: 'POST', body, token: t() }),

  customerPasses: (includeExpired?: boolean) =>
    cafeRequest<{ passes: Array<Record<string, unknown>> }>(
      `/api/v1/cafe/passes${includeExpired ? '?includeExpired=true' : ''}`,
      { token: t() },
    ),

  updatePass: (id: string, body: Record<string, unknown>) =>
    cafeRequest(`/api/v1/cafe/passes/${id}`, { method: 'PUT', body, token: t() }),

  lookupPass: (mobile: string) =>
    cafeRequest<{
      found: boolean;
      customer?: { id: string; name: string; mobile: string };
      pass?: { id: string; plan?: { name: string } };
      redeemedToday?: boolean;
      rulesSummary?: string[];
      entitlements?: Array<{ label: string; qtyPerDay: number }>;
      planName?: string;
      recentRedemptions?: Array<{
        id: string;
        date: string;
        tokenNo?: string | null;
        createdAt: string;
        itemsLabel: string;
      }>;
    }>(`/api/v1/cafe/passes/lookup?mobile=${encodeURIComponent(mobile)}`, { token: t() }),

  assignPass: (body: Record<string, unknown>) =>
    cafeRequest('/api/v1/cafe/passes/assign', { method: 'POST', body, token: t() }),

  generatePassOtp: (passId: string) =>
    cafeRequest<{ otp: string; mobile?: string; customerName?: string }>(
      `/api/v1/cafe/passes/${passId}/otp`,
      { method: 'POST', token: t() },
    ),

  lookupCreditCustomer: (mobile: string) =>
    cafeRequest<{
      found: boolean;
      customer?: {
        id: string;
        name: string;
        mobile: string;
        creditLimit: number;
        creditUsed: number;
        companyName?: string;
      };
      recentTransactions?: Array<{
        id: string;
        billNo?: string | null;
        tokenNo?: string | null;
        amount: number;
        date: string;
      }>;
    }>(`/api/v1/cafe/customers/lookup?mobile=${encodeURIComponent(mobile)}`, { token: t() }),

  printOrderKots: (orderId: string) =>
    cafeRequest<{ htmls: string[]; count: number; networkPrinted?: boolean }>(
      `/api/v1/cafe/orders/${orderId}/print/kots`,
      { token: t() },
    ),

  testPrinter: (target: 'kot' | 'bill', printerUrl?: string) =>
    cafeRequest<{ ok: boolean; message?: string }>('/api/v1/cafe/printers/test', {
      method: 'POST',
      body: { target, printerUrl },
      token: t(),
    }),

  customers: () =>
    cafeRequest<{ customers: Array<Record<string, unknown>> }>('/api/v1/cafe/customers', { token: t() }),

  createCustomer: (body: Record<string, unknown>) =>
    cafeRequest('/api/v1/cafe/customers', { method: 'POST', body, token: t() }),

  deliveryLocations: () =>
    cafeRequest<{ locations: Array<Record<string, unknown>> }>(
      '/api/v1/cafe/delivery/locations',
      { token: t() },
    ),

  createDeliveryLocation: (body: Record<string, unknown>) =>
    cafeRequest('/api/v1/cafe/delivery/locations', { method: 'POST', body, token: t() }),

  deliveryQueue: () =>
    cafeRequest<{ orders: Array<Record<string, unknown>> }>(
      '/api/v1/cafe/delivery/queue',
      { token: t() },
    ),

  updateDeliveryStatus: (id: string, status: string) =>
    cafeRequest(`/api/v1/cafe/delivery/orders/${id}/status`, {
      method: 'PUT',
      body: { status },
      token: t(),
    }),

  publicConfig: (slug: string) =>
    cafeRequest<Record<string, unknown>>(`/api/v1/cafe/public/config?slug=${encodeURIComponent(slug)}`),

  publicTokens: (slug: string) =>
    cafeRequest<{ tokens: Array<{ tokenNo?: string; status?: string }> }>(
      `/api/v1/cafe/public/tokens?slug=${encodeURIComponent(slug)}`,
    ),

  listTeamRoles: () =>
    cafeRequest<{ roles: Array<{ id: string; code: string; name: string; permissions: string[] }> }>(
      '/api/v1/cafe/team/roles',
      { token: t() },
    ),

  listTeamUsers: () =>
    cafeRequest<{
      users: Array<{
        id: string;
        email: string;
        mobile: string;
        firstName: string;
        lastName: string;
        roles: Array<{ code: string; name: string }>;
        lastLoginAt?: string;
      }>;
    }>('/api/v1/cafe/team/users', { token: t() }),

  inviteStaff: (body: Record<string, unknown>) =>
    cafeRequest('/api/v1/cafe/team/invite', { method: 'POST', body, token: t() }),

  updateTeamUser: (id: string, body: Record<string, unknown>) =>
    cafeRequest(`/api/v1/cafe/team/users/${id}`, { method: 'PUT', body, token: t() }),

  removeTeamUser: (id: string) =>
    cafeRequest(`/api/v1/cafe/team/users/${id}`, { method: 'DELETE', token: t() }),

  tokenQueue: () =>
    cafeRequest<{
      orderWorkflow?: 'STANDARD' | 'SIMPLE';
      tokens?: Array<Record<string, unknown>>;
    }>('/api/v1/cafe/tokens/queue', { token: t() }),

  markOrderReady: (orderId: string) =>
    cafeRequest(`/api/v1/cafe/orders/${orderId}/ready`, { method: 'POST', token: t() }),

  serveOrder: (orderId: string) =>
    cafeRequest(`/api/v1/cafe/orders/${orderId}/serve`, { method: 'POST', token: t() }),

  listAccountants: () =>
    cafeRequest<{ accountants: Array<Record<string, unknown>> }>(
      '/api/v1/cafe/team/accountants',
      { token: t() },
    ),

  inviteAccountant: (body: Record<string, unknown>) =>
    cafeRequest('/api/v1/cafe/team/accountants', { method: 'POST', body, token: t() }),

  listMaterials: () =>
    cafeRequest<{
      materials: Array<{
        id: string;
        name: string;
        unit: string;
        currentStock: number;
        reorderLevel: number;
      }>;
      lowStock: number;
    }>('/api/v1/cafe/inventory/materials', { token: t() }),

  createMaterial: (body: Record<string, unknown>) =>
    cafeRequest('/api/v1/cafe/inventory/materials', { method: 'POST', body, token: t() }),

  recordStockMovement: (body: Record<string, unknown>) =>
    cafeRequest('/api/v1/cafe/inventory/movements', { method: 'POST', body, token: t() }),

  listStockMovements: (materialId?: string) =>
    cafeRequest<{ movements: Array<Record<string, unknown>> }>(
      `/api/v1/cafe/inventory/movements${materialId ? `?materialId=${materialId}` : ''}`,
      { token: t() },
    ),

  listCafeStaff: () =>
    cafeRequest<{ staff: Array<Record<string, unknown>> }>('/api/v1/cafe/staff', { token: t() }),

  createCafeStaff: (body: Record<string, unknown>) =>
    cafeRequest('/api/v1/cafe/staff', { method: 'POST', body, token: t() }),

  staffAttendanceToday: () =>
    cafeRequest<{ date: string; staff: Array<Record<string, unknown>> }>(
      '/api/v1/cafe/staff/attendance/today',
      { token: t() },
    ),

  markStaffAttendance: (body: Record<string, unknown>) =>
    cafeRequest('/api/v1/cafe/staff/attendance', { method: 'POST', body, token: t() }),

  gstSummary: (from?: string, to?: string) => {
    const q = new URLSearchParams();
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    const qs = q.toString();
    return cafeRequest<Record<string, unknown>>(
      `/api/v1/cafe/accounting/gst/summary${qs ? `?${qs}` : ''}`,
      { token: t() },
    );
  },

  insights: (days = 30) =>
    cafeRequest<Record<string, unknown>>(
      `/api/v1/cafe/reports/insights?days=${days}`,
      { token: t() },
    ),

  analytics: (from?: string, to?: string) => {
    const q = new URLSearchParams();
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    const qs = q.toString();
    return cafeRequest<Record<string, unknown>>(
      `/api/v1/cafe/reports/analytics${qs ? `?${qs}` : ''}`,
      { token: t() },
    );
  },

  profitLoss: (from?: string, to?: string) => {
    const q = new URLSearchParams();
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    const qs = q.toString();
    return cafeRequest<Record<string, unknown>>(
      `/api/v1/cafe/reports/profit-loss${qs ? `?${qs}` : ''}`,
      { token: t() },
    );
  },

  payrollPreview: (from: string, to: string) =>
    cafeRequest<Record<string, unknown>>(
      `/api/v1/cafe/hrm/payroll/preview?from=${from}&to=${to}`,
      { token: t() },
    ),

  createPayrollRun: (body: Record<string, unknown>) =>
    cafeRequest('/api/v1/cafe/hrm/payroll/runs', { method: 'POST', body, token: t() }),

  payrollRuns: () =>
    cafeRequest<{ runs: Array<Record<string, unknown>> }>('/api/v1/cafe/hrm/payroll/runs', {
      token: t(),
    }),

  approvePayrollRun: (id: string) =>
    cafeRequest(`/api/v1/cafe/hrm/payroll/runs/${id}/approve`, { method: 'POST', token: t() }),

  markPayrollPaid: (id: string) =>
    cafeRequest(`/api/v1/cafe/hrm/payroll/runs/${id}/paid`, { method: 'POST', token: t() }),

  updateCafeStaff: (id: string, body: Record<string, unknown>) =>
    cafeRequest(`/api/v1/cafe/staff/${id}`, { method: 'PUT', body, token: t() }),

  listBills: (from?: string, to?: string) => {
    const q = new URLSearchParams();
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    const qs = q.toString();
    return cafeRequest<{ bills: Array<Record<string, unknown>> }>(
      `/api/v1/cafe/reports/bills${qs ? `?${qs}` : ''}`,
      { token: t() },
    );
  },

  listTvSlides: () =>
    cafeRequest<{ slides: Array<Record<string, unknown>> }>('/api/v1/cafe/tv/slides', {
      token: t(),
    }),

  createTvSlide: (body: Record<string, unknown>) =>
    cafeRequest('/api/v1/cafe/tv/slides', { method: 'POST', body, token: t() }),

  deleteTvSlide: (id: string) =>
    cafeRequest(`/api/v1/cafe/tv/slides/${id}`, { method: 'DELETE', token: t() }),
};
