import type { Metadata } from 'next';
import {
  MANUFACTURING_UI_HOST,
  PLATFORM_API_HOST,
  PLATFORM_UI_HOST,
} from '@/lib/api/config';
import {
  absoluteWorkspaceIconUrl,
  fetchStoreConfig,
  fetchWorkspacePublicConfig,
  resolveRequestHost,
  resolveWorkspaceSiteUrl,
} from '@/lib/api/server';
import { buildStorePageMetadataAsync } from '@/lib/store-seo';
import { buildWorkspacePageMetadata } from '@/lib/workspace-seo';

export const PLATFORM_ROOT_METADATA: Metadata = {
  title: {
    default: 'Gumasta',
    template: '%s · Gumasta',
  },
  description: 'Multi-tenant commerce powered by Gumasta',
  applicationName: 'Gumasta',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Gumasta',
  },
  formatDetection: { telephone: false },
  other: { 'mobile-web-app-capable': 'yes' },
};

export function isTenantBrandedHost(host: string): boolean {
  if (!host || host === 'localhost' || host === '127.0.0.1') return false;
  if (
    host === PLATFORM_UI_HOST ||
    host === PLATFORM_API_HOST ||
    host === MANUFACTURING_UI_HOST ||
    host === 'cofoods.amoghnya.in'
  ) {
    return false;
  }
  if (host.startsWith('api.')) return false;
  return true;
}

/** Tenant custom domain / slug host — use store or workspace brand in tab & SEO (not Gumasta). */
export async function resolveTenantRootMetadata(): Promise<Metadata | null> {
  const host = await resolveRequestHost();
  if (!isTenantBrandedHost(host)) return null;

  const ws = await fetchWorkspacePublicConfig();
  if (ws?.propertyName?.trim()) {
    const siteUrl = await resolveWorkspaceSiteUrl(ws);
    const icon = await absoluteWorkspaceIconUrl(ws);
    const slug = ws.slug?.trim() || 'workspace';
    const meta = buildWorkspacePageMetadata(ws, siteUrl, `/rent/${slug}`, icon);
    const brand = ws.propertyName.trim();
    return {
      ...meta,
      title: {
        default: (meta.title as string) || brand,
        template: `%s · ${brand}`,
      },
      icons: {
        icon: [{ url: '/icon', type: icon.startsWith('data:') ? 'image/svg+xml' : undefined }],
        shortcut: [{ url: '/icon' }],
        apple: [{ url: '/apple-icon' }],
      },
    };
  }

  try {
    const store = await fetchStoreConfig();
    return await buildStorePageMetadataAsync(store);
  } catch {
    const fallback = host.replace(/^www\./, '');
    return {
      title: { default: fallback, template: `%s · ${fallback}` },
      description: `Welcome to ${fallback}`,
      applicationName: fallback,
      icons: { icon: [{ url: '/icon' }], apple: [{ url: '/apple-icon' }] },
    };
  }
}
