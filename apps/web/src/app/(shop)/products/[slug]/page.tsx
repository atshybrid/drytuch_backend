import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ProductDetailClient } from '@/components/shop/product-detail-client';
import {
  fetchProductBySlug,
  fetchStoreConfig,
  resolveSiteUrl,
  sanitizeTenantSeoText,
  tenantBrandLabel,
} from '@/lib/api/server';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  let store;
  try {
    store = await fetchStoreConfig();
  } catch {
    store = null;
  }
  const brand = tenantBrandLabel(store);
  const siteUrl = await resolveSiteUrl(store);

  try {
    const { product: p } = await fetchProductBySlug(slug);
    // Price in the search title: shoppers comparing results click the one that shows a price.
    const price = Number(p.price) > 0 && p.stock > 0 ? `₹${Math.round(Number(p.price)).toLocaleString('en-IN')}` : null;
    let base = (p.metaTitle || p.name).replace(/[*#_`]+/g, '').trim();
    if (price && base.length > 52) base = base.split(/\s[–-]\s/)[0].trim();
    const rawTitle = price ? `${base} – ${price} | ${brand}` : p.metaTitle || `${p.name} | ${brand}`;
    const baseDescription = (
      p.metaDescription ||
      p.description?.slice(0, 200) ||
      `Buy ${p.name} online from ${brand}.`
    )
      .replace(/[#*_`>]+/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 150);
    const rawDescription = price && !baseDescription.includes('₹') ? `${price} · ${baseDescription}` : baseDescription;
    const title = sanitizeTenantSeoText(rawTitle, brand);
    const description = sanitizeTenantSeoText(rawDescription, brand);
    const images = p.image
      ? [
          {
            url: p.image.startsWith('http')
              ? p.image
              : `${siteUrl}${p.image.startsWith('/') ? '' : '/'}${p.image}`,
          },
        ]
      : [];

    return {
      title: { absolute: title },
      description,
      keywords: p.seoKeywords?.length ? p.seoKeywords : p.tags,
      alternates: { canonical: `${siteUrl}/products/${p.slug}` },
      openGraph: {
        title,
        description,
        type: 'website',
        url: `${siteUrl}/products/${p.slug}`,
        siteName: brand,
        images,
      },
      twitter: {
        card: 'summary_large_image',
        title,
        description,
        images: images.map((i) => i.url),
      },
    };
  } catch {
    return { title: { absolute: `Product | ${brand}` } };
  }
}

export default async function ProductDetailPage({ params }: Props) {
  const { slug } = await params;
  let data;
  let store;
  try {
    [data, store] = await Promise.all([
      fetchProductBySlug(slug),
      fetchStoreConfig().catch(() => null),
    ]);
  } catch {
    notFound();
  }

  const brand = tenantBrandLabel(store);
  const siteUrl = await resolveSiteUrl(store);
  const p = data.product;
  const imageUrl = p.image
    ? p.image.startsWith('http')
      ? p.image
      : `${siteUrl}${p.image.startsWith('/') ? '' : '/'}${p.image}`
    : undefined;

  const brandName = p.brand || brand;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: p.name,
    description:
      sanitizeTenantSeoText(p.metaDescription || p.description, brand) ||
      undefined,
    image: imageUrl ? [imageUrl] : undefined,
    sku: p.sku || p.id,
    gtin: p.gtin || undefined,
    mpn: p.mpn || undefined,
    brand: { '@type': 'Brand', name: brandName },
    category: p.category.name,
    offers: {
      '@type': 'Offer',
      url: `${siteUrl}/products/${p.slug}`,
      priceCurrency: 'INR',
      price: p.price,
      availability:
        p.stock > 0
          ? 'https://schema.org/InStock'
          : 'https://schema.org/OutOfStock',
      seller: { '@type': 'Organization', name: brand },
    },
  };

  return (
    <>
      {p.image ? (
        <link
          rel="preload"
          as="image"
          href={p.image.startsWith('http') ? p.image : p.image}
        />
      ) : null}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <ProductDetailClient
        product={p}
        variants={data.variants}
        related={data.related}
      />
    </>
  );
}
