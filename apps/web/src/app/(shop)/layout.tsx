import { StoreJsonLd } from '@/components/shop/store-jsonld';
import type { Metadata, Viewport } from 'next';
import { dehydrate, QueryClient } from '@tanstack/react-query';
import { ShopChrome } from '@/components/shop/shop-chrome';
import { GoogleAnalytics } from '@/components/shop/google-analytics';
import { MetaPixel } from '@/components/shop/meta-pixel';
import { ShopThemeApplier } from '@/components/shop/shop-theme-applier';
import { StoreConfigBoundary } from '@/components/shop/store-config-boundary';
import {
  fetchStoreConfig,
  fetchStoreConfigForClient,
  resolveSiteUrl,
  tenantBrandLabel,
} from '@/lib/api/server';
import { buildStorePageMetadataAsync } from '@/lib/store-seo';
import { themeIdForStore, themeSkinForStore } from '@/lib/store-theme';

function shopChromeColors(store: Awaited<ReturnType<typeof fetchStoreConfig>>) {
  const theme = themeIdForStore(store);
  if (themeSkinForStore(store) === 'bloom-craft') {
    return { theme: '#FCF7F9', background: '#FCF7F9' };
  }
  if (theme === 'home-decor') {
    return {
      theme: store.primaryColor?.trim() || '#2C2420',
      background: '#F2EEE8',
    };
  }
  if (theme === 'farm-mill') {
    return {
      theme: store.primaryColor?.trim() || '#1B4332',
      background: '#F7F3EB',
    };
  }
  if (theme === 'hexbee') {
    return {
      theme: store.primaryColor?.trim() || '#3D2914',
      background: '#FFFBF5',
    };
  }
  if (theme === 'dried-foods') {
    return {
      theme: store.primaryColor?.trim() || '#2B1B12',
      background: '#2B1B12',
    };
  }
  return {
    theme: store.primaryColor?.trim() || '#1b4332',
    background: store.secondaryColor?.trim() || '#f3efe6',
  };
}

export async function generateMetadata(): Promise<Metadata> {
  try {
    const store = await fetchStoreConfig();
    return await buildStorePageMetadataAsync(store);
  } catch {
    return {
      title: { default: 'Shop', template: '%s · Shop' },
      description: 'Online store',
    };
  }
}

export async function generateViewport(): Promise<Viewport> {
  try {
    const store = await fetchStoreConfig();
    const { theme, background } = shopChromeColors(store);
    return {
      width: 'device-width',
      initialScale: 1,
      maximumScale: 1,
      userScalable: false,
      viewportFit: 'cover',
      themeColor: [
        { media: '(prefers-color-scheme: light)', color: background },
        { media: '(prefers-color-scheme: dark)', color: theme },
      ],
    };
  } catch {
    return {
      width: 'device-width',
      initialScale: 1,
      maximumScale: 1,
      userScalable: false,
      viewportFit: 'cover',
    };
  }
}

export default async function ShopLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const store = await fetchStoreConfigForClient();
  const qc = new QueryClient();
  if (store) {
    qc.setQueryData(['store-config'], store);
  }

  return (
    <StoreConfigBoundary state={dehydrate(qc)}>
      {store ? (
        <StoreJsonLd store={store} siteUrl={await resolveSiteUrl(store)} brand={tenantBrandLabel(store)} />
      ) : null}
      <GoogleAnalytics
        gaId={store?.googleAnalyticsId}
        adsId={store?.googleAdsId}
        adsPurchaseLabel={store?.googleAdsPurchaseLabel}
      />
      <MetaPixel pixelId={store?.metaPixelId} />
      <div className="app-shell shop-product-bg flex min-h-dvh flex-col">
        <ShopThemeApplier />
        <ShopChrome>{children}</ShopChrome>
      </div>
    </StoreConfigBoundary>
  );
}
