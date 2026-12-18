/** Gumasta platform hosts (Coolify / Traefik). */
export const PLATFORM_UI_HOST = 'gumasta.amoghnya.in';
export const PLATFORM_API_HOST = 'api.gumasta.amoghnya.in';
export const PLATFORM_TENANT_SUFFIX = '.gumasta.amoghnya.in';
/** Dedicated manufacturing ERP host (Vedic Hivery / Co Foods). */
export const MANUFACTURING_UI_HOST = 'cofoods.amoghnya.in';
/** Default cafe industry desk (tenant bound via cafe_settings.custom_domain). */
export const CAFE_INDUSTRY_DEFAULT_HOST = 'cafe.amoghnya.in';

/** Vedic Hivery / Cofoods manufacturing tenant (cofoods.amoghnya.in login scope). */
export const MANUFACTURING_TENANT_ID =
  process.env.NEXT_PUBLIC_MFG_TENANT_ID?.trim() || '2ee13a0d-1512-4498-abc1-c98ce1c9e76c';

/** Optional tenant scope for manufacturing/login (cofoods host only). Industry is fixed server-side. */
export function getManufacturingLoginBody(): { tenantId?: string } {
  if (typeof window === 'undefined') return {};
  const host = window.location.hostname.toLowerCase();
  if (host === MANUFACTURING_UI_HOST) {
    return { tenantId: MANUFACTURING_TENANT_ID };
  }
  const cached = sessionStorage.getItem(MFG_LOGIN_TENANT_KEY);
  if (cached) return { tenantId: cached };
  return {};
}

/** Cached manufacturing login branding (public login-scope). */
export type MfgLoginBrand = {
  tenantId?: string | null;
  displayName: string;
  logoUrl?: string | null;
  tagline?: string | null;
  accent: string;
  loginBackgroundUrl?: string | null;
  loginBackgroundFade?: number | null;
};

const MFG_LOGIN_TENANT_KEY = 'gumasta_mfg_login_tenant_id';
export const MFG_LOGIN_BRAND_KEY = 'gumasta_mfg_login_brand';

export function readStoredMfgLoginBrand(): MfgLoginBrand | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(MFG_LOGIN_BRAND_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as MfgLoginBrand;
  } catch {
    return null;
  }
}

function defaultMfgLoginBrand(): MfgLoginBrand {
  if (typeof window === 'undefined') {
    return { displayName: 'Manufacturing', accent: '#047857' };
  }
  const host = window.location.hostname.toLowerCase();
  if (host === MANUFACTURING_UI_HOST) {
    return { displayName: 'Vedic Hivery', accent: '#047857' };
  }
  return { displayName: getTenantDisplayName(), accent: '#2F6B47' };
}

/** Resolve tenant + branding for manufacturing login (all ERP hosts). */
export async function hydrateManufacturingLoginScope(apiBase: string): Promise<MfgLoginBrand> {
  const fallback = defaultMfgLoginBrand();
  if (typeof window === 'undefined') return fallback;
  try {
    const res = await fetch(`${apiBase.replace(/\/$/, '')}/api/v1/manufacturing/public/login-scope`, {
      credentials: 'include',
    });
    if (!res.ok) return fallback;
    const json = (await res.json()) as {
      data?: {
        tenantId?: string | null;
        businessName?: string | null;
        legalName?: string | null;
        logoUrl?: string | null;
        tagline?: string | null;
        primaryColor?: string | null;
        loginBackgroundUrl?: string | null;
        loginBackgroundFade?: number | null;
      };
      tenantId?: string | null;
      businessName?: string | null;
      legalName?: string | null;
      logoUrl?: string | null;
      tagline?: string | null;
      primaryColor?: string | null;
      loginBackgroundUrl?: string | null;
      loginBackgroundFade?: number | null;
    };
    const data = json.data ?? json;
    const displayName =
      data.businessName?.trim() ||
      (data as { legalName?: string | null }).legalName?.trim() ||
      fallback.displayName;
    const brand: MfgLoginBrand = {
      tenantId: data.tenantId ?? null,
      displayName: displayName.slice(0, 120),
      logoUrl: data.logoUrl ?? null,
      tagline: data.tagline ?? null,
      accent: data.primaryColor?.trim()?.slice(0, 20) || fallback.accent,
      loginBackgroundUrl: data.loginBackgroundUrl ?? null,
      loginBackgroundFade:
        typeof data.loginBackgroundFade === 'number' && Number.isFinite(data.loginBackgroundFade)
          ? Math.min(100, Math.max(0, Math.round(data.loginBackgroundFade)))
          : null,
    };
    if (data.tenantId) sessionStorage.setItem(MFG_LOGIN_TENANT_KEY, data.tenantId);
    sessionStorage.setItem(MFG_LOGIN_BRAND_KEY, JSON.stringify(brand));
    return brand;
  } catch {
    return readStoredMfgLoginBrand() ?? fallback;
  }
}

