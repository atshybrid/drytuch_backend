import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import { Providers } from '@/components/providers';
import {
  PLATFORM_ROOT_METADATA,
  resolveTenantRootMetadata,
} from '@/lib/tenant-root-metadata';
import { fetchStoreConfigForClient, resolveRequestHost } from '@/lib/api/server';
import { themeIdForStore, type StoreThemeId } from '@/lib/store-theme';
import './globals.css';

export async function generateMetadata(): Promise<Metadata> {
  const tenant = await resolveTenantRootMetadata();
  return tenant ?? PLATFORM_ROOT_METADATA;
}

export async function generateViewport(): Promise<Viewport> {
  const h = await headers();
  const isMfgDesk = h.get('x-gumasta-surface') === 'mfg-desk';
  return {
    width: 'device-width',
    initialScale: 1,
    maximumScale: 1,
    userScalable: false,
    viewportFit: 'cover',
    themeColor: isMfgDesk
      ? [{ media: '(prefers-color-scheme: light)', color: '#ffffff' }]
      : [
          { media: '(prefers-color-scheme: light)', color: '#f3efe6' },
          { media: '(prefers-color-scheme: dark)', color: '#0f2a1f' },
        ],
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const reqHeaders = await headers();
  const isMfgDesk = reqHeaders.get('x-gumasta-surface') === 'mfg-desk';
  const store = isMfgDesk ? null : await fetchStoreConfigForClient();
  const host = await resolveRequestHost();
  let themeId: StoreThemeId = store ? themeIdForStore(store) : 'generic';
  if (!isMfgDesk && themeId === 'generic' && /hexbee|hexbeefarms/.test(host)) {
    themeId = 'hexbee';
  }
  const storeTheme = !isMfgDesk && themeId !== 'generic' ? themeId : undefined;

  return (
    <html lang="en" data-mfg-desk={isMfgDesk ? '' : undefined} data-store-theme={storeTheme}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,400;0,9..40,500;0,9..40,600;0,9..40,700;1,9..40,400&family=Fraunces:opsz,wght@9..144,500;9..144,600;9..144,700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-dvh antialiased" data-store-theme={storeTheme}>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
