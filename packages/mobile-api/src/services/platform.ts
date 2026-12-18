import { AuthenticatedUser, PaginationMeta, TokenPair } from '@gumasta/types';
import { ApiClient } from '../client';

// --- Auth ---

export interface LoginPayload {
  email: string;
  password: string;
}

export interface MobileLoginPayload {
  mobile: string;
  mpin: string;
  industryCode?: string;
  tenantId?: string;
}

export interface MobileAccountHint {
  industryCode: string;
  industryName: string;
  tenantId: string | null;
  businessName: string | null;
}

export interface CheckMobileResult {
  registered: boolean;
  hasMpin?: boolean;
  maskedMobile?: string | null;
  accounts?: MobileAccountHint[];
  requiresIndustryPick?: boolean;
}

export interface LoginResult {
  user: AuthenticatedUser & { mobile?: string; status: string };
  tokens: TokenPair;
}

export interface CreateTenantPayload {
  industryId: string;
  businessName: string;
  hasGst: boolean;
  gstin?: string;
  pan?: string;
  mobile: string;
  email: string;
}

export interface CreateBusinessUnitPayload {
  name: string;
  code: string;
}

export interface CreateBranchPayload {
  businessUnitId: string;
  name: string;
  code: string;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
}

export interface Paginated<T> {
  data: T[];
  meta: PaginationMeta;
}

/** Platform module APIs — Auth, Tenant, Industry, Subscription, Health */
export class PlatformApi {
  constructor(private readonly client: ApiClient) {}

  // 1. Health (no auth)
  healthLive() {
    return this.client.request<{ status: string }>('/health/live', { auth: false });
  }

  // 2. Auth
  login(payload: LoginPayload) {
    return this.client.request<{ message: string; data: LoginResult }>('/auth/login', {
      method: 'POST',
      body: payload,
      auth: false,
    });
  }

  loginMobile(payload: MobileLoginPayload) {
    return this.client.request<{ message: string; data: LoginResult }>('/auth/login/mobile', {
      method: 'POST',
      body: payload,
      auth: false,
    });
  }

  checkMobile(mobile: string, scope?: { industryCode?: string; tenantId?: string }) {
    return this.client.request<{
      message: string;
      data: CheckMobileResult;
    }>('/auth/mobile/check', {
      method: 'POST',
      body: { mobile, ...scope },
      auth: false,
    });
  }

  requestMobileOtp(mobile: string) {
    return this.client.request<{
      message: string;
      data: {
        maskedMobile?: string;
        expiresInSeconds?: number;
        isRegistered?: boolean;
        whatsapp?: { ok: boolean; messageId?: string | null };
      };
    }>('/auth/mobile/otp/request', { method: 'POST', body: { mobile }, auth: false });
  }

  verifyMobileOtp(mobile: string, otp: string) {
    return this.client.request<{
      message: string;
      data: {
        verified?: boolean;
        hasMpin?: boolean;
        mpinMustChange?: boolean;
        setupToken?: string;
        maskedMobile?: string;
      };
    }>('/auth/mobile/otp/verify', { method: 'POST', body: { mobile, otp }, auth: false });
  }

  setupMpinWithOtp(mobile: string, otp: string, mpin: string) {
    return this.client.request<{ message: string }>('/auth/mobile/mpin/setup', {
      method: 'POST',
      body: { mobile, otp, mpin },
      auth: false,
    });
  }

  resetMpinWithOtp(mobile: string, otp: string, mpin: string) {
    return this.client.request<{ message: string }>('/auth/mobile/mpin/reset', {
      method: 'POST',
      body: { mobile, otp, mpin },
      auth: false,
    });
  }

  setMpin(mpin: string, currentMpin?: string) {
    return this.client.request<{ message: string }>('/auth/mpin', {
      method: 'POST',
      body: currentMpin ? { mpin, currentMpin } : { mpin },
    });
  }

  verifyMpin(mpin: string) {
    return this.client.request<{ message: string }>('/auth/mpin/verify', {
      method: 'POST',
      body: { mpin },
    });
  }

  profile() {
    return this.client.request<{ message: string; data: AuthenticatedUser }>('/auth/profile');
  }

  updateMobilePreferences(preferredLanguage: 'te' | 'hi' | 'en') {
    return this.client.request<{ message: string; data: AuthenticatedUser }>('/auth/mobile/preferences', {
      method: 'PATCH',
      body: { preferredLanguage },
    });
  }

  logout(refreshToken: string) {
    return this.client.request('/auth/logout', {
      method: 'POST',
      body: { refreshToken },
    });
  }

  // 3. Industries (tenant create form dropdown)
  listIndustries() {
    return this.client.request<unknown[]>('/industries');
  }

  // 4. Subscription plans (public — show on onboarding)
  listPlans() {
    return this.client.request<unknown[]>('/subscriptions/plans', { auth: false });
  }

  // 5. Tenants
  listTenants(params?: { page?: number; limit?: number; search?: string }) {
    const qs = new URLSearchParams();
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.search) qs.set('search', params.search);
    const query = qs.toString();
    return this.client.request<Paginated<unknown>>(`/tenants${query ? `?${query}` : ''}`);
  }

  getTenant(id: string) {
    return this.client.request<unknown>(`/tenants/${id}`);
  }

  createTenant(payload: CreateTenantPayload) {
    return this.client.request<unknown>('/tenants', { method: 'POST', body: payload });
  }

  updateTenant(id: string, payload: Partial<CreateTenantPayload>) {
    return this.client.request<unknown>(`/tenants/${id}`, { method: 'PUT', body: payload });
  }

  // 6. Business units
  listBusinessUnits(tenantId: string) {
    return this.client.request<Paginated<unknown>>(`/tenants/${tenantId}/business-units`);
  }

  createBusinessUnit(tenantId: string, payload: CreateBusinessUnitPayload) {
    return this.client.request<unknown>(`/tenants/${tenantId}/business-units`, {
      method: 'POST',
      body: payload,
      tenantId,
    });
  }

  // 7. Branches
  listBranches(tenantId: string, businessUnitId?: string) {
    const qs = businessUnitId ? `?businessUnitId=${businessUnitId}` : '';
    return this.client.request<Paginated<unknown>>(`/tenants/${tenantId}/branches${qs}`, {
      tenantId,
    });
  }

  createBranch(tenantId: string, payload: CreateBranchPayload) {
    return this.client.request<unknown>(`/tenants/${tenantId}/branches`, {
      method: 'POST',
      body: payload,
      tenantId,
    });
  }
}
