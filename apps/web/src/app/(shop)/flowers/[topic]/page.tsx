import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { fetchLowestInStockPrice, fetchStoreConfigForClient } from '@/lib/api/server';
import { storeHasOccasions } from '@/lib/occasions';
import { storeFacts } from '@/lib/store-facts';
import { flowerPageBySlug } from '@/lib/flower-pages';
import { BloomLanding } from '@/components/shop/bloom/bloom-landing';

type Props = { params: Promise<{ topic: string }> };

async function load(topic: string) {
  const store = await fetchStoreConfigForClient().catch(() => null);
  if (!storeHasOccasions(store)) return null;
  const from = await fetchLowestInStockPrice().catch(() => null);
  const page = flowerPageBySlug(storeFacts(store), from, topic);
  return page ? { page, from } : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { topic } = await params;
  const hit = await load(topic);
  if (!hit) return {};
  const { page } = hit;
  return {
    title: page.metaTitle,
    description: page.metaDescription,
    alternates: { canonical: `/flowers/${page.slug}` },
    openGraph: { title: page.metaTitle, description: page.metaDescription, url: `/flowers/${page.slug}` },
  };
}

export default async function FlowerLandingPage({ params }: Props) {
  const { topic } = await params;
  const hit = await load(topic);
  if (!hit) notFound();
  return <BloomLanding page={hit.page} fromPrice={hit.from} />;
}
