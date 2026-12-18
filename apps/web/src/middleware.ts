import { NextRequest, NextResponse } from 'next/server';

const PLATFORM_UI_HOST = 'gumasta.amoghnya.in';

/**
 * White-label host routing comes from the API (master.host_routes + manufacture.settings.custom_domain).
 * Add/change client domains in the DB — no web redeploy needed.
 */
type HostRoutingConfig = {
  redirects: Record<string, string>;
  homePaths: Record<string, string>;
  mfgHosts: string[];
};

const HOST_ROUTING_TTL_MS = 60_000;
const HOST_ROUTING_TIMEOUT_MS = 1_500;
const EMPTY_ROUTING: HostRoutingConfig = { redirects: {}, homePaths: {}, mfgHosts: [] };
let hostRoutingCache: { at: number; value: HostRoutingConfig } | null = null;

async function getHostRouting(): Promise<HostRoutingConfig> {
  if (hostRoutingCache && Date.now() - hostRoutingCache.at < HOST_ROUTING_TTL_MS) {
    return hostRoutingCache.value;
  }
  const apiBase =
    process.env.API_PROXY_TARGET ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://127.0.0.1:3000';
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), HOST_ROUTING_TIMEOUT_MS);
  try {
    const res = await fetch(`${apiBase.replace(/\/$/, '')}/api/v1/host-routing/config`, {
      signal: ctrl.signal,
      cache: 'no-store',
    });
    if (!res.ok) throw new Error(`host-routing ${res.status}`);
    const json = (await res.json()) as { data?: Partial<HostRoutingConfig> };
    const d = json.data ?? {};
    const value: HostRoutingConfig = {
      redirects: d.redirects ?? {},
      homePaths: d.homePaths ?? {},
      mfgHosts: d.mfgHosts ?? [],
    };
    hostRoutingCache = { at: Date.now(), value };
    return value;
  } catch {
    // API unreachable: keep serving the last good config (stale) and retry after TTL.
    const stale = hostRoutingCache?.value ?? EMPTY_ROUTING;
    hostRoutingCache = { at: Date.now(), value: stale };
    return stale;
  } finally {
    clearTimeout(timer);
  }
}

function manufacturingHosts(routing: HostRoutingConfig): Set<string> {
  const extra =
    process.env.MFG_WHITELABEL_HOSTS?.split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean) ?? [];
  return new Set([...routing.mfgHosts, ...extra]);
}

function isManufacturingHost(host: string, routing: HostRoutingConfig): boolean {
  const hosts = manufacturingHosts(routing);
  return hosts.has(host) || hosts.has(host.replace(/^www\./, ''));
}

function isTenantShopHost(host: string, routing: HostRoutingConfig): boolean {
  if (!host || host === PLATFORM_UI_HOST || isManufacturingHost(host, routing) || host === 'localhost' || host === '127.0.0.1') {
    return false;
  }
  if (host === 'api.gumasta.amoghnya.in' || host.startsWith('api.')) return false;
  return true;
}

/** Paths allowed on the manufacturing-only host (everything else → ERP login). */
function isManufacturingAllowedPath(pathname: string): boolean {
  return (
    pathname.startsWith('/manufacturing') ||
    pathname.startsWith('/m/manufacturing') ||
    pathname.startsWith('/branch-manager') ||
    pathname.startsWith('/_next') ||
    pathname.startsWith('/icon') ||
    pathname === '/favicon.ico' ||
    pathname === '/robots.txt' ||
    pathname === '/sitemap.xml'
  );
}

const CAFE_SLUG_HOST_RE = /^([a-z0-9][a-z0-9-]*)\.gumasta\.amoghnya\.in$/i;

async function cafeSlugToCanonicalRedirect(req: NextRequest): Promise<NextResponse | null> {
  const host = req.headers.get('host')?.split(':')[0]?.toLowerCase() ?? '';
  const m = host.match(CAFE_SLUG_HOST_RE);
  if (!m) return null;
  const slug = m[1].toLowerCase();
  if (['api', 'www', 'gumasta'].includes(slug)) return null;
  const { pathname, search } = req.nextUrl;
  if (!pathname.startsWith('/cafe') && pathname !== '/') return null;

  try {
    const api = new URL(req.nextUrl.origin);
    api.pathname = '/api/v1/cafe/public/canonical-redirect';
    api.searchParams.set('path', `${pathname}${search}`);
    const res = await fetch(api, {
      headers: { 'x-forwarded-host': host },
      next: { revalidate: 300 },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: { redirectUrl?: string | null }; redirectUrl?: string | null };
    const redirectUrl = json.data?.redirectUrl ?? json.redirectUrl;
    if (redirectUrl) return NextResponse.redirect(redirectUrl, 301);
  } catch {
    return null;
  }
  return null;
}

/**
 * Platform host (gumasta.amoghnya.in) → SaaS landing + portal login.
 * Tenant custom domains → shop / booking / workspace public pages.
 */
export async function middleware(req: NextRequest) {
  const host = req.headers.get('host')?.split(':')[0]?.toLowerCase() ?? '';
  const { pathname } = req.nextUrl;

  const isLocal = !host || host === 'localhost' || host === '127.0.0.1';
  const routing = isLocal ? EMPTY_ROUTING : await getHostRouting();

  // www → apex and legacy/demo domains → canonical custom domain (301)
  const apex = routing.redirects[host];
  if (apex) {
    const url = req.nextUrl.clone();
    url.protocol = 'https';
    url.hostname = apex;
    url.port = '';
    return NextResponse.redirect(url, 301);
  }

  if (host === PLATFORM_UI_HOST && pathname === '/') {
    const url = req.nextUrl.clone();
    url.pathname = '/platform';
    return NextResponse.rewrite(url);
  }

  // Manufacturing-only white-label hosts (ERP only, no storefront)
  if (isManufacturingHost(host, routing)) {
    if (pathname === '/') {
      const url = req.nextUrl.clone();
      url.pathname = '/manufacturing/login';
      return NextResponse.redirect(url, 302);
    }
    if (!isManufacturingAllowedPath(pathname)) {
      const url = req.nextUrl.clone();
      url.pathname = '/manufacturing/login';
      return NextResponse.redirect(url, 302);
    }
  }

  const cafeRedirect = await cafeSlugToCanonicalRedirect(req);
  if (cafeRedirect) return cafeRedirect;

  const demoHome = routing.homePaths[host];
  if (demoHome && pathname === '/') {
    const url = req.nextUrl.clone();
    url.pathname = demoHome;
    return NextResponse.redirect(url, 301);
  }

  if (pathname === '/favicon.ico' && isTenantShopHost(host, routing)) {
    const url = req.nextUrl.clone();
    url.pathname = '/icon';
    return NextResponse.rewrite(url);
  }

  const mfgDeskSurface =
    isManufacturingHost(host, routing) ||
    pathname.startsWith('/manufacturing') ||
    pathname.startsWith('/m/manufacturing') ||
    pathname.startsWith('/branch-manager');

  if (mfgDeskSurface) {
    const requestHeaders = new Headers(req.headers);
    requestHeaders.set('x-gumasta-surface', 'mfg-desk');
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/favicon.ico', '/((?!_next/static|_next/image|.*\\..*).*)'],
};
