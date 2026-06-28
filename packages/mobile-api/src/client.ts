import { ApiResponse, TokenPair } from '@gumasta/types';
import { SessionStorage } from './storage';

export interface ApiClientConfig {
  baseUrl: string;
  storage: SessionStorage;
  onUnauthorized?: () => void;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public errors?: string[],
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type RequestOptions = {
  method?: string;
  body?: unknown;
  auth?: boolean;
  tenantId?: string;
  businessUnitId?: string;
  branchId?: string;
};

export class ApiClient {
  private refreshPromise: Promise<void> | null = null;

  constructor(private readonly config: ApiClientConfig) {}

  async request<T>(path: string, options: RequestOptions = {}): Promise<ApiResponse<T>> {
    const { method = 'GET', body, auth = true, tenantId, businessUnitId, branchId } = options;

    const headers: Record<string, string> = {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    };

    if (auth) {
      const token = await this.config.storage.getAccessToken();
      if (token) headers.Authorization = `Bearer ${token}`;
    }

    const resolvedTenantId =
      tenantId ?? (auth ? await this.config.storage.getSelectedTenantId() : null);
    if (resolvedTenantId) headers['x-tenant-id'] = resolvedTenantId;
    if (businessUnitId) headers['x-business-unit-id'] = businessUnitId;
    if (branchId) headers['x-branch-id'] = branchId;

    const url = `${this.config.baseUrl.replace(/\/$/, '')}${path}`;
    let response = await fetch(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    if (response.status === 401 && auth) {
      const refreshed = await this.tryRefreshToken();
      if (refreshed) {
        const retryToken = await this.config.storage.getAccessToken();
        if (retryToken) headers.Authorization = `Bearer ${retryToken}`;
        response = await fetch(url, {
          method,
          headers,
          body: body !== undefined ? JSON.stringify(body) : undefined,
        });
      }
    }

    const json = (await response.json()) as ApiResponse<T> & { errors?: string[] };

    if (!response.ok || json.success === false) {
      if (response.status === 401) this.config.onUnauthorized?.();
      throw new ApiError(
        json.message ?? 'Request failed',
        response.status,
        json.errors,
      );
    }

    return json;
  }

  private async tryRefreshToken(): Promise<boolean> {
    if (!this.refreshPromise) {
      this.refreshPromise = this.refreshTokens().finally(() => {
        this.refreshPromise = null;
      });
    }
    try {
      await this.refreshPromise;
      return true;
    } catch {
      await this.config.storage.clear();
      this.config.onUnauthorized?.();
      return false;
    }
  }

  private async refreshTokens(): Promise<void> {
    const refreshToken = await this.config.storage.getRefreshToken();
    if (!refreshToken) throw new ApiError('No refresh token', 401);

    const response = await fetch(`${this.config.baseUrl.replace(/\/$/, '')}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });

    const json = (await response.json()) as ApiResponse<TokenPair | { message: string; data: TokenPair }>;

    if (!response.ok) throw new ApiError((json as ApiResponse).message ?? 'Refresh failed', response.status);

    const payload = json.data;
    const tokens =
      payload && typeof payload === 'object' && 'accessToken' in payload
        ? (payload as TokenPair)
        : (payload as { data: TokenPair }).data;
    await this.config.storage.setAccessToken(tokens.accessToken);
    await this.config.storage.setRefreshToken(tokens.refreshToken);
  }
}
