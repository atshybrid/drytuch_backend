import type { Metadata } from 'next';
import { fetchStoreConfig, tenantBrandLabel } from '@/lib/api/server';

/**
 * The product list is a client page, so it gets its search title here. Uses the store's own
 * meta description (set in Admin → Settings) so each tenant's listing reads as its shop, not the home page.
 */
export async function generateMetadata(): Promise<Metadata> {
  try {
    const store = await fetchStoreConfig();
    const brand = tenantBrandLabel(store);
    const title = `Shop all products`;
    const description = store.metaDescription?.trim() || `Shop all products from ${brand}.`;
    return {
      title,
      description,
      alternates: { canonical: '/products' },
      openGraph: { title: `${title} · ${brand}`, description, url: '/products' },
    };
  } catch {
    return { title: 'Shop all products' };
  }
}

export default function ProductsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
