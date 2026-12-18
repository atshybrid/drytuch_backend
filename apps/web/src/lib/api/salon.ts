import { api, ApiError } from './client';
import { getApiUrl } from './config';

const TOKEN_KEY = 'gumasta_salon_token';
const REFRESH_KEY = 'gumasta_salon_refresh';

export function getSalonToken() {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function setSalonTokens(access: string, refresh: string) {
  localStorage.setItem(TOKEN_KEY, access);
  localStorage.setItem(REFRESH_KEY, refresh);
}

export function clearSalonToken() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(REFRESH_KEY);
}

function t() {
  return getSalonToken();
}

async function salonRequest<T>(
  path: string,
  opts: { method?: string; body?: unknown; token?: string | null } = {},
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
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
  } catch (err) {
    const hint =
      typeof window !== 'undefined' && window.location.port === '3100'
        ? 'Start Nest API: pnpm --filter @gumasta/api dev (port 3000). Then restart web.'
        : `Start backend: pnpm --filter @gumasta/api dev`;
    throw new ApiError(0, `Cannot reach API. ${hint}`);
  }

  const contentType = res.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    const snippet = (await res.text().catch(() => '')).slice(0, 80);
    throw new ApiError(
      res.status,
      res.status === 404
        ? `API not found. Run Nest API on port 3000 (not Next.js). ${snippet}`
        : `Unexpected response (${res.status}). Is Gumasta API running? ${snippet}`,
    );
  }

  let json: { success?: boolean; message?: string; error?: string; data?: T } | null = null;
  try {
    json = await res.json();
  } catch {
    throw new ApiError(res.status, 'Invalid JSON from API');
  }

  if (!res.ok || json?.success === false) {
    throw new ApiError(
      res.status,
      json?.message || json?.error || `Request failed (${res.status})`,
    );
  }

  const payload = (json?.data ?? json) as T;
  if (payload == null) {
    throw new ApiError(res.status, 'Empty API response');
  }
  return payload;
}

