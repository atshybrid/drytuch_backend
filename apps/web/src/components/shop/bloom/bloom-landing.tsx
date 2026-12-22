'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { storeApi } from '@/lib/api/store';
import { storeFacts, storeFaq } from '@/lib/store-facts';
import type { FlowerPage } from '@/lib/flower-pages';
import { BloomProductCard } from '@/components/shop/bloom/bloom-product-card';
import { BloomDeliveryRibbon, BloomDeliveryWays } from '@/components/shop/bloom/bloom-delivery';
import { BloomVsFresh } from '@/components/shop/bloom/bloom-vs-fresh';
import { StoreFaqList } from '@/components/shop/store-faq-list';
import { ChenilleFlower } from '@/components/shop/bloom/chenille-stem';

const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

/** Search landing page (city delivery, forever flowers): the case against fresh flowers, then the bouquets. */
export function BloomLanding({ page, fromPrice }: { page: FlowerPage; fromPrice: number | null }) {
  const { data: store } = useQuery({ queryKey: ['store-config'], queryFn: storeApi.config });
  const { data } = useQuery({
    queryKey: ['products', 'landing'],
    queryFn: () => storeApi.products({ limit: 60 }),
  });
  const facts = useMemo(() => storeFacts(store), [store]);
  const faq = useMemo(
    () => storeFaq(facts).filter((f) => ['last', 'care', 'same-day', 'india', 'cod', 'custom'].includes(f.id)),
    [facts],
  );
  const picks = useMemo(() => (data?.products ?? []).filter((p) => p.stock > 0), [data]);
  const heroImage = picks.find((p) => p.image)?.image ?? null;

  return (
    <div className="bloom-skin bloom-page">
      <div className="pt-[calc(4.25rem+env(safe-area-inset-top))]">
        <BloomDeliveryRibbon facts={facts} />
      </div>

      <section className="bloom-occ-hero">
        <div className="mx-auto max-w-6xl px-4 py-10 md:px-8 md:py-16">
          {fromPrice ? <p className="bloom-occ-count">Bouquets from {inr(fromPrice)}</p> : null}
          <h1 className="bloom-display mt-3 max-w-2xl text-[2.3rem] leading-[1.05] text-white md:text-[3.6rem]">
            {page.title}
          </h1>
          <p className="mt-4 max-w-xl text-[1.02rem] leading-relaxed text-white/85">{page.lead}</p>
          <div className="mt-6 flex flex-wrap gap-2.5">
            <a href="#landing-picks" className="bloom-btn is-light">
              See the bouquets
            </a>
            <a href="#landing-why" className="bloom-btn is-ghost !border-white/40 !text-white">
              Why not fresh flowers?
            </a>
          </div>
        </div>
        <ChenilleFlower className="bloom-occ-flower" color="#ffd1df" center="var(--bloom-butter)" />
      </section>

      <section id="landing-picks" className="mx-auto mt-10 max-w-6xl scroll-mt-28 px-4 md:px-8" aria-labelledby="landing-picks-h">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="landing-picks-h" className="bloom-display text-[1.6rem]">
            {page.picksTitle}
          </h2>
          <Link href="/products" className="bloom-link shrink-0">
            All bouquets
          </Link>
        </div>
        {picks.length ? (
          <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-5">
            {picks.slice(0, 12).map((p, i) => (
              <BloomProductCard key={p.id} product={p} priority={i < 2} />
            ))}
          </div>
        ) : (
          <p className="mt-4 text-[var(--bloom-muted)]">{data ? 'New pieces are on the way.' : 'Loading bouquets…'}</p>
        )}
      </section>

      <div id="landing-why" className="scroll-mt-28">
        <BloomVsFresh image={heroImage} brand={facts.brand} />
      </div>

      <BloomDeliveryWays facts={facts} />

      <section className="mx-auto mt-12 max-w-6xl px-4 md:px-8" aria-labelledby="landing-faq">
        <h2 id="landing-faq" className="bloom-display text-[1.6rem]">
          Before you order
        </h2>
        <StoreFaqList items={faq} className="store-faq mt-3" />
      </section>

      <section className="mx-4 mb-14 mt-12 md:mx-auto md:max-w-6xl md:px-8">
        <div className="bloom-closer">
          <ChenilleFlower className="bloom-closer-flower" color="#fff" center="var(--bloom-butter)" />
          <h2 className="bloom-display text-[1.7rem] leading-tight text-white md:text-[2.2rem]">
            Send flowers they keep.
          </h2>
          <p className="mt-2 max-w-md text-[0.95rem] text-white/85">
            Add a free gift message on any bouquet page.
          </p>
          <a href="#landing-picks" className="bloom-btn is-light mt-5">
            Choose a bouquet
          </a>
        </div>
      </section>
    </div>
  );
}
