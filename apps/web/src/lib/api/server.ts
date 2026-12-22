import { headers } from 'next/headers';
import type { StoreProduct, StoreConfig } from './types';
import {
  PLATFORM_API_HOST,
  PLATFORM_TENANT_SUFFIX,
  PLATFORM_UI_HOST,
} from './config';
import { themeIdForStore } from '@/lib/store-theme';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000';
const BAKED_STORE_SLUG = process.env.NEXT_PUBLIC_STORE_SLUG ?? 'drytuch';
/** Fallback only — prefer resolveSiteUrl() from the request Host. */
const BAKED_SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3100';

export { API_URL };
/** @deprecated Use resolveSiteUrl() for multi-tenant SSR */
export const SITE_URL = BAKED_SITE_URL;
export const STORE_SLUG = BAKED_STORE_SLUG;

type Envelope<T> = { success?: boolean; data?: T } & T;

export type PublicStoreConfig = {
  name: string;
  slug?: string;
  domain: string | null;
  logoUrl: string | null;
  faviconUrl?: string | null;
  primaryColor?: string | null;
  secondaryColor?: string | null;
  brandName?: string | null;
  metaTitle?: string | null;
  metaDescription?: string | null;
  googleClientId?: string | null;
  googleAuthEnabled?: boolean;
  socialLinks?: Record<string, string>;
  supportEmail?: string | null;
  supportPhone?: string | null;
};

/** Browser tab / PWA icon — favicon upload only (not storefront logo). */
export function tenantFaviconUrl(store: PublicStoreConfig | null | undefined): string | null {
  const fav = store?.faviconUrl?.trim();
  return fav || null;
}

/** @deprecated Use tenantFaviconUrl for icons; logo stays on OG/card only. */
export function tenantIconUrl(store: PublicStoreConfig | null | undefined): string | null {
  return tenantFaviconUrl(store);
}

/** Absolute URL for metadata / OG (custom domains need full paths for /uploads). */
export async function absoluteTenantIconUrl(
  store: PublicStoreConfig | null | undefined,
): Promise<string> {
  const raw = tenantFaviconUrl(store);
  const siteUrl = (await resolveSiteUrl(store)).replace(/\/$/, '');
  if (!raw) {
    const brand = tenantBrandLabel(store);
    const theme = themeIdForStore(store);
    const bg =
      theme === 'home-decor'
        ? '#F2EEE8'
        : theme === 'farm-mill'
          ? '#F7F3EB'
          : '#f3efe6';
    const fg = store?.primaryColor?.trim() || '#2C2420';
    return tenantLetterIconDataUrl(brand, fg, bg);
  }
  if (raw.startsWith('data:') || raw.startsWith('http://') || raw.startsWith('https://')) {
    return raw;
  }
  if (raw.startsWith('/')) return `${siteUrl}${raw}`;
  return `${siteUrl}/${raw}`;
}

