import type { MetadataRoute } from 'next';
import { isWorkspaceRentHost, resolveSiteUrl } from '@/lib/api/server';

export default async function robots(): Promise<MetadataRoute.Robots> {
  const siteUrl = await resolveSiteUrl(null);

  if (await isWorkspaceRentHost()) {
    return {
      rules: {
        userAgent: '*',
        allow: ['/rent/', '/'],
        disallow: ['/workspace', '/admin', '/checkout', '/account', '/superadmin', '/salon'],
      },
      sitemap: `${siteUrl}/sitemap.xml`,
    };
  }

  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/admin', '/checkout', '/account', '/superadmin', '/salon', '/workspace'],
    },
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