const BAKED_API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000';
const BAKED_STORE_SLUG = process.env.NEXT_PUBLIC_STORE_SLUG ?? 'drytuch';

/** Session override when admin logs in on platform host (not tenant subdomain). */
const ADMIN_STORE_SLUG_KEY = 'gumasta_admin_store_slug';
const ADMIN_STORE_NAME_KEY = 'gumasta_admin_store_name';
const ADMIN_ROLES_KEY = 'gumasta_admin_roles';

/**
 * Browser: platform UI / tenant product hosts → dedicated API.
 * Tenant custom domains (e.g. drytuch.com) → same-origin (Traefik path → API).
 * SSR / Node: baked NEXT_PUBLIC_API_URL (api.gumasta.amoghnya.in in prod).
 */
export function getApiUrl(): string {
  if (typeof window === 'undefined') return BAKED_API_URL;

  const host = window.location.hostname.toLowerCase();
  if (host === PLATFORM_UI_HOST || host.endsWith(PLATFORM_TENANT_SUFFIX)) {
    return `https://${PLATFORM_API_HOST}`;
  }
  if (host === MANUFACTURING_UI_HOST || host === CAFE_INDUSTRY_DEFAULT_HOST) {
    return window.location.origin;
  }
  if (host !== 'localhost' && host !== '127.0.0.1') {
    // Custom domain: Traefik proxies /api on same host over HTTPS.
    return window.location.origin;
  }
  // Local dev: same-origin → Next.js rewrite → Nest on API_PROXY_TARGET (:3000)
  return window.location.origin;
}

export type TenantProduct = 'admin' | 'salon' | 'workspace' | 'cafe' | 'manufacturing' | 'growth';

const PRODUCT_LOGIN_PATH: Record<TenantProduct, string> = {
  admin: '/admin/login',
  salon: '/salon/login',
  workspace: '/workspace/login',
  cafe: '/cafe/login',
  manufacturing: '/manufacturing/login',
  growth: '/growth/login',
};

/** True when the browser is on a tenant's own domain (not Gumasta platform / slug subdomain). */
export function hasTenantCustomDomain(host?: string): boolean {
  const h = (host ?? (typeof window !== 'undefined' ? window.location.hostname : '')).toLowerCase();
  if (!h || h === PLATFORM_UI_HOST || h === PLATFORM_API_HOST || h === MANUFACTURING_UI_HOST) return false;
  if (h === 'localhost' || h === '127.0.0.1') return false;
  if (h.endsWith(PLATFORM_TENANT_SUFFIX)) return false;
  return true;
}

/** Show tenant desk login (manufacturing/salon/etc.) without redirecting to /platform. */
export function canShowTenantProductLogin(host?: string): boolean {
  const h = (host ?? (typeof window !== 'undefined' ? window.location.hostname : '')).toLowerCase();
  if (!h) return false;
  if (h === MANUFACTURING_UI_HOST || h === CAFE_INDUSTRY_DEFAULT_HOST) return true;
  if (hasTenantCustomDomain(h)) return true;
  if (h === PLATFORM_UI_HOST) return true;
  if (h === 'localhost' || h === '127.0.0.1') return true;
  if (h.endsWith(PLATFORM_TENANT_SUFFIX)) return true;
  return false;
}

export function inferTenantProductFromPath(pathname?: string): TenantProduct {
  const p = pathname ?? (typeof window !== 'undefined' ? window.location.pathname : '');
  if (p.startsWith('/salon') || p.startsWith('/book')) return 'salon';
  if (p.startsWith('/workspace') || p.startsWith('/rent')) return 'workspace';
  if (p.startsWith('/cafe')) return 'cafe';
  if (p.startsWith('/manufacturing')) return 'manufacturing';
  if (p.startsWith('/growth')) return 'growth';
  return 'admin';
}