/** SVG letter mark so shops without uploads never inherit Gumasta icons. */
export function tenantLetterIconDataUrl(
  brand: string,
  bg = '#2C2420',
  fg = '#F2EEE8',
): string {
  const letter = (brand.trim()[0] || 'S').toUpperCase();
  const safeBg = /^#[0-9A-Fa-f]{3,8}$/.test(bg) ? bg : '#2C2420';
  const safeFg = /^#[0-9A-Fa-f]{3,8}$/.test(fg) ? fg : '#F2EEE8';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${safeBg}"/><text x="32" y="44" text-anchor="middle" font-family="Georgia,serif" font-size="34" font-weight="600" fill="${safeFg}">${letter}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/** Incoming shop Host (without port). */
export async function resolveRequestHost(): Promise<string> {
  const h = await headers();
  return (
    h.get('x-forwarded-host') ||
    h.get('host') ||
    ''
  )
    .split(',')[0]
    ?.trim()
    .toLowerCase()
    .replace(/:\d+$/, '') || '';
}

/**
 * Canonical site origin for this request (Nish Crafts ≠ DryTuch).
 * Prefer custom domain / tenant host over baked NEXT_PUBLIC_SITE_URL.
 */
export async function resolveSiteUrl(
  store?: { domain?: string | null } | null,
): Promise<string> {
  if (store?.domain) {
    return `https://${store.domain.replace(/^https?:\/\//, '').split('/')[0]}`;
  }
  const host = await resolveRequestHost();
  if (
    host &&
    host !== PLATFORM_UI_HOST &&
    host !== PLATFORM_API_HOST &&
    host !== 'localhost' &&
    host !== '127.0.0.1'
  ) {
    return `https://${host}`;
  }
  return BAKED_SITE_URL.replace(/\/$/, '');
}

/** Resolve tenant headers from the incoming shop Host (multi-tenant SSR). */
export async function getStoreRequestHeaders(): Promise<Record<string, string>> {
  const host = await resolveRequestHost();

  const out: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (!host || host === PLATFORM_UI_HOST || host === PLATFORM_API_HOST) {
    out['x-store-slug'] = BAKED_STORE_SLUG;
    return out;
  }

  if (host.endsWith(PLATFORM_TENANT_SUFFIX)) {
    const slug = host.slice(0, -PLATFORM_TENANT_SUFFIX.length);
    if (slug && !['api', 'www'].includes(slug)) {
      out['x-store-slug'] = slug;
      return out;
    }
  }

  if (host === 'localhost' || host === '127.0.0.1') {
    out['x-store-slug'] = BAKED_STORE_SLUG;
    return out;
  }

  // Custom domain tenants (nishcrafts.amoghnya.in, drytuch.com, …)
  out['x-store-domain'] = host;
  return out;
}

export type PublicWorkspaceConfig = {
  propertyName?: string;
  slug?: string;
  tagline?: string | null;
  description?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  customDomain?: string | null;
  logoUrl?: string | null;
  faviconUrl?: string | null;
  primaryColor?: string | null;
  accentColor?: string | null;
  galleryImages?: string[];
  metaPixelId?: string | null;
  googleAdsId?: string | null;
  vacantAdsEnabled?: boolean;
  vacantUnits?: Array<Record<string, unknown>>;
};

/** Resolve tenant headers from incoming Host for workspace rent sites. */
export async function getWorkspaceRequestHeaders(): Promise<Record<string, string>> {
  const host = await resolveRequestHost();
  const out: Record<string, string> = { 'Content-Type': 'application/json' };

  if (!host || host === PLATFORM_UI_HOST || host === PLATFORM_API_HOST) {
    return out;
  }
  if (host === 'localhost' || host === '127.0.0.1') {
    return out;
  }

  out['x-workspace-domain'] = host;
  return out;
}

async function fetchWorkspacePublicConfigFromApi(
  slug?: string,
): Promise<PublicWorkspaceConfig | null> {
  const headers = await getWorkspaceRequestHeaders();
  const qs = slug ? `?slug=${encodeURIComponent(slug)}` : '';
  const res = await fetch(`${API_URL}/api/v1/workspace/public/config${qs}`, {
    headers,
    next: { revalidate: 60 },
  });
  if (!res.ok) return null;
  const json = (await res.json()) as Envelope<PublicWorkspaceConfig>;
  return (json.data ?? json) as PublicWorkspaceConfig;
}

export async function fetchWorkspacePublicConfig(): Promise<PublicWorkspaceConfig | null> {
  try {
    return await fetchWorkspacePublicConfigFromApi();
  } catch {
    return null;
  }
}

export async function fetchWorkspacePublicConfigBySlug(
  slug: string,
): Promise<PublicWorkspaceConfig | null> {
  try {
    return await fetchWorkspacePublicConfigFromApi(slug);
  } catch {
    return null;
  }
}

/** Canonical origin for workspace rent sites (custom domain from settings). */
export async function resolveWorkspaceSiteUrl(
  ws?: { customDomain?: string | null } | null,
): Promise<string> {
  const domain = ws?.customDomain?.trim();
  if (domain) {
    return `https://${domain.replace(/^https?:\/\//, '').split('/')[0]}`;
  }
  return resolveSiteUrl();
}

const WORKSPACE_RENT_HOSTS = new Set([
  'daxinspace.com',
  'housefirst.in',
  'rentworkspace.amoghnya.in',
]);

/** True when the incoming Host is a workspace rent tenant (e.g. daxinspace.com). */
export async function isWorkspaceRentHost(): Promise<boolean> {
  const host = await resolveRequestHost();
  if (WORKSPACE_RENT_HOSTS.has(host)) return true;
  if (!host || host === PLATFORM_UI_HOST || host === PLATFORM_API_HOST) return false;
  if (host === 'localhost' || host === '127.0.0.1') return false;
  if (host.endsWith(PLATFORM_TENANT_SUFFIX)) return false;
  const ws = await fetchWorkspacePublicConfig();
  return Boolean(ws?.slug);
}

export function workspaceIconUrl(ws: PublicWorkspaceConfig | null | undefined): string | null {
  const fav = ws?.faviconUrl?.trim();
  if (fav) return fav;
  const logo = ws?.logoUrl?.trim();
  if (logo) return logo;
  return null;
}

/** Absolute favicon/logo URL for workspace rent sites (metadata, OG). */
export async function absoluteWorkspaceIconUrl(
  ws: PublicWorkspaceConfig | null | undefined,
): Promise<string> {
  const raw = workspaceIconUrl(ws);
  const siteUrl = (await resolveSiteUrl()).replace(/\/$/, '');
  const brand = (ws?.propertyName || 'Workspace').trim() || 'Workspace';
  if (!raw) {
    const fg = ws?.primaryColor?.trim() || '#F2EEE8';
    return tenantLetterIconDataUrl(brand, fg, '#0F172A');
  }
  if (raw.startsWith('data:') || raw.startsWith('http://') || raw.startsWith('https://')) {
    return raw;
  }
  if (raw.startsWith('/')) return `${siteUrl}${raw}`;
  return `${siteUrl}/${raw}`;
}

async function serverGet<T>(path: string): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    headers: await getStoreRequestHeaders(),
    next: { revalidate: 60 },
  });
  if (!res.ok) throw new Error(`API ${res.status}`);
  const json = (await res.json()) as Envelope<T>;
  return (json.data ?? json) as T;
}

