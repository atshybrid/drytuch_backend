import type { ApiEnvelope } from './types';
import {
  clearAdminToken,
  getAdminRefreshToken,
  getAdminToken,
  setAdminTokens,
} from './admin-auth';
import {
  API_URL,
  STORE_SLUG,
  getApiUrl,
  getPortalLoginUrl,
  getStoreDomainHeader,
  getStoreSlug,
} from './config';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

type RequestOptions = {
  method?: string;
  body?: unknown;
  token?: string | null;
  headers?: Record<string, string>;
  /** Skip one retry after refresh (internal). */
  _retried?: boolean;
  /** Shop customer token — do not redirect to admin login on 401. */
  shopAuth?: boolean;
};

function parseEnvelope<T>(
  res: Response,
  json: ApiEnvelope<T> | null,
): T {
  if (!res.ok || (json && json.success === false)) {
    const detail =
      Array.isArray(json?.errors) && json.errors.length
        ? json.errors.slice(0, 3).join('; ')
        : null;
    const base =
      json?.message || json?.error || `Request failed (${res.status})`;
    throw new ApiError(
      res.status,
      detail && base === 'Validation failed' ? detail : detail ? `${base}: ${detail}` : base,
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
        ? `API not found at ${getApiUrl()}. Is Gumasta API running? (try port 3001)`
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
  const refreshToken = getAdminRefreshToken();
  if (!refreshToken) return false;

  const res = await fetch(`${getApiUrl()}/api/v1/auth/refresh`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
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

  setAdminTokens(tokens.accessToken, tokens.refreshToken);
  return true;
}

async function tryRefreshToken(): Promise<boolean> {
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
  clearAdminToken();
  if (typeof window === 'undefined') return;
  const url = getPortalLoginUrl('admin');
  if (window.location.pathname === '/login' || window.location.pathname.startsWith('/platform')) return;
  window.location.href = url;
}

async function handleUnauthorized<T>(
  path: string,
  opts: RequestOptions,
  retry: () => Promise<T>,
): Promise<T> {
  if (!opts.token || opts._retried) {
    redirectToLogin();
    throw new ApiError(401, 'Invalid or expired token');
  }

  const ok = await tryRefreshToken();
  if (!ok) {
    redirectToLogin();
    throw new ApiError(401, 'Session expired — please sign in again');
  }

  return retry();
}

async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const domain = getStoreDomainHeader();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    // Custom shop host: domain only (never bake drytuch slug over Nish Crafts)
    ...(domain
      ? { 'x-store-domain': domain }
      : { 'x-store-slug': getStoreSlug() }),
    ...(opts.headers ?? {}),
  };
  const token = opts.token;
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${getApiUrl()}${path}`, {
    method: opts.method ?? 'GET',
    headers,
    body: opts.body != null ? JSON.stringify(opts.body) : undefined,
    cache: 'no-store',
  });

  if (res.status === 401 && token && !opts.shopAuth) {
    return handleUnauthorized(path, opts, () =>
      request<T>(path, {
        ...opts,
        token: getAdminToken(),
        _retried: true,
      }),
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
  const domain = getStoreDomainHeader();
  const headers: Record<string, string> = {
    ...(domain
      ? { 'x-store-domain': domain }
      : { 'x-store-slug': getStoreSlug() }),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${getApiUrl()}${path}`, {
    method: 'POST',
    headers,
    body: formData,
    cache: 'no-store',
  });

  if (res.status === 401 && token) {
    return handleUnauthorized(
      path,
      { token, _retried: retried },
      () => uploadFormData<T>(path, formData, getAdminToken(), true),
    );
  }

  const contentType = res.headers.get('content-type') ?? '';
  let json: ApiEnvelope<T> | null = null;

  if (contentType.includes('application/json')) {
    try {
      json = (await res.json()) as ApiEnvelope<T>;
    } catch {
      // ignore
    }
  } else {
    const text = await res.text().catch(() => '');
    throw new ApiError(
      res.status,
      `Upload failed (${res.status}). ${text.slice(0, 80)}`,
    );
  }

  return parseEnvelope(res, json);
}

export const api = {
  get: <T>(path: string, token?: string | null, shopAuth = false) =>
    request<T>(path, { token, shopAuth }),
  post: <T>(path: string, body?: unknown, token?: string | null, shopAuth = false) =>
    request<T>(path, { method: 'POST', body, token, shopAuth }),
  put: <T>(path: string, body?: unknown, token?: string | null, shopAuth = false) =>
    request<T>(path, { method: 'PUT', body, token, shopAuth }),
  patch: <T>(path: string, body?: unknown, token?: string | null, shopAuth = false) =>
    request<T>(path, { method: 'PATCH', body, token, shopAuth }),
  delete: <T>(path: string, token?: string | null, shopAuth = false) =>
    request<T>(path, { method: 'DELETE', token, shopAuth }),
  upload: <T>(path: string, formData: FormData, token?: string | null) =>
    uploadFormData<T>(path, formData, token),
};

export { API_URL, STORE_SLUG };
