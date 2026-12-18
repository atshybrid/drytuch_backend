import { ApiError } from './client';
import { getApiUrl, getPortalLoginUrl, getStoreDomainHeader } from './config';

const TOKEN_KEY = 'gumasta_workspace_token';
const REFRESH_KEY = 'gumasta_workspace_refresh';
const SESSION_KEY = 'gumasta_workspace_session';

export type WorkspaceSession = {
  roles?: Array<{ code: string }>;
};

export function setWorkspaceSession(session: WorkspaceSession) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function getWorkspaceSession(): WorkspaceSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as WorkspaceSession;
  } catch {
    return null;
  }
}

export function clearWorkspaceSession() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(SESSION_KEY);
}

function readStoredToken(key: string) {
  if (typeof window === 'undefined') return null;
  const token = localStorage.getItem(key);
  if (!token || token === 'undefined' || token === 'null') return null;
  return token;
}

export function getWorkspaceToken() {
  return readStoredToken(TOKEN_KEY);
}

function getWorkspaceRefreshToken() {
  return readStoredToken(REFRESH_KEY);
}

export function setWorkspaceTokens(access: string, refresh: string) {
  localStorage.setItem(TOKEN_KEY, access);
  localStorage.setItem(REFRESH_KEY, refresh);
}

export function clearWorkspaceToken() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(REFRESH_KEY);
  clearWorkspaceSession();
}

function t() {
  return getWorkspaceToken();
}

let refreshPromise: Promise<boolean> | null = null;

async function refreshWorkspaceToken(): Promise<boolean> {
  const refreshToken = getWorkspaceRefreshToken();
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

  setWorkspaceTokens(access, refresh);
  return true;
}

function redirectWorkspaceLogin() {
  clearWorkspaceToken();
  if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/platform')) {
    window.location.href = getPortalLoginUrl('workspace');
  }
}

async function workspaceRequest<T>(
  path: string,
  opts: { method?: string; body?: unknown; token?: string | null; _retried?: boolean } = {},
): Promise<T> {
  const domain = getStoreDomainHeader();
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    ...(domain ? { 'x-workspace-domain': domain } : {}),
  };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;

  let res: Response;
  try {
    res = await fetch(`${getApiUrl()}${path}`, {
      method: opts.method ?? (opts.body ? 'POST' : 'GET'),
      headers,
      body: opts.body != null ? JSON.stringify(opts.body) : undefined,
      cache: 'no-store',
    });
  } catch {
    throw new ApiError(0, 'Cannot reach API. Start Nest API: pnpm --filter @gumasta/api dev');
  }

  const contentType = res.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    throw new ApiError(res.status, `Unexpected response (${res.status})`);
  }

  const json = (await res.json()) as {
    success?: boolean;
    message?: string;
    error?: string;
    data?: T;
  };

  if (res.status === 401 && opts.token && !opts._retried) {
    if (!refreshPromise) {
      refreshPromise = refreshWorkspaceToken().finally(() => {
        refreshPromise = null;
      });
    }
    const ok = await refreshPromise;
    if (ok) {
      return workspaceRequest<T>(path, { ...opts, token: t(), _retried: true });
    }
    redirectWorkspaceLogin();
    throw new ApiError(401, 'Session expired — please sign in again');
  }

  if (!res.ok || json?.success === false) {
    if (res.status === 401) redirectWorkspaceLogin();
    throw new ApiError(
      res.status,
      json?.message || json?.error || `Request failed (${res.status})`,
    );
  }

  return (json?.data ?? json) as T;
}

