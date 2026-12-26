import { flowerPages } from '@/lib/flower-pages';
import { storeFacts } from '@/lib/store-facts';
import type { MetadataRoute } from 'next';
import {
  fetchAllProductSlugs,
  fetchStoreConfig,
  fetchWorkspacePublicConfig,
  isWorkspaceRentHost,
  resolveSiteUrl,
  resolveWorkspaceSiteUrl,
  fetchStoreConfigForClient,
} from '@/lib/api/server';
import { OCCASIONS, storeHasOccasions } from '@/lib/occasions';
import { studioEnabled } from '@/lib/store-theme';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (await isWorkspaceRentHost()) {
    const ws = await fetchWorkspacePublicConfig();
    const siteUrl = await resolveWorkspaceSiteUrl(ws);
    const slug = ws?.slug?.trim() || 'daxinspace';
    const rentPath = `/rent/${slug}`;
    return [
      { url: `${siteUrl}${rentPath}`, changeFrequency: 'daily', priority: 1 },
      { url: siteUrl, changeFrequency: 'daily', priority: 0.9 },
    ];
  }

  let siteUrl: string;
  try {
    const store = await fetchStoreConfig();
    siteUrl = await resolveSiteUrl(store);
  } catch {
    siteUrl = await resolveSiteUrl(null);
  }

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: siteUrl, changeFrequency: 'daily', priority: 1 },
    { url: `${siteUrl}/products`, changeFrequency: 'daily', priority: 0.9 },
    { url: `${siteUrl}/returns`, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${siteUrl}/shipping`, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${siteUrl}/faq`, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${siteUrl}/about`, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${siteUrl}/contact`, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${siteUrl}/privacy`, changeFrequency: 'yearly', priority: 0.2 },
    { url: `${siteUrl}/terms`, changeFrequency: 'yearly', priority: 0.2 },
    { url: `${siteUrl}/track`, changeFrequency: 'monthly', priority: 0.4 },
  ];
  const fullStore = await fetchStoreConfigForClient().catch(() => null);
  if (studioEnabled(fullStore)) {
    staticRoutes.push({ url: `${siteUrl}/bouquet`, changeFrequency: 'weekly', priority: 0.9 });
  }
  if (storeHasOccasions(fullStore)) {
    for (const o of OCCASIONS) {
      staticRoutes.push({ url: `${siteUrl}/gifts/${o.slug}`, changeFrequency: 'weekly', priority: 0.8 });
    }
    for (const fp of flowerPages(storeFacts(fullStore), null)) {
      staticRoutes.push({ url: `${siteUrl}/flowers/${fp.slug}`, changeFrequency: 'weekly', priority: 0.9 });
    }
  }

  try {
    const products = await fetchAllProductSlugs();
    const productRoutes = products.map((p) => ({
      url: `${siteUrl}/products/${p.slug}`,
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    }));
    return [...staticRoutes, ...productRoutes];
  } catch {
    return staticRoutes;
  }
}