export function inferTenantProductFromHost(host?: string): TenantProduct | null {
  const h = (host ?? (typeof window !== 'undefined' ? window.location.hostname : '')).toLowerCase();
  if (h === MANUFACTURING_UI_HOST) return 'manufacturing';
  if (h === CAFE_INDUSTRY_DEFAULT_HOST) return 'cafe';
  const extras =
    process.env.NEXT_PUBLIC_MFG_WHITELABEL_HOSTS?.split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean) ?? [];
  if (extras.includes(h) || extras.includes(h.replace(/^www\./, ''))) return 'manufacturing';
  return null;
}

/** Local login page for a product (custom domain only). */
export function getTenantLoginUrl(product?: TenantProduct): string {
  const resolved =
    product ??
    inferTenantProductFromHost() ??
    inferTenantProductFromPath();
  return PRODUCT_LOGIN_PATH[resolved];
}

/**
 * Sign-in URL for the current host:
 * - custom domain → tenant product login page
 * - platform / slug subdomain → Gumasta portal
 */
export function getPortalLoginUrl(product?: TenantProduct): string {
  if (typeof window === 'undefined') return '/platform#sign-in';

  if (hasTenantCustomDomain()) {
    return getTenantLoginUrl(product ?? inferTenantProductFromHost() ?? undefined);
  }

  const host = window.location.hostname.toLowerCase();
  const hostProduct = inferTenantProductFromHost(host);
  if (hostProduct) {
    return getTenantLoginUrl(product ?? hostProduct);
  }

  if (host === PLATFORM_UI_HOST || host === 'localhost' || host === '127.0.0.1') {
    if (product && canShowTenantProductLogin(host)) {
      return getTenantLoginUrl(product);
    }
    return '/platform#sign-in';
  }
  if (host.endsWith(PLATFORM_TENANT_SUFFIX)) {
    return '/platform#sign-in';
  }
  return `https://${PLATFORM_UI_HOST}/platform#sign-in`;
}

/** Display name on custom-domain login screens. */
export function getTenantDisplayName(): string {
  if (typeof window === 'undefined') return 'Your business';
  const host = window.location.hostname.toLowerCase();
  if (host === 'localhost' || host === '127.0.0.1') return 'Local dev';
  return host.replace(/^www\./, '');
}

export function setAdminStoreContext(opts: {
  storeSlug?: string | null;
  storeName?: string | null;
  roles?: Array<{ code?: string } | string> | null;
}) {
  if (typeof window === 'undefined') return;
  if (opts.storeSlug) {
    localStorage.setItem(ADMIN_STORE_SLUG_KEY, opts.storeSlug.toLowerCase());
  } else if (opts.storeSlug === null) {
    localStorage.removeItem(ADMIN_STORE_SLUG_KEY);
  }
  if (opts.storeName) {
    localStorage.setItem(ADMIN_STORE_NAME_KEY, opts.storeName);
  } else {
    localStorage.removeItem(ADMIN_STORE_NAME_KEY);
  }
  if (opts.roles?.length) {
    const codes = opts.roles.map((r) =>
      typeof r === 'string' ? r : String(r.code ?? ''),
    );
    localStorage.setItem(ADMIN_ROLES_KEY, JSON.stringify(codes.filter(Boolean)));
  } else if (opts.roles === null) {
    localStorage.removeItem(ADMIN_ROLES_KEY);
  }
}

