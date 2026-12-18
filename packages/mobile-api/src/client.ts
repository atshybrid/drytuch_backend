import { ApiResponse, TokenPair } from '@gumasta/types';
import { SessionStorage } from './storage';

export interface ApiClientConfig {
  baseUrl: string;
  storage: SessionStorage;
  /** Defaults to `{baseUrl}/auth/refresh` — set for `/api/admin` clients (refresh lives on `/api/v1`). */
  refreshUrl?: string;
  onUnauthorized?: () => void;
  /** Called after silent refresh — sync React user state with new JWT permissions. */
  onTokensRefreshed?: () => void;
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
  headers?: Record<string, string>;
};

export class ApiClient {
  private refreshPromise: Promise<void> | null = null;

  constructor(private readonly config: ApiClientConfig) {}

  async request<T>(path: string, options: RequestOptions = {}): Promise<ApiResponse<T>> {
    const {
      method = 'GET',
      body,
      auth = true,
      tenantId,
      businessUnitId,
      branchId,
      headers: extraHeaders,
    } = options;

    const headers: Record<string, string> = {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...extraHeaders,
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
    let response: Response;
    try {
      response = await fetch(url, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch (err) {
      const hint =
        err instanceof Error && err.message ? err.message : 'Network request failed';
      const base = this.config.baseUrl.replace(/\/api\/v1\/?$/, '');
      const isProdPlatform =
        base.includes('api.gumasta.amoghnya.in') || base.includes('.gumasta.amoghnya.in');
      const adbHint = isProdPlatform
        ? ' — check internet; production API uses HTTPS (not port 3000)'
        : base.includes('127.0.0.1') || base.includes('localhost')
          ? ' — start `pnpm dev:api` on Mac; run `pnpm android:reverse` or set EXPO_PUBLIC_API_USE_LAN=true + Mac Wi‑Fi IP'
          : ` — start \`pnpm dev:api\` on Mac; same Wi‑Fi as phone; check EXPO_PUBLIC_API_HOST (${base})`;
      throw new ApiError(`Cannot reach API (${hint})${adbHint}`, 0);
    }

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

  /** Multipart upload (e.g. expense receipt). Do not set Content-Type — fetch adds boundary. */
  async upload<T>(
    path: string,
    fieldName: string,
    file: { uri: string; name: string; type: string },
    options: { auth?: boolean } = {},
  ): Promise<ApiResponse<T>> {
    const { auth = true } = options;
    const headers: Record<string, string> = { Accept: 'application/json' };

    if (auth) {
      const token = await this.config.storage.getAccessToken();
      if (token) headers.Authorization = `Bearer ${token}`;
    }

    const resolvedTenantId = auth ? await this.config.storage.getSelectedTenantId() : null;
    if (resolvedTenantId) headers['x-tenant-id'] = resolvedTenantId;

    const form = new FormData();
    form.append(
      fieldName,
      {
        uri: file.uri,
        name: file.name || 'upload.jpg',
        type: file.type || 'image/jpeg',
      } as unknown as Blob,
    );

    const url = `${this.config.baseUrl.replace(/\/$/, '')}${path}`;
    let response: Response;
    try {
      response = await fetch(url, { method: 'POST', headers, body: form });
    } catch (err) {
      const hint =
        err instanceof Error && err.message ? err.message : 'Network request failed';
      throw new ApiError(`Cannot reach API (${hint})`, 0);
    }
    const json = (await response.json()) as ApiResponse<T> & { errors?: string[] };

    if (!response.ok || json.success === false) {
      if (response.status === 401) this.config.onUnauthorized?.();
      throw new ApiError(json.message ?? 'Upload failed', response.status, json.errors);
    }

    return json;
  }

  async uploadWithFields<T>(
    path: string,
    fieldName: string,
    file: { uri: string; name: string; type: string },
    fields: Record<string, string>,
    options: { auth?: boolean } = {},
  ): Promise<ApiResponse<T>> {
    const { auth = true } = options;
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (auth) {
      const token = await this.config.storage.getAccessToken();
      if (token) headers.Authorization = `Bearer ${token}`;
    }
    const resolvedTenantId = auth ? await this.config.storage.getSelectedTenantId() : null;
    if (resolvedTenantId) headers['x-tenant-id'] = resolvedTenantId;

    const form = new FormData();
    form.append(
      fieldName,
      {
        uri: file.uri,
        name: file.name || 'upload.jpg',
        type: file.type || 'image/jpeg',
      } as unknown as Blob,
    );
    for (const [key, value] of Object.entries(fields)) {
      if (value !== undefined && value !== '') form.append(key, value);
    }

    const url = `${this.config.baseUrl.replace(/\/$/, '')}${path}`;
    let response: Response;
    try {
      response = await fetch(url, { method: 'POST', headers, body: form });
    } catch (err) {
      const hint =
        err instanceof Error && err.message ? err.message : 'Network request failed';
      throw new ApiError(`Cannot reach API (${hint})`, 0);
    }
    const json = (await response.json()) as ApiResponse<T> & { errors?: string[] };

    if (!response.ok || json.success === false) {
      if (response.status === 401) this.config.onUnauthorized?.();
      throw new ApiError(json.message ?? 'Upload failed', response.status, json.errors);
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

    const refreshUrl =
      this.config.refreshUrl ??
      `${this.config.baseUrl.replace(/\/$/, '')}/auth/refresh`;
    const response = await fetch(refreshUrl, {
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
    this.config.onTokensRefreshed?.();
  }
}
