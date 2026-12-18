/** Industry-wide cafe desk host when a tenant is bound to this domain in cafe_settings.custom_domain. */
export const CAFE_INDUSTRY_DEFAULT_DOMAIN = 'cafe.amoghnya.in';

const PLATFORM_CAFE_SLUG_HOST_RE = /^([a-z0-9][a-z0-9-]*)\.gumasta\.amoghnya\.in$/i;

export function normalizeRequestHost(raw?: string | null): string {
  return (raw ?? '').split(',')[0].split(':')[0].trim().toLowerCase().replace(/^www\./, '');
}

export function slugFromGumastaSubdomain(host: string): string | null {
  const m = host.match(PLATFORM_CAFE_SLUG_HOST_RE);
  if (!m) return null;
  const slug = m[1].toLowerCase();
  if (['api', 'www', 'gumasta'].includes(slug)) return null;
  return slug;
}

export function cafeCanonicalPublicOrigin(settings: {
  slug: string;
  customDomain?: string | null;
}): string {
  const domain = settings.customDomain?.trim().toLowerCase();
  if (domain) return `https://${domain.replace(/^https?:\/\//, '').split('/')[0]}`;
  return `https://${settings.slug}.gumasta.amoghnya.in`;
}

/** If the browser host should 301 to the tenant's canonical public host (custom domain or industry default). */
export function shouldRedirectHostToCanonical(
  requestHost: string,
  settings: { slug: string; customDomain?: string | null },
): string | null {
  const host = normalizeRequestHost(requestHost);
  const slugOnPlatform = slugFromGumastaSubdomain(host);
  if (!slugOnPlatform || slugOnPlatform !== settings.slug.toLowerCase()) {
    return null;
  }
  const canon = cafeCanonicalPublicOrigin(settings).replace(/^https:\/\//, '').toLowerCase();
  if (host === canon) return null;
  return `https://${canon}`;
}
