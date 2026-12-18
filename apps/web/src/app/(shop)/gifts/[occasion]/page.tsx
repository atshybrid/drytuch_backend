import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { fetchStoreConfigForClient } from '@/lib/api/server';
import { OCCASIONS, occasionBySlug, storeHasOccasions } from '@/lib/occasions';
import { BloomOccasion } from '@/components/shop/bloom/bloom-occasion';

type Props = { params: Promise<{ occasion: string }> };

export function generateStaticParams() {
  return OCCASIONS.map((o) => ({ occasion: o.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { occasion } = await params;
  const o = occasionBySlug(occasion);
  if (!o) return {};
  return {
    title: o.metaTitle,
    description: o.metaDescription,
    alternates: { canonical: `/gifts/${o.slug}` },
    openGraph: { title: o.metaTitle, description: o.metaDescription, url: `/gifts/${o.slug}` },
  };
}

export default async function OccasionPage({ params }: Props) {
  const { occasion } = await params;
  const o = occasionBySlug(occasion);
  const store = await fetchStoreConfigForClient().catch(() => null);
  if (!o || !storeHasOccasions(store)) notFound();
  return <BloomOccasion slug={o.slug} />;
}
