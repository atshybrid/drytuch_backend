import type { Metadata, Viewport } from 'next';
import {
  fetchStoreConfig,
  tenantBrandLabel,
} from '@/lib/api/server';
import { buildStorePageMetadataAsync } from '@/lib/store-seo';
import {
  PLATFORM_ROOT_METADATA,
  resolveTenantRootMetadata,
} from '@/lib/tenant-root-metadata';

export async function generateMetadata(): Promise<Metadata> {
  const tenant = await resolveTenantRootMetadata();
  if (tenant) {
    try {
      const store = await fetchStoreConfig();
      const brand = tenantBrandLabel(store);
      const base = await buildStorePageMetadataAsync(store);
      return {
        ...base,
        title: {
          default: `${brand} Admin`,
          template: `%s · ${brand}`,
        },
        description: `Manage ${brand} — orders, products, GST.`,
      };
    } catch {
      return tenant;
    }
  }
  return {
    ...PLATFORM_ROOT_METADATA,
    title: { default: 'Store Admin', template: '%s · Store Admin' },
    applicationName: 'Store Admin',
  };
}

export const viewport: Viewport = {
  themeColor: '#181614',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function AdminGroupLayout({ children }: { children: React.ReactNode }) {
  return children;
}