export function getAdminRoles(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(ADMIN_ROLES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function clearAdminStoreContext() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(ADMIN_STORE_SLUG_KEY);
  localStorage.removeItem(ADMIN_STORE_NAME_KEY);
  localStorage.removeItem(ADMIN_ROLES_KEY);
}

export function getAdminStoreName(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(ADMIN_STORE_NAME_KEY);
}

/** After store login: prefer tenant product host so slug/host match the store. */
export function getStoreAdminWorkspaceUrl(opts: {
  storeSlug?: string | null;
  customDomain?: string | null;
}): string {
  const domain = opts.customDomain?.trim().toLowerCase();
  if (domain) {
    return `https://${domain}/admin`;
  }
  const slug = opts.storeSlug?.trim().toLowerCase();
  if (typeof window !== 'undefined') {
    const host = window.location.hostname.toLowerCase();
    if (slug && host !== 'localhost' && host !== '127.0.0.1') {
      return `https://${slug}${PLATFORM_TENANT_SUFFIX}/admin`;
    }
  }
  return '/admin';
}

/** Resolve store slug from `{slug}.gumasta.amoghnya.in`, admin session, else baked default. */
export function getStoreSlug(): string {
  if (typeof window === 'undefined') return BAKED_STORE_SLUG;

  const host = window.location.hostname.toLowerCase();
  if (host === MANUFACTURING_UI_HOST) return BAKED_STORE_SLUG;

  const match = host.match(/^([a-z0-9-]+)\.gumasta\.amoghnya\.in$/);
  if (match && !['api', 'www'].includes(match[1])) {
    return match[1];
  }

  const onLocalDev = host === 'localhost' || host === '127.0.0.1';
  if (onLocalDev) {
    // Shop on :3100 follows NEXT_PUBLIC_STORE_SLUG — not last /admin login (Nish vs HexBee).
    const path = window.location.pathname;
    if (path.startsWith('/admin') || path.startsWith('/workspace')) {
      const adminSlug = localStorage.getItem(ADMIN_STORE_SLUG_KEY);
      if (adminSlug) return adminSlug;
    }
    return BAKED_STORE_SLUG;
  }

  // Platform UI: use slug from last store-admin login (Nish Crafts vs DryTuch)
  if (host === PLATFORM_UI_HOST) {
    const adminSlug = localStorage.getItem(ADMIN_STORE_SLUG_KEY);
    if (adminSlug) return adminSlug;
  }

  return BAKED_STORE_SLUG;
}

/** Custom-domain tenants: send Host so API resolves StoreSettings.customDomain. */
export function getStoreDomainHeader(): string | undefined {
  if (typeof window === 'undefined') return undefined;

  const host = window.location.hostname.toLowerCase();
  if (
    host === PLATFORM_UI_HOST ||
    host === PLATFORM_API_HOST ||
    host === MANUFACTURING_UI_HOST ||
    host.endsWith(PLATFORM_TENANT_SUFFIX) ||
    host === 'localhost' ||
    host === '127.0.0.1'
  ) {
    return undefined;
  }
  return host;
}

/**
 * Base URL for `/uploads/...` assets.
 * Local dev: Nest on :3000 (Next does not proxy /uploads).
 * Prod custom domain: same-origin Traefik → API.
 */
export function getUploadsBaseUrl(): string {
  if (typeof window === 'undefined') {
    return BAKED_API_URL.replace(/\/$/, '');
  }
  const host = window.location.hostname.toLowerCase();
  const port = window.location.port;
  if (host === PLATFORM_UI_HOST || host.endsWith(PLATFORM_TENANT_SUFFIX)) {
    return `https://${PLATFORM_API_HOST}`;
  }
  // Next rewrites /uploads → Nest (next.config). Same origin on :3100 (localhost or LAN).
  if (port === '3100' || host === 'localhost' || host === '127.0.0.1') {
    return window.location.origin;
  }
  if (host === MANUFACTURING_UI_HOST || hasTenantCustomDomain(host)) {
    return window.location.origin;
  }
  return window.location.origin;
}

/** Resolve stored upload path to a loadable absolute URL. */
export function resolveUploadMediaUrl(path: string): string {
  if (!path?.trim()) return '';
  const trimmed = path.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const normalized = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  // Tenant custom domains proxy /uploads on the shop host — prefer relative on SSR too.
  if (normalized.startsWith('/uploads/')) {
    if (typeof window === 'undefined') return normalized;
    return `${getUploadsBaseUrl()}${normalized}`;
  }
  return `${getUploadsBaseUrl()}${normalized}`;
}

/** Face / HRM photos stored with API host — load via Next `/uploads` proxy on the current origin. */
export function normalizeUploadMediaUrl(path: string): string {
  const trimmed = path?.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const u = new URL(trimmed);
      const marker = '/uploads/';
      const idx = u.pathname.indexOf(marker);
      if (idx >= 0) {
        const uploadsPath = u.pathname.slice(idx);
        if (typeof window !== 'undefined') {
          return `${window.location.origin}${uploadsPath}`;
        }
        return uploadsPath;
      }
    } catch {
      return trimmed;
    }
    return trimmed;
  }
  return resolveUploadMediaUrl(trimmed);
}

/** Baked defaults (SSR / build-time). Prefer getApiUrl() / getStoreSlug() at runtime. */
export const API_URL = BAKED_API_URL;
export const STORE_SLUG = BAKED_STORE_SLUG;
