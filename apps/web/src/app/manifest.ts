import type { MetadataRoute } from 'next';
import {
  absoluteTenantIconUrl,
  absoluteWorkspaceIconUrl,
  fetchStoreConfig,
  fetchWorkspacePublicConfig,
  tenantBrandLabel,
} from '@/lib/api/server';
import { themeIdForStore } from '@/lib/store-theme';

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  let name = 'Shop';
  let description = 'Shop online';
  let background_color = '#f3efe6';
  let theme_color = '#1b4332';
  let iconSrc: string | null = null;

  const ws = await fetchWorkspacePublicConfig();
  if (ws) {
    name = (ws.propertyName || 'Workspace').trim() || 'Workspace';
    description =
      ws.description?.trim() ||
      `${name} — office & workspace lease, SFT billing, GST invoices.`;
    iconSrc = await absoluteWorkspaceIconUrl(ws);
    background_color = '#F8FAFC';
    theme_color = ws.primaryColor?.trim() || '#1E3A5F';
  } else {
    try {
      const store = await fetchStoreConfig();
      name = tenantBrandLabel(store);
      description =
        store.metaDescription?.trim() ||
        store.metaTitle?.trim() ||
        `Shop at ${name}`;
      iconSrc = await absoluteTenantIconUrl(store);

      const theme = themeIdForStore(store);
      if (theme === 'home-decor') {
        background_color = '#F2EEE8';
        theme_color = store.primaryColor?.trim() || '#2C2420';
      } else {
        background_color = '#f3efe6';
        theme_color = store.primaryColor?.trim() || '#1b4332';
      }
    } catch {
      /* platform / offline */
    }
  }

  const iconType = iconSrc?.startsWith('data:')
    ? 'image/svg+xml'
    : iconSrc?.endsWith('.webp')
      ? 'image/webp'
      : 'image/png';

  const icons: MetadataRoute.Manifest['icons'] = iconSrc
    ? [
        {
          src: iconSrc,
          sizes: '192x192',
          type: iconType,
          purpose: 'any',
        },
        {
          src: iconSrc,
          sizes: '512x512',
          type: iconType,
          purpose: 'any',
        },
        {
          src: iconSrc,
          sizes: '512x512',
          type: iconType,
          purpose: 'maskable',
        },
      ]
    : [
        {
          src: '/icons/icon-192.png',
          sizes: '192x192',
          type: 'image/png',
          purpose: 'any',
        },
        {
          src: '/icons/icon-512.png',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'any',
        },
        {
          src: '/icons/icon-512.png',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'maskable',
        },
      ];

  return {
    name,
    short_name: name.slice(0, 12),
    description,
    start_url: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color,
    theme_color,
    categories: ['shopping'],
    icons,
  };
}
