import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { fetchStoreConfigForClient } from '@/lib/api/server';
import { studioEnabled } from '@/lib/store-theme';
import { BloomStudio } from '@/components/shop/bloom/studio/bloom-studio';

const TITLE = 'Make your own pipe cleaner bouquet';
const ABOUT =
  'Pick each flower, colour, paper and ribbon and see your handmade pipe cleaner bouquet as you build it. Send it to us and we make it by hand.';

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: TITLE,
    description: ABOUT,
    alternates: { canonical: '/bouquet' },
    openGraph: { title: TITLE, description: ABOUT, url: '/bouquet' },
  };
}

export default async function BouquetPage() {
  const store = await fetchStoreConfigForClient().catch(() => null);
  if (!studioEnabled(store)) notFound();
  return (
    <div className="bloom-skin bloom-page">
      <div className="mx-auto max-w-6xl px-4 pb-24 pt-[calc(4.25rem+env(safe-area-inset-top)+1.25rem)] md:px-8 md:pt-28">
        <h1 className="bloom-display text-[1.9rem] leading-tight md:text-[2.8rem]">Make your own bouquet</h1>
        <p className="bloom-lead mb-5 mt-2 max-w-[52ch]">
          Pick the flowers, colours and wrap, and watch it come together. We then make it by hand to match.
        </p>
        <BloomStudio />
      </div>
    </div>
  );
}
