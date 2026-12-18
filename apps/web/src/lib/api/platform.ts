import type { ApiEnvelope } from './types';
import {
  clearPlatformToken,
  getPlatformRefreshToken,
  getPlatformToken,
  setPlatformTokens,
} from './platform-auth';
import { ApiError } from './client';
import { getApiUrl } from './config';

export {
  clearPlatformToken,
  getPlatformToken,
  setPlatformTokens,
} from './platform-auth';

type RequestOptions = {
  method?: string;
  body?: unknown;
  token?: string | null;
  _retried?: boolean;
};

function parseEnvelope<T>(res: Response, json: ApiEnvelope<T> | null): T {
  if (!res.ok || (json && json.success === false)) {
    throw new ApiError(
      res.status,
      json?.message || json?.error || `Request failed (${res.status})`,
    );
  }
  return (json?.data ?? json) as T;
}

async function readJson<T>(res: Response): Promise<ApiEnvelope<T> | null> {
  const contentType = res.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    const text = await res.text().catch(() => '');
    throw new ApiError(
      res.status,
      res.status === 404
        ? `API not found at ${getApiUrl()}. Is Gumasta API running?`
        : `Unexpected API response (${res.status}). ${text.slice(0, 80)}`,
    );
  }
  try {
    return (await res.json()) as ApiEnvelope<T>;
  } catch {
    return null;
  }
}

let refreshPromise: Promise<boolean> | null = null;

async function refreshAccessToken(): Promise<boolean> {
  const refreshToken = getPlatformRefreshToken();
  if (!refreshToken) return false;

  const res = await fetch(`${getApiUrl()}/api/v1/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ refreshToken }),
    cache: 'no-store',
  });
  if (!res.ok) return false;

  const json = (await res.json()) as ApiEnvelope<
    | { accessToken: string; refreshToken: string }
    | { message?: string; data: { accessToken: string; refreshToken: string } }
  >;
  const payload = json.data;
  if (!payload || typeof payload !== 'object') return false;
  const tokens =
    'accessToken' in payload
      ? payload
      : 'data' in payload
        ? payload.data
        : null;
  if (!tokens?.accessToken || !tokens?.refreshToken) return false;
  setPlatformTokens(tokens.accessToken, tokens.refreshToken);
  return true;
}

async function tryRefresh(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = refreshAccessToken().finally(() => {
      refreshPromise = null;
    });
  }
  try {
    return await refreshPromise;
  } catch {
    return false;
  }
}

function redirectToLogin() {
  clearPlatformToken();
  if (typeof window === 'undefined') return;
  if (!window.location.pathname.startsWith('/superadmin/login')) {
    window.location.href = '/superadmin/login';
  }
}

async function handleUnauthorized<T>(
  opts: RequestOptions,
  retry: () => Promise<T>,
): Promise<T> {
  if (!opts.token || opts._retried) {
    redirectToLogin();
    throw new ApiError(401, 'Invalid or expired token');
  }
  const ok = await tryRefresh();
  if (!ok) {
    redirectToLogin();
    throw new ApiError(401, 'Session expired — please sign in again');
  }
  return retry();
}

async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  const token = opts.token;
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${getApiUrl()}${path}`, {
    method: opts.method ?? 'GET',
    headers,
    body: opts.body != null ? JSON.stringify(opts.body) : undefined,
    cache: 'no-store',
  });

  if (res.status === 401 && token) {
    return handleUnauthorized(opts, () =>
      request<T>(path, { ...opts, token: getPlatformToken(), _retried: true }),
    );
  }

  const json = await readJson<T>(res);
  return parseEnvelope(res, json);
}