export async function fetchProductBySlug(slug: string) {
  return serverGet<{
    product: StoreProduct;
    variants?: StoreProduct[];
    related: StoreProduct[];
  }>(`/api/products/${encodeURIComponent(slug)}`);
}

export async function fetchStoreConfig(): Promise<PublicStoreConfig> {
  const data = await serverGet<{
    store?: PublicStoreConfig & Record<string, unknown>;
    name?: string;
    domain?: string | null;
    logoUrl?: string | null;
  }>('/api/store/config');
  let config: PublicStoreConfig;
  if (data.store) {
    const s = data.store;
    config = {
      name: s.name,
      slug: (s.slug as string | undefined) ?? undefined,
      domain: (s.domain as string | null) ?? null,
      logoUrl: (s.logoUrl as string | null) ?? null,
      faviconUrl: (s.faviconUrl as string | null) ?? null,
      primaryColor: (s.primaryColor as string | null) ?? null,
      secondaryColor: (s.secondaryColor as string | null) ?? null,
      brandName: (s.brandName as string | null) ?? s.name,
      metaTitle: (s.metaTitle as string | null) ?? null,
      metaDescription: (s.metaDescription as string | null) ?? null,
      googleClientId: (s.googleClientId as string | null) ?? null,
      googleAuthEnabled: Boolean(s.googleAuthEnabled),
      socialLinks: (s.socialLinks as Record<string, string>) ?? {},
    };
  } else {
    config = {
      name: data.name || 'Store',
      domain: data.domain ?? null,
      logoUrl: data.logoUrl ?? null,
      faviconUrl: (data as { faviconUrl?: string | null }).faviconUrl ?? null,
      brandName: data.name || 'Store',
    };
  }

  const host = await resolveRequestHost();
  const storeDomain = config.domain?.toLowerCase().replace(/^www\./, '');
  const reqHost = host.replace(/^www\./, '');
  if (
    reqHost &&
    reqHost !== PLATFORM_UI_HOST &&
    reqHost !== PLATFORM_API_HOST &&
    reqHost !== 'localhost' &&
    reqHost !== '127.0.0.1' &&
    storeDomain &&
    storeDomain !== reqHost
  ) {
    throw new Error(`No store for host ${host}`);
  }

  return config;
}

/** Full shop config for react-query hydration (matches storeApi.config). */
export async function fetchStoreConfigForClient(): Promise<StoreConfig | null> {
  try {
    const data = await serverGet<{ store?: StoreConfig }>('/api/store/config');
    return data.store ?? null;
  } catch {
    return null;
  }
}

/** Prefer store brand; rewrite stale “DryTuch” SEO copied onto other tenants. */
export function tenantBrandLabel(store: PublicStoreConfig | null | undefined) {
  return (store?.brandName || store?.name || 'Store').trim() || 'Store';
}

export function sanitizeTenantSeoText(
  text: string | null | undefined,
  brand: string,
): string {
  if (!text) return '';
  const b = brand.trim();
  if (!b) return text;
  // If this tenant is not DryTuch, never leave DryTuch in share titles/descriptions
  if (!/drytuch/i.test(b)) {
    return text.replace(/\bDryTuch\b/gi, b).replace(/\bdrytuch\b/gi, b.toLowerCase());
  }
  return text;
}

export async function fetchAllProductSlugs() {
  const data = await serverGet<{
    products: Array<{ slug: string; updatedAt?: string }>;
    pagination: { totalPages: number };
  }>('/api/products?limit=100');
  return data.products ?? [];
}

/** Lowest price among in-stock products, for "from ₹…" in page titles. Null if none. */
export async function fetchLowestInStockPrice(): Promise<number | null> {
  const data = await serverGet<{ products: Array<{ price: number | string; stock: number }> }>(
    '/api/products?limit=100',
  );
  const prices = (data.products ?? [])
    .filter((p) => p.stock > 0 && Number(p.price) > 0)
    .map((p) => Number(p.price));
  return prices.length ? Math.min(...prices) : null;
}
