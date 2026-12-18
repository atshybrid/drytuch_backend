import { getApiUrl } from '@/lib/api/config';

export type CafeLoginBrand = {
  tenantId?: string | null;
  cafeName: string;
  businessName?: string;
  logoUrl?: string | null;
  tagline?: string | null;
  accent?: string;
  canonicalOrigin?: string;
};

const BRAND_KEY = 'gumasta_cafe_login_brand';

export function readStoredCafeLoginBrand(): CafeLoginBrand | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(BRAND_KEY);
    return raw ? (JSON.parse(raw) as CafeLoginBrand) : null;
  } catch {
    return null;
  }
}

export async function hydrateCafeLoginScope(): Promise<CafeLoginBrand> {
  const fallback: CafeLoginBrand = { cafeName: 'Cafe desk' };
  if (typeof window === 'undefined') return fallback;
  try {
    const res = await fetch(`${getApiUrl().replace(/\/$/, '')}/api/v1/cafe/public/login-scope`, {
      credentials: 'include',
      cache: 'no-store',
    });
    if (!res.ok) return readStoredCafeLoginBrand() ?? fallback;
    const json = (await res.json()) as { data?: Record<string, unknown> };
    const d = json.data ?? (json as Record<string, unknown>);
    const brand: CafeLoginBrand = {
      tenantId: (d.tenantId as string) ?? null,
      cafeName: String(d.cafeName ?? d.businessName ?? 'Cafe'),
      businessName: d.businessName as string | undefined,
      logoUrl: (d.logoUrl as string) ?? null,
      tagline: (d.tagline as string) ?? null,
      accent: (d.primaryColor as string) ?? '#d97706',
      canonicalOrigin: d.canonicalOrigin as string | undefined,
    };
    sessionStorage.setItem(BRAND_KEY, JSON.stringify(brand));

    const canon = brand.canonicalOrigin?.replace(/\/$/, '');
    const here = `${window.location.protocol}//${window.location.host}`;
    if (canon && canon !== here && window.location.pathname.startsWith('/cafe')) {
      window.location.replace(`${canon}${window.location.pathname}${window.location.search}`);
    }

    return brand;
  } catch {
    return readStoredCafeLoginBrand() ?? fallback;
  }
}
