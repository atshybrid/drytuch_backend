import type { Metadata } from 'next';

export type WorkspaceSeoData = {
  propertyName?: string | null;
  slug?: string | null;
  tagline?: string | null;
  description?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  phone?: string | null;
  email?: string | null;
  logoUrl?: string | null;
  customDomain?: string | null;
};

export function workspaceBrandName(data: WorkspaceSeoData | null | undefined): string {
  return data?.propertyName?.trim() || 'DaxinSpace';
}

export function workspaceCity(data: WorkspaceSeoData | null | undefined): string {
  return data?.city?.trim() || 'Hyderabad';
}

/** Title tuned for Hyderabad coworking — avoids collision with Gurugram “Daxin Vistas”. */
export function buildWorkspaceTitle(data: WorkspaceSeoData | null | undefined): string {
  const brand = workspaceBrandName(data);
  const city = workspaceCity(data);
  return `${brand} — Coworking & Office Lease in ${city} | Private Cabins & Desks`;
}

export function buildWorkspaceDescription(data: WorkspaceSeoData | null | undefined): string {
  const brand = workspaceBrandName(data);
  const city = workspaceCity(data);
  const custom = data?.description?.trim();
  if (custom && custom.length >= 80) return custom;
  return `${brand} offers Grade-A coworking, private cabins, meeting rooms and commercial office lease in ${city}. Transparent SFT rent, CAM, power metering and GST invoices. Book a tour today.`;
}

function absoluteMediaUrl(siteUrl: string, raw?: string | null): string | undefined {
  const image = raw?.trim();
  if (!image) return undefined;
  if (image.startsWith('http://') || image.startsWith('https://') || image.startsWith('data:')) {
    return image;
  }
  const base = siteUrl.replace(/\/$/, '');
  return image.startsWith('/') ? `${base}${image}` : `${base}/${image}`;
}

export function buildWorkspacePageMetadata(
  data: WorkspaceSeoData | null | undefined,
  siteUrl: string,
  path: string,
  ogImage?: string,
): Metadata {
  const brand = workspaceBrandName(data);
  const title = buildWorkspaceTitle(data);
  const description = buildWorkspaceDescription(data);
  const canonical = `${siteUrl.replace(/\/$/, '')}${path.startsWith('/') ? path : `/${path}`}`;
  const image = absoluteMediaUrl(siteUrl, ogImage || data?.logoUrl);

  return {
    title,
    description,
    applicationName: brand,
    metadataBase: new URL(siteUrl),
    alternates: { canonical },
    openGraph: {
      siteName: brand,
      title,
      description,
      url: canonical,
      type: 'website',
      locale: 'en_IN',
      ...(image ? { images: [{ url: image, alt: brand }] } : {}),
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      ...(image ? { images: [image] } : {}),
    },
    robots: {
      index: true,
      follow: true,
      googleBot: { index: true, follow: true },
    },
  };
}

export function buildWorkspaceJsonLd(
  data: WorkspaceSeoData,
  siteUrl: string,
  path: string,
): Record<string, unknown> {
  const brand = workspaceBrandName(data);
  const city = workspaceCity(data);
  const base = siteUrl.replace(/\/$/, '');
  const url = `${base}${path.startsWith('/') ? path : `/${path}`}`;
  const image = absoluteMediaUrl(siteUrl, data.logoUrl);

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CoworkingSpace',
        '@id': `${url}#coworking`,
        name: brand,
        alternateName: [brand, 'DaxinSpace Hyderabad', 'Daxin Space coworking'],
        description: buildWorkspaceDescription(data),
        url,
        image: image ? [image] : undefined,
        telephone: data.phone || undefined,
        email: data.email || undefined,
        priceRange: '₹₹',
        address: {
          '@type': 'PostalAddress',
          streetAddress: data.address || undefined,
          addressLocality: city,
          addressRegion: data.state || 'Telangana',
          postalCode: data.pincode || undefined,
          addressCountry: 'IN',
        },
        areaServed: {
          '@type': 'City',
          name: city,
        },
      },
      {
        '@type': 'Organization',
        '@id': `${url}#organization`,
        name: brand,
        url,
        logo: image || undefined,
        sameAs: data.customDomain ? [`https://${data.customDomain.replace(/^https?:\/\//, '')}`] : undefined,
      },
    ],
  };
}
