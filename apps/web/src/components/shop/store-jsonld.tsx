import type { PublicStoreConfig } from '@/lib/api/server';

/**
 * Organization + WebSite structured data for the storefront, so Google can show the brand name,
 * logo and a sitelinks search box. Server-rendered; only public store fields are used.
 */
export function StoreJsonLd({ store, siteUrl, brand }: { store: PublicStoreConfig; siteUrl: string; brand: string }) {
  const origin = siteUrl.replace(/\/$/, '');
  const logo = store.logoUrl?.trim()
    ? store.logoUrl.startsWith('http')
      ? store.logoUrl
      : `${origin}${store.logoUrl.startsWith('/') ? '' : '/'}${store.logoUrl}`
    : undefined;
  const sameAs = Object.values(store.socialLinks ?? {}).filter((u) => /^https?:\/\//.test(u));
  const phone = store.supportPhone?.replace(/\D/g, '');
  const data = [
    {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: brand,
      url: origin,
      ...(logo ? { logo } : {}),
      ...(sameAs.length ? { sameAs } : {}),
      ...(phone || store.supportEmail
        ? {
            contactPoint: {
              '@type': 'ContactPoint',
              contactType: 'customer service',
              ...(phone ? { telephone: phone.length === 10 ? `+91${phone}` : `+${phone}` } : {}),
              ...(store.supportEmail ? { email: store.supportEmail } : {}),
              areaServed: 'IN',
            },
          }
        : {}),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: brand,
      url: origin,
      potentialAction: {
        '@type': 'SearchAction',
        target: `${origin}/products?search={search_term_string}`,
        'query-input': 'required name=search_term_string',
      },
    },
  ];
  return (
    <script
      type="application/ld+json"
      // JSON from public store fields only; '<' escaped so it cannot close the script tag.
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }}
    />
  );
}