async function uploadFormData<T>(
  path: string,
  formData: FormData,
  token?: string | null,
  retried = false,
): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${getApiUrl()}${path}`, {
    method: 'POST',
    headers,
    body: formData,
    cache: 'no-store',
  });

  if (res.status === 401 && token) {
    return handleUnauthorized({ token, _retried: retried }, () =>
      uploadFormData<T>(path, formData, getPlatformToken(), true),
    );
  }

  const json = await readJson<T>(res);
  return parseEnvelope(res, json);
}

function unwrapLoginPayload(raw: unknown): {
  accessToken: string;
  refreshToken: string;
  user: {
    id: string;
    email?: string;
    firstName?: string;
    lastName?: string;
    userType?: string;
    industry?: { id: string; code: string; name: string } | null;
    storeSlug?: string | null;
    storeName?: string | null;
    customDomain?: string | null;
    roles?: Array<{ id?: string; code?: string; name?: string }>;
    permissions?: string[];
  };
} {
  let node = raw as Record<string, unknown>;
  // API may nest as { data: { user, tokens } } or { data: { data: { user, tokens } } }
  for (let i = 0; i < 3; i++) {
    if (node?.tokens && node?.user) break;
    const next = node?.data;
    if (!next || typeof next !== 'object') break;
    node = next as Record<string, unknown>;
  }
  const tokens = node?.tokens as { accessToken?: string; refreshToken?: string } | undefined;
  const user = node?.user as {
    id: string;
    email?: string;
    firstName?: string;
    lastName?: string;
    userType?: string;
    industry?: { id: string; code: string; name: string } | null;
    storeSlug?: string | null;
    storeName?: string | null;
    customDomain?: string | null;
    roles?: Array<{ id?: string; code?: string; name?: string }>;
    permissions?: string[];
  };
  if (!tokens?.accessToken || !tokens?.refreshToken || !user?.id) {
    throw new ApiError(500, 'Unexpected login response — is the API running on :3000?');
  }
  return {
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    user,
  };
}

export type PlatformStore = {
  tenantId: string;
  storeName: string;
  storeSlug: string;
  customDomain: string | null;
  logoUrl: string | null;
  faviconUrl: string | null;
  primaryColor: string | null;
  secondaryColor: string | null;
  isLive: boolean;
  industry?: { id: string; name: string; code: string } | null;
  tenant?: {
    id: string;
    businessName: string;
    mobile: string;
    email: string;
    status: string;
    industryId?: string;
  } | null;
  dnsHint?: string | null;
};

export type PlatformTenant = {
  id: string;
  businessName: string;
  mobile: string;
  email: string;
  status: string;
  industryId: string;
  industry?: { id: string; name: string; code: string } | null;
};

export type IndustryRow = {
  id: string;
  name: string;
  code: string;
  description?: string | null;
  status?: string;
  industryFields?: IndustryFieldRow[];
  industryModules?: IndustryModuleRow[];
};

export type IndustryFieldRow = {
  id: string;
  name: string;
  code: string;
  fieldType: string;
  isRequired: boolean;
  sortOrder: number;
};

export type IndustryModuleRow = {
  id: string;
  moduleCode: string;
  isEnabled: boolean;
  config?: Record<string, unknown> | null;
};

export type PlanRow = {
  id: string;
  name: string;
  code: string;
  tier: string;
  price: number | string;
  currency: string;
  description?: string | null;
  features?: Array<{ id: string; feature: string; value: string }>;
};

export type SubscriptionRow = {
  id: string;
  tenantId: string;
  planId: string;
  status: string;
  startDate: string;
  endDate?: string | null;
  plan?: PlanRow;
};

export type RoleRow = {
  id: string;
  name: string;
  code: string;
  description?: string | null;
  tenantId?: string | null;
  isSystem?: boolean;
  rolePermissions?: Array<{ permission: PermissionRow }>;
};

export type PermissionRow = {
  id: string;
  code: string;
  module: string;
  name?: string;
  description?: string | null;
};

export type GlobalProductRow = {
  id: string;
  name: string;
  code?: string | null;
  status?: string;
  approvedAt?: string | null;
  industry?: { id: string; name: string; code: string } | null;
  brand?: { id: string; name: string } | null;
  aliases?: Array<{ id: string; alias: string; language?: string | null }>;
};

export type BrandRow = {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  isActive?: boolean;
  industryBrands?: Array<{
    industry: { id: string; code: string; name: string };
  }>;
};

export type CategoryRow = {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  industryId?: string;
  industry?: { id: string; name: string; code: string } | null;
  parentId?: string | null;
};

function t() {
  return getPlatformToken();
}

function asList<T>(res: { data: T[] } | T[]): T[] {
  return Array.isArray(res) ? res : res.data ?? [];
}

export const platformApi = {
  loginEmail: async (email: string, password: string) => {
    const raw = await request<unknown>('/api/v1/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    return unwrapLoginPayload(raw);
  },

  loginMobile: async (mobile: string, mpin: string) => {
    const raw = await request<unknown>('/api/v1/auth/login/mobile', {
      method: 'POST',
      body: { mobile, mpin },
    });
    return unwrapLoginPayload(raw);
  },

  profile: () =>
    request<Record<string, unknown>>('/api/v1/auth/profile', { token: t() }),

  tenants: (search?: string) => {
    const q = search ? `?search=${encodeURIComponent(search)}&limit=100` : '?limit=100';
    return request<{ data: PlatformTenant[]; meta: Record<string, number> }>(
      `/api/v1/tenants${q}`,
      { token: t() },
    );
  },

  tenant: (id: string) =>
    request<PlatformTenant & { subscription?: SubscriptionRow | null }>(
      `/api/v1/tenants/${id}`,
      { token: t() },
    ),

  createTenant: (body: Record<string, unknown>) =>
    request('/api/v1/tenants', { method: 'POST', body, token: t() }),

  updateTenant: (id: string, body: Record<string, unknown>) =>
    request(`/api/v1/tenants/${id}`, { method: 'PUT', body, token: t() }),

  deleteTenant: (id: string) =>
    request(`/api/v1/tenants/${id}`, { method: 'DELETE', token: t() }),

  stores: () =>
    request<{ stores: PlatformStore[] }>('/api/platform/stores', { token: t() }),

  store: (tenantId: string) =>
    request<{ store: PlatformStore & { dns?: Record<string, string> } }>(
      `/api/platform/stores/${tenantId}`,
      { token: t() },
    ),

  updateStore: (tenantId: string, body: Record<string, unknown>) =>
    request<{ store: PlatformStore }>(`/api/platform/stores/${tenantId}`, {
      method: 'PUT',
      body,
      token: t(),
    }),

  storeAdminStatus: (tenantId: string) =>
    request<{
      provisioned: boolean;
      admins: Array<{
        id: string;
        email: string;
        mobile: string | null;
        name: string;
        hasMpin: boolean;
        lastLoginAt: string | null;
      }>;
      loginHints: { mobileUrl: string; emailUrl: string; portalUrl: string };
    }>(`/api/platform/stores/${tenantId}/admin`, { token: t() }),

  provisionStoreAdmin: (tenantId: string, body: Record<string, unknown>) =>
    request<{
      provisioned: boolean;
      credentials: {
        mobile: string;
        mpin: string;
        email: string;
        password: string;
        adminUrl: string;
      };
      message: string;
    }>(`/api/platform/stores/${tenantId}/provision-admin`, {
      method: 'POST',
      body,
      token: t(),
    }),

  salons: () =>
    request<{ salons: Array<Record<string, unknown>> }>('/api/platform/salons', {
      token: t(),
    }),

  salon: (tenantId: string) =>
    request<Record<string, unknown>>(`/api/platform/salons/${tenantId}`, {
      token: t(),
    }),

  provisionSalon: (tenantId: string, body: Record<string, unknown>) =>
    request(`/api/platform/salons/${tenantId}/provision`, {
      method: 'POST',
      body,
      token: t(),
    }),

  updateSalonPlatform: (tenantId: string, body: Record<string, unknown>) =>
    request(`/api/platform/salons/${tenantId}`, { method: 'PUT', body, token: t() }),

  workspaces: () =>
    request<{ workspaces: Array<Record<string, unknown>> }>('/api/platform/workspaces', {
      token: t(),
    }),

  workspace: (tenantId: string) =>
    request<Record<string, unknown>>(`/api/platform/workspaces/${tenantId}`, {
      token: t(),
    }),

  provisionWorkspace: (tenantId: string, body: Record<string, unknown>) =>
    request(`/api/platform/workspaces/${tenantId}/provision`, {
      method: 'POST',
      body,
      token: t(),
    }),

  updateWorkspacePlatform: (tenantId: string, body: Record<string, unknown>) =>
    request(`/api/platform/workspaces/${tenantId}`, { method: 'PUT', body, token: t() }),

  uploadImages: (tenantId: string, files: File[]) => {
    const fd = new FormData();
    files.forEach((f) => fd.append('files', f));
    return uploadFormData<{ urls: string[] }>(
      `/api/platform/stores/${tenantId}/uploads`,
      fd,
      t(),
    );
  },

  industries: async () => {
    const res = await request<{ data: IndustryRow[] } | IndustryRow[]>(
      '/api/v1/industries?limit=100',
      { token: t() },
    );
    return asList(res);
  },

  industry: (id: string) =>
    request<IndustryRow>(`/api/v1/industries/${id}`, { token: t() }),

  createIndustry: (body: Record<string, unknown>) =>
    request('/api/v1/industries', { method: 'POST', body, token: t() }),

  updateIndustry: (id: string, body: Record<string, unknown>) =>
    request(`/api/v1/industries/${id}`, { method: 'PUT', body, token: t() }),

  deleteIndustry: (id: string) =>
    request(`/api/v1/industries/${id}`, { method: 'DELETE', token: t() }),

  addIndustryField: (industryId: string, body: Record<string, unknown>) =>
    request(`/api/v1/industries/${industryId}/fields`, {
      method: 'POST',
      body,
      token: t(),
    }),

  deleteIndustryField: (fieldId: string) =>
    request(`/api/v1/industries/fields/${fieldId}`, {
      method: 'DELETE',
      token: t(),
    }),

  upsertIndustryModule: (industryId: string, body: Record<string, unknown>) =>
    request(`/api/v1/industries/${industryId}/modules`, {
      method: 'POST',
      body,
      token: t(),
    }),

  plans: async () => {
    const res = await request<{ data: PlanRow[] } | PlanRow[]>(
      '/api/v1/subscriptions/plans',
    );
    return asList(res);
  },

  createPlan: (body: Record<string, unknown>) =>
    request('/api/v1/subscriptions/plans', { method: 'POST', body, token: t() }),

  tenantSubscription: (tenantId: string) =>
    request<SubscriptionRow | null>(
      `/api/v1/subscriptions/tenant/${tenantId}`,
      { token: t() },
    ),

  createSubscription: (body: Record<string, unknown>) =>
    request('/api/v1/subscriptions', { method: 'POST', body, token: t() }),

  updateSubscription: (id: string, body: Record<string, unknown>) =>
    request(`/api/v1/subscriptions/${id}`, { method: 'PUT', body, token: t() }),

  roles: () =>
    request<{ data: RoleRow[]; meta: Record<string, number> }>(
      '/api/v1/rbac/roles?limit=100',
      { token: t() },
    ),

  role: (id: string) =>
    request<RoleRow>(`/api/v1/rbac/roles/${id}`, { token: t() }),

  createRole: (body: Record<string, unknown>) =>
    request('/api/v1/rbac/roles', { method: 'POST', body, token: t() }),

  updateRole: (id: string, body: Record<string, unknown>) =>
    request(`/api/v1/rbac/roles/${id}`, { method: 'PUT', body, token: t() }),

  deleteRole: (id: string) =>
    request(`/api/v1/rbac/roles/${id}`, { method: 'DELETE', token: t() }),

  permissions: async () => {
    const res = await request<{ data: PermissionRow[] } | PermissionRow[]>(
      '/api/v1/rbac/permissions',
      { token: t() },
    );
    return asList(res);
  },

  assignRolePermissions: (roleId: string, permissionIds: string[]) =>
    request(`/api/v1/rbac/roles/${roleId}/permissions`, {
      method: 'POST',
      body: { permissionIds },
      token: t(),
    }),

  pendingGlobalProducts: () =>
    request<{ data: GlobalProductRow[]; meta: Record<string, number> }>(
      '/api/v1/catalog/global-products/pending?limit=50',
      { token: t() },
    ),

  approveGlobalProduct: (id: string) =>
    request(`/api/v1/catalog/global-products/${id}/approve`, {
      method: 'POST',
      body: {},
      token: t(),
    }),

  rejectGlobalProduct: (id: string, reason: string) =>
    request(`/api/v1/catalog/global-products/${id}/reject`, {
      method: 'POST',
      body: { reason },
      token: t(),
    }),

  brands: (industryCode?: string) => {
    const q = industryCode
      ? `?industryCode=${encodeURIComponent(industryCode)}&limit=100`
      : '?limit=100';
    return request<{ data: BrandRow[]; meta: Record<string, number> }>(
      `/api/v1/master/brands${q}`,
      { token: t() },
    );
  },

  createBrand: (body: Record<string, unknown>) =>
    request('/api/v1/master/brands', { method: 'POST', body, token: t() }),

  linkBrandIndustry: (brandId: string, industryId: string) =>
    request(`/api/v1/master/brands/${brandId}/industries`, {
      method: 'POST',
      body: { industryId },
      token: t(),
    }),

  deleteBrand: (id: string) =>
    request(`/api/v1/master/brands/${id}`, { method: 'DELETE', token: t() }),

  categories: (industryCode?: string) => {
    const q = industryCode
      ? `?industryCode=${encodeURIComponent(industryCode)}&limit=100`
      : '?limit=100';
    return request<{ data: CategoryRow[]; meta: Record<string, number> }>(
      `/api/v1/master/categories${q}`,
      { token: t() },
    );
  },

  categoryTree: (industryCode?: string) => {
    const q = industryCode
      ? `?industryCode=${encodeURIComponent(industryCode)}`
      : '';
    return request<CategoryRow[]>(`/api/v1/master/categories/tree${q}`, {
      token: t(),
    });
  },

  createCategory: (body: Record<string, unknown>) =>
    request('/api/v1/master/categories', { method: 'POST', body, token: t() }),

  updateCategory: (id: string, body: Record<string, unknown>) =>
    request(`/api/v1/master/categories/${id}`, {
      method: 'PUT',
      body,
      token: t(),
    }),

  deleteCategory: (id: string) =>
    request(`/api/v1/master/categories/${id}`, {
      method: 'DELETE',
      token: t(),
    }),

  categoryAttributeFields: (categoryId: string) =>
    request<{
      categoryId: string;
      categoryCode?: string | null;
      categoryName?: string | null;
      inheritedFromParent?: boolean;
      fields: Array<{
        id: string;
        code: string;
        name: string;
        fieldType: string;
        isRequired: boolean;
        options?: string[] | null;
        sortOrder: number;
      }>;
    }>(`/api/v1/master/categories/${categoryId}/attribute-fields/own`, {
      token: t(),
    }),

  createCategoryAttributeField: (
    categoryId: string,
    body: Record<string, unknown>,
  ) =>
    request(`/api/v1/master/categories/${categoryId}/attribute-fields`, {
      method: 'POST',
      body,
      token: t(),
    }),

  updateCategoryAttributeField: (
    fieldId: string,
    body: Record<string, unknown>,
  ) =>
    request(`/api/v1/master/categories/attribute-fields/${fieldId}`, {
      method: 'PUT',
      body,
      token: t(),
    }),

  deleteCategoryAttributeField: (fieldId: string) =>
    request(`/api/v1/master/categories/attribute-fields/${fieldId}`, {
      method: 'DELETE',
      token: t(),
    }),

  updateBrand: (id: string, body: Record<string, unknown>) =>
    request(`/api/v1/master/brands/${id}`, {
      method: 'PUT',
      body,
      token: t(),
    }),

  unlinkBrandIndustry: (brandId: string, industryId: string) =>
    request(`/api/v1/master/brands/${brandId}/industries/${industryId}`, {
      method: 'DELETE',
      token: t(),
    }),

  globalProducts: (opts?: { search?: string; industryCode?: string }) => {
    const q = new URLSearchParams({ limit: '50' });
    if (opts?.search) q.set('search', opts.search);
    if (opts?.industryCode) q.set('industryCode', opts.industryCode);
    return request<{
      data: Array<
        GlobalProductRow & {
          aliases?: Array<{ id: string; alias: string; language?: string | null }>;
        }
      >;
      meta: Record<string, number>;
    }>(`/api/v1/catalog/global-products?${q}`, { token: t() });
  },

  addProductAlias: (productId: string, alias: string, language?: string) =>
    request(`/api/v1/catalog/global-products/${productId}/aliases`, {
      method: 'POST',
      body: { alias, language },
      token: t(),
    }),

  uoms: () =>
    request<{
      data: Array<{
        id: string;
        code: string;
        name: string;
        symbol?: string;
        type?: string;
        isActive?: boolean;
      }>;
    }>('/api/v1/master/uom?limit=100', { token: t() }),

  createUom: (body: Record<string, unknown>) =>
    request('/api/v1/master/uom', { method: 'POST', body, token: t() }),

  updateUom: (id: string, body: Record<string, unknown>) =>
    request(`/api/v1/master/uom/${id}`, { method: 'PUT', body, token: t() }),

  deleteUom: (id: string) =>
    request(`/api/v1/master/uom/${id}`, { method: 'DELETE', token: t() }),

  hsnCodes: () =>
    request<{
      data: Array<{
        id: string;
        code: string;
        description?: string;
        gstRateId?: string;
        gstRate?: { id: string; code: string; percentage: number | string };
        isActive?: boolean;
      }>;
    }>('/api/v1/master/hsn?limit=100', { token: t() }),

  createHsn: (body: Record<string, unknown>) =>
    request('/api/v1/master/hsn', { method: 'POST', body, token: t() }),

  updateHsn: (id: string, body: Record<string, unknown>) =>
    request(`/api/v1/master/hsn/${id}`, { method: 'PUT', body, token: t() }),

  deleteHsn: (id: string) =>
    request(`/api/v1/master/hsn/${id}`, { method: 'DELETE', token: t() }),

  sacCodes: () =>
    request<{
      data: Array<{
        id: string;
        code: string;
        description?: string;
        gstRateId?: string;
        gstRate?: { id: string; code: string; percentage: number | string };
        isActive?: boolean;
      }>;
    }>('/api/v1/master/sac?limit=100', { token: t() }),

  createSac: (body: Record<string, unknown>) =>
    request('/api/v1/master/sac', { method: 'POST', body, token: t() }),

  updateSac: (id: string, body: Record<string, unknown>) =>
    request(`/api/v1/master/sac/${id}`, { method: 'PUT', body, token: t() }),

  deleteSac: (id: string) =>
    request(`/api/v1/master/sac/${id}`, { method: 'DELETE', token: t() }),

  gstRates: () =>
    request<{
      data: Array<{
        id: string;
        code: string;
        percentage: number | string;
        description?: string | null;
        isActive?: boolean;
      }>;
    }>('/api/v1/master/gst?limit=100', { token: t() }),

  createGst: (body: Record<string, unknown>) =>
    request('/api/v1/master/gst', { method: 'POST', body, token: t() }),

  updateGst: (id: string, body: Record<string, unknown>) =>
    request(`/api/v1/master/gst/${id}`, { method: 'PUT', body, token: t() }),

  deleteGst: (id: string) =>
    request(`/api/v1/master/gst/${id}`, { method: 'DELETE', token: t() }),
};
