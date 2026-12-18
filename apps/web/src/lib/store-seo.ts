import type { Metadata } from 'next';
import {
  absoluteTenantIconUrl,
  resolveSiteUrl,
  tenantBrandLabel,
  type PublicStoreConfig,
} from '@/lib/api/server';

/** Cache-bust browser favicon when tenant uploads a new file. */
export function tenantFaviconVersion(store: PublicStoreConfig | null | undefined): string {
  const path = store?.faviconUrl?.trim() || '';
  const tail = path.split('/').filter(Boolean).pop() ?? '';
  return tail.replace(/\.[a-z0-9]+$/i, '').slice(0, 16) || 'default';
}

export function buildStorePageMetadata(
  store: PublicStoreConfig,
  siteUrl?: string,
): Metadata {
  const brand = tenantBrandLabel(store);
  const origin = siteUrl ?? `https://${store.domain?.replace(/^https?:\/\//, '').split('/')[0] || 'localhost'}`;
  const title = store.metaTitle?.trim() || brand;
  const description =
    store.metaDescription?.trim() || `Shop online at ${brand}.`;
  const ogImage = store.logoUrl?.trim() || undefined;
  const favVer = tenantFaviconVersion(store);

  return {
    title: {
      default: title,
      template: `%s · ${brand}`,
    },
    description,
    applicationName: brand,
    metadataBase: new URL(origin),
    alternates: { canonical: origin },
    openGraph: {
      siteName: brand,
      title,
      description,
      url: origin,
      type: 'website',
      locale: 'en_IN',
      ...(ogImage ? { images: [{ url: ogImage, alt: brand }] } : {}),
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      ...(ogImage ? { images: [ogImage] } : {}),
    },
    appleWebApp: {
      capable: true,
      statusBarStyle: 'black-translucent',
      title: brand,
    },
    icons: {
      icon: [{ url: `/icon?v=${favVer}` }],
      shortcut: [{ url: `/icon?v=${favVer}` }],
      apple: [{ url: `/apple-icon?v=${favVer}` }],
    },
  };
}

export async function buildStorePageMetadataAsync(
  store: PublicStoreConfig,
): Promise<Metadata> {
  const siteUrl = await resolveSiteUrl(store);
  const icon = await absoluteTenantIconUrl(store);
  const favVer = tenantFaviconVersion(store);
  const base = buildStorePageMetadata(store, siteUrl);
  return {
    ...base,
    icons: {
      icon: [{ url: icon, type: icon.startsWith('data:') ? 'image/svg+xml' : undefined }],
      shortcut: [{ url: `/icon?v=${favVer}` }],
      apple: [{ url: `/apple-icon?v=${favVer}` }],
    },
  };
}