export const salonApi = {
  login: (mobile: string, mpin: string) =>
    salonRequest<{
      token: string;
      accessToken?: string;
      refreshToken: string;
      user: { id: string; firstName?: string; mobile?: string };
    }>('/api/v1/salon/auth/login', { method: 'POST', body: { mobile, mpin } }),

  dashboard: () => salonRequest<Record<string, unknown>>('/api/v1/salon/dashboard', { token: t() }),
  insights: () => salonRequest<Record<string, unknown>>('/api/v1/salon/insights', { token: t() }),

  settings: () =>
    salonRequest<{ settings: Record<string, unknown> }>('/api/v1/salon/settings', {
      token: t(),
    }),
  updateSettings: (body: Record<string, unknown>) =>
    salonRequest('/api/v1/salon/settings', { method: 'PUT', body, token: t() }),

  whatsappTemplates: () =>
    salonRequest<{
      configured: boolean;
      source: string | null;
      hasGlobal: boolean;
      templates: Array<{
        key: string;
        name: string;
        status: string;
        language: string;
        rejectedReason?: string;
      }>;
      required: Array<{ key: string; name: string; body: string; category: string }>;
    }>('/api/v1/salon/whatsapp/templates', { token: t() }),

  ensureWhatsAppTemplates: () =>
    salonRequest<{
      ok: boolean;
      message: string;
      results: Array<Record<string, unknown>>;
    }>('/api/v1/salon/whatsapp/ensure-templates', {
      method: 'POST',
      body: {},
      token: t(),
    }),

  categories: () =>
    salonRequest<{ categories: Array<Record<string, unknown>> }>('/api/v1/salon/categories', {
      token: t(),
    }),
  createCategory: (body: Record<string, unknown>) =>
    salonRequest('/api/v1/salon/categories', { method: 'POST', body, token: t() }),
  updateCategory: (id: string, body: Record<string, unknown>) =>
    salonRequest(`/api/v1/salon/categories/${id}`, { method: 'PUT', body, token: t() }),

  services: () =>
    salonRequest<{ services: Array<Record<string, unknown>> }>('/api/v1/salon/services', {
      token: t(),
    }),
  createService: (body: Record<string, unknown>) =>
    salonRequest('/api/v1/salon/services', { method: 'POST', body, token: t() }),
  updateService: (id: string, body: Record<string, unknown>) =>
    salonRequest(`/api/v1/salon/services/${id}`, { method: 'PUT', body, token: t() }),
  deleteService: (id: string) =>
    salonRequest(`/api/v1/salon/services/${id}`, { method: 'DELETE', token: t() }),

  staff: () =>
    salonRequest<{ staff: Array<Record<string, unknown>> }>('/api/v1/salon/staff', {
      token: t(),
    }),
  createStaff: (body: Record<string, unknown>) =>
    salonRequest('/api/v1/salon/staff', { method: 'POST', body, token: t() }),
  staffDailyStats: (date?: string) =>
    salonRequest<{ date: string; staff: Array<Record<string, unknown>> }>(
      `/api/v1/salon/staff/daily-stats${date ? `?date=${date}` : ''}`,
      { token: t() },
    ),

  payrollPreview: (from: string, to: string) =>
    salonRequest<Record<string, unknown>>(
      `/api/v1/salon/hrm/payroll/preview?from=${from}&to=${to}`,
      { token: t() },
    ),
  createPayrollRun: (body: { from: string; to: string; notes?: string }) =>
    salonRequest('/api/v1/salon/hrm/payroll/runs', { method: 'POST', body, token: t() }),
  payrollRuns: () =>
    salonRequest<{ runs: Array<Record<string, unknown>> }>(
      '/api/v1/salon/hrm/payroll/runs',
      { token: t() },
    ),
  approvePayroll: (id: string) =>
    salonRequest(`/api/v1/salon/hrm/payroll/runs/${id}/approve`, {
      method: 'POST',
      token: t(),
    }),
  markPayrollPaid: (id: string) =>
    salonRequest(`/api/v1/salon/hrm/payroll/runs/${id}/paid`, {
      method: 'POST',
      token: t(),
    }),
  listAttendance: (from: string, to: string) =>
    salonRequest<{ attendance: Array<Record<string, unknown>> }>(
      `/api/v1/salon/hrm/attendance?from=${from}&to=${to}`,
      { token: t() },
    ),
  markAttendance: (body: {
    staffId: string;
    date: string;
    status: string;
    notes?: string;
  }) =>
    salonRequest('/api/v1/salon/hrm/attendance', { method: 'POST', body, token: t() }),

  gstSummary: (from?: string, to?: string) => {
    const q = new URLSearchParams();
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    return salonRequest<Record<string, unknown>>(
      `/api/v1/salon/accounting/gst/summary${q.toString() ? `?${q}` : ''}`,
      { token: t() },
    );
  },

  accountants: () =>
    salonRequest<{
      users: Array<{
        id: string;
        email: string;
        mobile: string | null;
        firstName: string;
        lastName: string;
        status: string;
      }>;
    }>('/api/v1/salon/team/accountants', { token: t() }),

  inviteAccountant: (body: {
    email: string;
    mobile: string;
    password: string;
    mpin: string;
    firstName: string;
    lastName?: string;
  }) =>
    salonRequest('/api/v1/salon/team/accountants', {
      method: 'POST',
      body,
      token: t(),
    }),

  updateStaff: (id: string, body: Record<string, unknown>) =>
    salonRequest(`/api/v1/salon/staff/${id}`, { method: 'PUT', body, token: t() }),
  deleteStaff: (id: string) =>
    salonRequest(`/api/v1/salon/staff/${id}`, { method: 'DELETE', token: t() }),

  clients: (search?: string) =>
    salonRequest<{ clients: Array<Record<string, unknown>> }>(
      `/api/v1/salon/clients${search ? `?search=${encodeURIComponent(search)}` : ''}`,
      { token: t() },
    ),
  client: (id: string) =>
    salonRequest<Record<string, unknown>>(`/api/v1/salon/clients/${id}`, { token: t() }),
  createClient: (body: Record<string, unknown>) =>
    salonRequest('/api/v1/salon/clients', { method: 'POST', body, token: t() }),
  updateClient: (id: string, body: Record<string, unknown>) =>
    salonRequest(`/api/v1/salon/clients/${id}`, { method: 'PUT', body, token: t() }),

  packages: () =>
    salonRequest<{ packages: Array<Record<string, unknown>> }>('/api/v1/salon/packages', {
      token: t(),
    }),
  createPackage: (body: Record<string, unknown>) =>
    salonRequest('/api/v1/salon/packages', { method: 'POST', body, token: t() }),
  updatePackage: (id: string, body: Record<string, unknown>) =>
    salonRequest(`/api/v1/salon/packages/${id}`, { method: 'PUT', body, token: t() }),
  memberships: () =>
    salonRequest<{ memberships: Array<Record<string, unknown>> }>('/api/v1/salon/memberships', {
      token: t(),
    }),
  createMembership: (body: Record<string, unknown>) =>
    salonRequest('/api/v1/salon/memberships', { method: 'POST', body, token: t() }),
  clientMemberships: (clientId: string) =>
    salonRequest<{ memberships: Array<Record<string, unknown>> }>(
      `/api/v1/salon/clients/${clientId}/memberships`,
      { token: t() },
    ),

  rooms: () =>
    salonRequest<{ rooms: Array<Record<string, unknown>> }>('/api/v1/salon/rooms', {
      token: t(),
    }),
  sellPackage: (packageId: string, body: { clientId: string; paymentMethod?: string }) =>
    salonRequest(`/api/v1/salon/packages/${packageId}/sell`, {
      method: 'POST',
      body,
      token: t(),
    }),

  createRoom: (body: Record<string, unknown>) =>
    salonRequest('/api/v1/salon/rooms', { method: 'POST', body, token: t() }),
  markRoomAvailable: (roomId: string) =>
    salonRequest(`/api/v1/salon/rooms/${roomId}/available`, { method: 'POST', token: t() }),

  activeVisits: () =>
    salonRequest<{ visits: Array<Record<string, unknown>> }>('/api/v1/salon/visits/active', {
      token: t(),
    }),
  visit: (id: string) =>
    salonRequest<{ visit: Record<string, unknown> }>(`/api/v1/salon/visits/${id}`, {
      token: t(),
    }),
  startVisit: (body: { clientId: string; roomId: string; notes?: string }) =>
    salonRequest<{ visit: Record<string, unknown> }>('/api/v1/salon/visits', {
      method: 'POST',
      body,
      token: t(),
    }),
  addVisitService: (visitId: string, body: { serviceId: string; staffId?: string }) =>
    salonRequest(`/api/v1/salon/visits/${visitId}/services`, {
      method: 'POST',
      body,
      token: t(),
    }),
  bulkAddVisitServices: (
    visitId: string,
    services: Array<{ serviceId: string; staffId?: string }>,
  ) =>
    salonRequest(`/api/v1/salon/visits/${visitId}/services/bulk`, {
      method: 'POST',
      body: { services },
      token: t(),
    }),
  startVisitService: (visitId: string, lineId: string) =>
    salonRequest(`/api/v1/salon/visits/${visitId}/services/${lineId}/start`, {
      method: 'POST',
      token: t(),
    }),
  endVisitService: (visitId: string, lineId: string) =>
    salonRequest(`/api/v1/salon/visits/${visitId}/services/${lineId}/end`, {
      method: 'POST',
      token: t(),
    }),
  closeVisit: (visitId: string) =>
    salonRequest(`/api/v1/salon/visits/${visitId}/close`, { method: 'POST', token: t() }),

  coupons: () =>
    salonRequest<{ coupons: Array<Record<string, unknown>> }>('/api/v1/salon/coupons', {
      token: t(),
    }),
  createCoupon: (body: Record<string, unknown>) =>
    salonRequest('/api/v1/salon/coupons', { method: 'POST', body, token: t() }),
  validateCoupon: (code: string, subtotal: number) =>
    salonRequest<{ valid: boolean; discount: number; code: string }>(
      '/api/v1/salon/coupons/validate',
      { method: 'POST', body: { code, subtotal }, token: t() },
    ),

  appointments: (params: Record<string, string> = {}) => {
    const q = new URLSearchParams(params).toString();
    return salonRequest<{ appointments: Array<Record<string, unknown>> }>(
      `/api/v1/salon/appointments${q ? `?${q}` : ''}`,
      { token: t() },
    );
  },
  createAppointment: (body: Record<string, unknown>) =>
    salonRequest('/api/v1/salon/appointments', { method: 'POST', body, token: t() }),
  updateAppointmentStatus: (id: string, status: string) =>
    salonRequest(`/api/v1/salon/appointments/${id}/status`, {
      method: 'PUT',
      body: { status },
      token: t(),
    }),

  invoices: () =>
    salonRequest<{ invoices: Array<Record<string, unknown>> }>('/api/v1/salon/invoices', {
      token: t(),
    }),
  createInvoice: (body: Record<string, unknown>) =>
    salonRequest('/api/v1/salon/invoices', { method: 'POST', body, token: t() }),

  invoice: (id: string) =>
    salonRequest<{
      invoice: Record<string, unknown>;
      salon: Record<string, unknown>;
    }>(`/api/v1/salon/invoices/${id}`, { token: t() }),

  sendInvoiceWhatsApp: (id: string, body?: { mobile?: string }) =>
    salonRequest<{
      mode: 'api' | 'link';
      sent: boolean;
      url?: string;
      message?: string;
      hint?: string;
    }>(`/api/v1/salon/invoices/${id}/send-whatsapp`, {
      method: 'POST',
      body: body ?? {},
      token: t(),
    }),

  publicConfig: (slug: string) =>
    salonRequest<Record<string, unknown>>(`/api/v1/salon/public/config?slug=${encodeURIComponent(slug)}`),
  publicBook: (slug: string, body: Record<string, unknown>) =>
    salonRequest(`/api/v1/salon/public/book?slug=${encodeURIComponent(slug)}`, {
      method: 'POST',
      body,
    }),

  // reuse platform GST/SAC for forms when logged in as salon - fetch via salon token may fail perms
  // salon seed grants master.gst.read / master.sac.read
  gstRates: () =>
    api.get<{ data: Array<{ id: string; code: string; percentage: number | string }> }>(
      '/api/v1/master/gst?limit=50',
      t(),
    ),
  sacCodes: () =>
    api.get<{ data: Array<{ id: string; code: string; description?: string }> }>(
      '/api/v1/master/sac?limit=50',
      t(),
    ),
};