export const workspaceApi = {
  login: (mobile: string, mpin: string) =>
    workspaceRequest<{
      token: string;
      accessToken?: string;
      refreshToken: string;
      user: { id: string; firstName?: string; mobile?: string };
    }>('/api/v1/workspace/auth/login', { method: 'POST', body: { mobile, mpin } }),

  dashboard: () =>
    workspaceRequest<Record<string, unknown>>('/api/v1/workspace/dashboard', { token: t() }),

  settings: () =>
    workspaceRequest<{ settings: Record<string, unknown> }>('/api/v1/workspace/settings', {
      token: t(),
    }),

  updateSettings: (body: Record<string, unknown>) =>
    workspaceRequest('/api/v1/workspace/settings', { method: 'PUT', body, token: t() }),

  uploadBrandingImages: async (files: File[]) => {
    const fd = new FormData();
    files.forEach((f) => fd.append('files', f));
    const domain = getStoreDomainHeader();
    const headers: Record<string, string> = {};
    if (domain) headers['x-workspace-domain'] = domain;

    const res = await fetch(`${getApiUrl()}/api/v1/workspace/settings/uploads`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${t()}`, ...headers },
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

  uploadInvoiceSignImages: async (files: File[]) => {
    const fd = new FormData();
    files.forEach((f) => fd.append('files', f));
    const domain = getStoreDomainHeader();
    const headers: Record<string, string> = {};
    if (domain) headers['x-workspace-domain'] = domain;

    const res = await fetch(`${getApiUrl()}/api/v1/workspace/settings/invoice-signs/uploads`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${t()}`, ...headers },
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

  setMpin: (body: { mpin: string; currentMpin?: string }) =>
    workspaceRequest<{ message?: string }>('/api/v1/auth/mpin', {
      method: 'POST',
      body,
      token: t(),
    }),

  buildings: () =>
    workspaceRequest<{ buildings: Array<Record<string, unknown>> }>(
      '/api/v1/workspace/buildings',
      { token: t() },
    ),

  createBuilding: (body: Record<string, unknown>) =>
    workspaceRequest('/api/v1/workspace/buildings', { method: 'POST', body, token: t() }),

  updateBuilding: (id: string, body: Record<string, unknown>) =>
    workspaceRequest(`/api/v1/workspace/buildings/${id}`, {
      method: 'PUT',
      body,
      token: t(),
    }),

  deleteBuilding: (id: string) =>
    workspaceRequest(`/api/v1/workspace/buildings/${id}`, { method: 'DELETE', token: t() }),

  units: (buildingId?: string) =>
    workspaceRequest<{ units: Array<Record<string, unknown>> }>(
      `/api/v1/workspace/units${buildingId ? `?buildingId=${buildingId}` : ''}`,
      { token: t() },
    ),

  createUnit: (body: Record<string, unknown>) =>
    workspaceRequest('/api/v1/workspace/units', { method: 'POST', body, token: t() }),

  uploadUnitImages: async (files: File[]) => {
    const fd = new FormData();
    files.forEach((f) => fd.append('files', f));
    const domain = getStoreDomainHeader();
    const headers: Record<string, string> = {};
    if (domain) headers['x-workspace-domain'] = domain;

    const res = await fetch(`${getApiUrl()}/api/v1/workspace/units/uploads`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${t()}`, ...headers },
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

  updateUnit: (id: string, body: Record<string, unknown>) =>
    workspaceRequest(`/api/v1/workspace/units/${id}`, { method: 'PUT', body, token: t() }),

  deleteUnit: (id: string) =>
    workspaceRequest(`/api/v1/workspace/units/${id}`, { method: 'DELETE', token: t() }),

  lessees: (q?: string) =>
    workspaceRequest<{ lessees: Array<Record<string, unknown>> }>(
      `/api/v1/workspace/lessees${q ? `?q=${encodeURIComponent(q)}` : ''}`,
      { token: t() },
    ),

  tenantDirectory: (opts?: { q?: string; floor?: number; buildingId?: string }) => {
    const p = new URLSearchParams();
    if (opts?.q) p.set('q', opts.q);
    if (opts?.floor != null) p.set('floor', String(opts.floor));
    if (opts?.buildingId) p.set('buildingId', opts.buildingId);
    const qs = p.toString();
    return workspaceRequest<{
      rows: Array<Record<string, unknown>>;
      floors: number[];
      total: number;
    }>(`/api/v1/workspace/lessees/directory${qs ? `?${qs}` : ''}`, { token: t() });
  },

  lessee: (id: string) =>
    workspaceRequest<Record<string, unknown>>(`/api/v1/workspace/lessees/${id}`, {
      token: t(),
    }),

  createLessee: (body: Record<string, unknown>) =>
    workspaceRequest('/api/v1/workspace/lessees', { method: 'POST', body, token: t() }),

  updateLessee: (id: string, body: Record<string, unknown>) =>
    workspaceRequest(`/api/v1/workspace/lessees/${id}`, { method: 'PUT', body, token: t() }),

  deleteLessee: (id: string) =>
    workspaceRequest(`/api/v1/workspace/lessees/${id}`, { method: 'DELETE', token: t() }),

  leases: (status?: string, includeArchived?: boolean) => {
    const params = new URLSearchParams();
    if (status) params.set('status', status);
    if (includeArchived) params.set('includeArchived', 'true');
    const q = params.toString();
    return workspaceRequest<{ leases: Array<Record<string, unknown>> }>(
      `/api/v1/workspace/leases${q ? `?${q}` : ''}`,
      { token: t() },
    );
  },

  lease: (id: string) =>
    workspaceRequest<Record<string, unknown>>(`/api/v1/workspace/leases/${id}`, { token: t() }),

  previewLeaseTerms: (lesseeId: string, unitId: string, startDate?: string) => {
    const q = new URLSearchParams({ lesseeId, unitId });
    if (startDate) q.set('startDate', startDate);
    return workspaceRequest<{ termsHtml: string }>(
      `/api/v1/workspace/leases/terms-preview?${q}`,
      { token: t() },
    );
  },

  draftLease: (body: Record<string, unknown>) =>
    workspaceRequest('/api/v1/workspace/leases/draft', { method: 'POST', body, token: t() }),

  createLease: (body: Record<string, unknown>) =>
    workspaceRequest('/api/v1/workspace/leases', { method: 'POST', body, token: t() }),

  updateLease: (id: string, body: Record<string, unknown>) =>
    workspaceRequest(`/api/v1/workspace/leases/${id}`, { method: 'PUT', body, token: t() }),

  regenerateLeaseTerms: (id: string) =>
    workspaceRequest(`/api/v1/workspace/leases/${id}/regenerate-terms`, {
      method: 'POST',
      body: {},
      token: t(),
    }),

  activateLease: (id: string) =>
    workspaceRequest(`/api/v1/workspace/leases/${id}/activate`, {
      method: 'POST',
      body: {},
      token: t(),
    }),

  terminateLease: (id: string) =>
    workspaceRequest(`/api/v1/workspace/leases/${id}/terminate`, {
      method: 'POST',
      body: {},
      token: t(),
    }),

  suspendLease: (id: string) =>
    workspaceRequest(`/api/v1/workspace/leases/${id}/suspend`, {
      method: 'POST',
      body: {},
      token: t(),
    }),

  reactivateLease: (id: string) =>
    workspaceRequest(`/api/v1/workspace/leases/${id}/reactivate`, {
      method: 'POST',
      body: {},
      token: t(),
    }),

  archiveLease: (id: string) =>
    workspaceRequest(`/api/v1/workspace/leases/${id}/archive`, {
      method: 'POST',
      body: {},
      token: t(),
    }),

  uploadLeaseDocument: async (
    leaseId: string,
    file: File,
    opts?: { docType?: string; notes?: string },
  ) => {
    const fd = new FormData();
    fd.append('file', file);
    if (opts?.docType) fd.append('docType', opts.docType);
    if (opts?.notes) fd.append('notes', opts.notes);

    const res = await fetch(
      `${getApiUrl()}/api/v1/workspace/leases/${leaseId}/documents`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${t()}` },
        body: fd,
      },
    );
    const json = (await res.json()) as { success?: boolean; message?: string; data?: unknown };
    if (!res.ok || json.success === false) {
      throw new ApiError(res.status, json.message || 'Upload failed');
    }
    return json.data ?? json;
  },

  deleteLeaseDocument: (leaseId: string, docId: string) =>
    workspaceRequest(`/api/v1/workspace/leases/${leaseId}/documents/${docId}`, {
      method: 'DELETE',
      token: t(),
    }),

  invoices: (opts?: { billingMonth?: string; status?: string }) => {
    const q = new URLSearchParams();
    if (opts?.billingMonth) q.set('billingMonth', opts.billingMonth);
    if (opts?.status) q.set('status', opts.status);
    const qs = q.toString();
    return workspaceRequest<{ invoices: Array<Record<string, unknown>> }>(
      `/api/v1/workspace/billing/invoices${qs ? `?${qs}` : ''}`,
      { token: t() },
    );
  },

  invoice: (id: string) =>
    workspaceRequest<Record<string, unknown>>(`/api/v1/workspace/billing/invoices/${id}`, {
      token: t(),
    }),

  billingAlerts: () =>
    workspaceRequest<Record<string, unknown>>('/api/v1/workspace/billing/alerts', {
      token: t(),
    }),

  generateMonthlyInvoices: (body: Record<string, unknown>) =>
    workspaceRequest('/api/v1/workspace/billing/generate-rent', {
      method: 'POST',
      body,
      token: t(),
    }),

  generateRentInvoices: (body: Record<string, unknown>) =>
    workspaceRequest('/api/v1/workspace/billing/generate-rent', {
      method: 'POST',
      body,
      token: t(),
    }),

  generateMaintenanceInvoices: (body: Record<string, unknown>) =>
    workspaceRequest('/api/v1/workspace/billing/generate-maintenance', {
      method: 'POST',
      body,
      token: t(),
    }),

  generateRentCamInvoices: (body: Record<string, unknown>) =>
    workspaceRequest('/api/v1/workspace/billing/generate-rent-cam', {
      method: 'POST',
      body,
      token: t(),
    }),

  generatePowerInvoices: (body: Record<string, unknown>) =>
    workspaceRequest('/api/v1/workspace/billing/generate-power', {
      method: 'POST',
      body,
      token: t(),
    }),

  teamRoles: () =>
    workspaceRequest<{ roles: Array<Record<string, unknown>> }>('/api/v1/workspace/team/roles', {
      token: t(),
    }),

  teamUsers: () =>
    workspaceRequest<{ users: Array<Record<string, unknown>> }>('/api/v1/workspace/team/users', {
      token: t(),
    }),

  inviteTeamUser: (body: Record<string, unknown>) =>
    workspaceRequest('/api/v1/workspace/team/invite', {
      method: 'POST',
      body,
      token: t(),
    }),

  updateTeamUser: (id: string, body: Record<string, unknown>) =>
    workspaceRequest(`/api/v1/workspace/team/users/${id}`, {
      method: 'PUT',
      body,
      token: t(),
    }),

  removeTeamUser: (id: string) =>
    workspaceRequest(`/api/v1/workspace/team/users/${id}`, {
      method: 'DELETE',
      token: t(),
    }),

  landlords: () =>
    workspaceRequest<Record<string, unknown>>('/api/v1/workspace/landlords', { token: t() }),

  createLandlord: (body: Record<string, unknown>) =>
    workspaceRequest('/api/v1/workspace/landlords', {
      method: 'POST',
      body,
      token: t(),
    }),

  updateLandlord: (id: string, body: Record<string, unknown>) =>
    workspaceRequest(`/api/v1/workspace/landlords/${id}`, {
      method: 'PUT',
      body,
      token: t(),
    }),

  deleteLandlord: (id: string) =>
    workspaceRequest(`/api/v1/workspace/landlords/${id}`, {
      method: 'DELETE',
      token: t(),
    }),

  addPowerReading: (
    invoiceId: string,
    body: { openingReading: number; closingReading: number },
  ) =>
    workspaceRequest(`/api/v1/workspace/billing/invoices/${invoiceId}/power-reading`, {
      method: 'POST',
      body,
      token: t(),
    }),

  createManualInvoice: (body: {
    leaseId: string;
    billingMonth: string;
    description: string;
    taxableAmount: number;
    gstPercent?: number;
    dueDate?: string;
    issueImmediately?: boolean;
  }) =>
    workspaceRequest('/api/v1/workspace/billing/invoices/manual', {
      method: 'POST',
      body,
      token: t(),
    }),

  recordPayment: (invoiceId: string, body: Record<string, unknown>) =>
    workspaceRequest(`/api/v1/workspace/billing/invoices/${invoiceId}/payments`, {
      method: 'POST',
      body,
      token: t(),
    }),

  updateInvoice: (
    invoiceId: string,
    body: { dueDate?: string; notes?: string; lesseeMobile?: string; lesseeAddress?: string },
  ) =>
    workspaceRequest(`/api/v1/workspace/billing/invoices/${invoiceId}`, {
      method: 'PUT',
      body,
      token: t(),
    }),

  regenerateInvoice: (
    invoiceId: string,
    body?: { powerUnits?: number; openingReading?: number; closingReading?: number },
  ) =>
    workspaceRequest(`/api/v1/workspace/billing/invoices/${invoiceId}/regenerate`, {
      method: 'POST',
      body: body ?? {},
      token: t(),
    }),

  cancelInvoice: (invoiceId: string, body?: { reason?: string }) =>
    workspaceRequest(`/api/v1/workspace/billing/invoices/${invoiceId}/cancel`, {
      method: 'POST',
      body: body ?? {},
      token: t(),
    }),

  async fetchInvoicePrintHtml(id: string, format: 'B2B' | 'B2C' = 'B2B') {
    const res = await workspaceRequest<{ html: string }>(
      `/api/v1/workspace/billing/invoices/${id}/print?format=${format}`,
      { token: t() },
    );
    return res.html;
  },

  publicConfig: (slug: string) =>
    workspaceRequest<Record<string, unknown>>(
      `/api/v1/workspace/public/config?slug=${encodeURIComponent(slug)}`,
    ),

  gstr1Summary: (from: string, to: string, gstin?: string) =>
    workspaceRequest<Record<string, unknown>>(
      `/api/v1/workspace/accounting/gstr1?from=${from}&to=${to}${
        gstin ? `&gstin=${encodeURIComponent(gstin)}` : ''
      }`,
      { token: t() },
    ),

  async downloadGstr1Csv(from: string, to: string, gstin?: string) {
    const token = t();
    const q = new URLSearchParams({ from, to });
    if (gstin) q.set('gstin', gstin);
    const res = await fetch(
      `${getApiUrl()}/api/v1/workspace/accounting/gstr1.csv?${q}`,
      { headers: token ? { Authorization: `Bearer ${token}` } : {} },
    );
    if (!res.ok) throw new ApiError(res.status, 'CSV download failed');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `workspace-gstr1-${from}-${to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  },

  financialReport: (from: string, to: string) =>
    workspaceRequest<Record<string, unknown>>(
      `/api/v1/workspace/accounting/financial-report?from=${from}&to=${to}`,
      { token: t() },
    ),

  async downloadFinancialCsv(from: string, to: string) {
    const token = t();
    const res = await fetch(
      `${getApiUrl()}/api/v1/workspace/accounting/financial-report.csv?from=${from}&to=${to}`,
      { headers: token ? { Authorization: `Bearer ${token}` } : {} },
    );
    if (!res.ok) throw new ApiError(res.status, 'CSV download failed');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `workspace-financial-${from}-${to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  },

  async openFinancialPrint(from: string, to: string) {
    const token = t();
    const res = await fetch(
      `${getApiUrl()}/api/v1/workspace/accounting/financial-report.print?from=${from}&to=${to}`,
      { headers: token ? { Authorization: `Bearer ${token}` } : {} },
    );
    if (!res.ok) throw new ApiError(res.status, 'Print failed');
    const html = await res.text();
    const w = window.open('', '_blank');
    if (!w) throw new ApiError(400, 'Allow popups to print');
    w.document.write(html);
    w.document.close();
  },

  listExpenses: (from?: string, to?: string) => {
    const q = new URLSearchParams();
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    const suffix = q.toString() ? `?${q}` : '';
    return workspaceRequest<{ expenses: Array<Record<string, unknown>> }>(
      `/api/v1/workspace/accounting/expenses${suffix}`,
      { token: t() },
    );
  },

  createExpense: (body: Record<string, unknown>) =>
    workspaceRequest('/api/v1/workspace/accounting/expenses', {
      method: 'POST',
      body,
      token: t(),
    }),

  deleteExpense: (id: string) =>
    workspaceRequest(`/api/v1/workspace/accounting/expenses/${id}`, {
      method: 'DELETE',
      token: t(),
    }),

  accountants: () =>
    workspaceRequest<{ users: Array<Record<string, unknown>> }>(
      '/api/v1/workspace/team/accountants',
      { token: t() },
    ),

  inviteAccountant: (body: Record<string, unknown>) =>
    workspaceRequest('/api/v1/workspace/team/accountants', {
      method: 'POST',
      body,
      token: t(),
    }),

  sendInvoiceWhatsApp: (invoiceId: string, body?: Record<string, unknown>) =>
    workspaceRequest(`/api/v1/workspace/billing/invoices/${invoiceId}/send-whatsapp`, {
      method: 'POST',
      body: body ?? {},
      token: t(),
    }),

  sendInvoiceEmail: (invoiceId: string, body?: Record<string, unknown>) =>
    workspaceRequest(`/api/v1/workspace/billing/invoices/${invoiceId}/send-email`, {
      method: 'POST',
      body: body ?? {},
      token: t(),
    }),

  sendTestEmail: (to?: string) =>
    workspaceRequest('/api/v1/workspace/billing/test-email', {
      method: 'POST',
      body: to ? { to } : {},
      token: t(),
    }),

  sendDueReminders: (overdueOnly?: boolean) =>
    workspaceRequest(
      `/api/v1/workspace/billing/send-reminders${overdueOnly ? '?overdueOnly=true' : ''}`,
      { method: 'POST', token: t() },
    ),

  whatsappTemplates: () =>
    workspaceRequest('/api/v1/workspace/whatsapp/templates', { token: t() }),

  ensureWhatsAppTemplates: () =>
    workspaceRequest('/api/v1/workspace/whatsapp/ensure-templates', {
      method: 'POST',
      token: t(),
    }),
};
