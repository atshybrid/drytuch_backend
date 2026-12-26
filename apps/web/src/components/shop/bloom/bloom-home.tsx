'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { storeApi } from '@/lib/api/store';
import type { StoreProduct } from '@/lib/api/types';
import { parseCustomOrderConfig } from '@/lib/custom-order-config';
import { customOrderEnabledForProduct } from '@/lib/custom-order';
import { SafeImage } from '@/components/ui/safe-image';
import { BloomProductCard } from '@/components/shop/bloom/bloom-product-card';
import { ChenilleFlower } from '@/components/shop/bloom/chenille-stem';
import {
  bookingEnabled,
  occasionsFor,
  themeConfigOf,
  useBloomBooking,
} from '@/components/shop/bloom/bloom-booking';
import { storeFacts, storeFaq } from '@/lib/store-facts';
import { StoreFaqList } from '@/components/shop/store-faq-list';
import { BloomDeliveryRibbon, BloomDeliveryWays } from '@/components/shop/bloom/bloom-delivery';
import { BloomVsFresh } from '@/components/shop/bloom/bloom-vs-fresh';
import { studioEnabled } from '@/lib/store-theme';
import { BouquetHero } from '@/components/shop/bloom/studio/bouquet-hero';
import { BloomStudio } from '@/components/shop/bloom/studio/bloom-studio';
import { BloomOccasionBanner } from '@/components/shop/bloom/bloom-occasion-banner';

function str(v: unknown): string | null {
  return typeof v === 'string' && v.trim() ? v.trim() : null;
}

export function BloomHome() {
  const { data: store } = useQuery({ queryKey: ['store-config'], queryFn: storeApi.config });
  const { data: featured, isLoading } = useQuery({
    queryKey: ['products', 'featured'],
    queryFn: () => storeApi.products({ featured: 'true', limit: 8 }),
  });
  const { data: latest } = useQuery({
    queryKey: ['products', 'bloom-home'],
    queryFn: () => storeApi.products({ limit: 40 }),
  });
  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: storeApi.categories,
  });
  const openBooking = useBloomBooking((s) => s.openBooking);

  const cfg = themeConfigOf(store);
  const customCfg = parseCustomOrderConfig(store?.customOrderConfig);
  const occasions = occasionsFor(store);
  const canBook = bookingEnabled(store);
  const studio = studioEnabled(store);
  const brand = store?.brandName || store?.name || 'our studio';
  const facts = storeFacts(store);
  const faq = storeFaq(facts);

  const all = latest?.products ?? [];
  const { bouquets, others } = useMemo(() => {
    const isBouquet = (p: StoreProduct) => /bouquet/i.test(p.name);
    const featuredList = featured?.products ?? [];
    const pool = [...featuredList, ...all.filter((p) => !featuredList.some((f) => f.id === p.id))];
    return { bouquets: pool.filter(isBouquet), others: pool.filter((p) => !isBouquet(p)) };
  }, [featured, all]);

  const heroImage =
    str(cfg.heroImage) ||
    bouquets.find((p) => p.image)?.image ||
    all.find((p) => p.image)?.image ||
    null;

  const categoryTiles = useMemo(() => {
    const cover: Record<string, string> = {};
    for (const p of all) if (p.image && !cover[p.category.slug]) cover[p.category.slug] = p.image;
    return categories
      .filter((c) => (c._count?.products ?? 0) > 0)
      .map((c) => ({
        slug: c.slug,
        name: c.name,
        count: c._count?.products ?? 0,
        image: cover[c.slug] ?? c.image ?? null,
      }));
  }, [categories, all]);

  const customisable = (p: StoreProduct) =>
    Boolean(customCfg && customOrderEnabledForProduct(customCfg, p));

  return (
    <div className="bloom-skin bloom-page">
      <div className="pt-[calc(4.25rem+env(safe-area-inset-top))]">
        <BloomDeliveryRibbon facts={facts} />
      </div>
      {/* Hero */}
      <BouquetHero live={studio} photo={heroImage} photoAlt={`Handmade bouquet by ${brand}`}>
          <h1 className="bloom-display bloom-hero-title">
            {str(cfg.heroTitle) ?? 'Flowers that never wilt.'}
          </h1>
          <p className="bloom-lead mt-4 max-w-[34ch]">
            {str(cfg.heroSubtitle) ??
              (studio
                ? 'Soft wire, bent by hand into a bouquet. Choose a ready one, or pick every flower yourself and see it before we make it.'
                : `Pipe-cleaner bouquets bent by hand at ${brand}. Pick one you love and we ship it to your door.`)}
          </p>
          <div className="mt-6 flex flex-wrap gap-2.5">
            {studio ? (
              <Link href="#make" className="bloom-btn">
                Make your own bouquet
              </Link>
            ) : null}
            <Link href="#ready" className={studio ? 'bloom-btn is-ghost' : 'bloom-btn'}>
              Shop ready bouquets
            </Link>
          </div>
          <ul className="bloom-hero-facts mt-6">
            {facts.sameDay ? (
              <li>
                <strong>Today</strong> in {facts.city ?? 'our city'}, if you order by {facts.sameDay.cutoff}
              </li>
            ) : null}
            <li>
              <strong>{facts.india.days} days</strong> anywhere in India
            </li>
            <li>
              <strong>Years</strong> of colour, no water
            </li>
          </ul>
      </BouquetHero>

      {/* Occasions (open the custom booking sheet) */}
      {canBook ? (
        <section className="mt-12" aria-labelledby="bloom-occasions">
          <SectionHead id="bloom-occasions" title="What's the occasion?" />
          <div className="bloom-rail mt-3 px-4 md:px-8">
            {occasions.map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => openBooking(o.id)}
                className="bloom-occasion"
              >
                <span className="text-[1.6rem]" aria-hidden>
                  {o.emoji}
                </span>
                <span>{o.label}</span>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      <BloomOccasionBanner />

      {/* Ready bouquets */}
      <section id="ready" className="mt-12 scroll-mt-24" aria-labelledby="bloom-ready">
        <SectionHead
          id="bloom-ready"
          title="Ready to gift"
          action={
            <Link href="/products" className="bloom-link">
              See all
            </Link>
          }
        />
        <div className="bloom-rail mt-3 px-4 md:px-8">
          {isLoading && !bouquets.length
            ? Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="bloom-skeleton w-[44vw] max-w-[13rem] shrink-0" />
              ))
            : (bouquets.length ? bouquets : others)
                .slice(0, 10)
                .map((p, i) => (
                  <BloomProductCard
                    key={p.id}
                    product={p}
                    customisable={customisable(p)}
                    priority={i < 2}
                    className="w-[44vw] max-w-[13rem] shrink-0 snap-start"
                  />
                ))}
        </div>
      </section>

      {/* Make your own */}
      {studio ? (
        <section id="make" className="mx-auto mt-14 max-w-6xl scroll-mt-20 px-4 md:mt-20 md:px-8" aria-labelledby="bloom-make">
          <h2 id="bloom-make" className="bloom-display text-[1.7rem] leading-tight md:text-[2.4rem]">
            Make your own bouquet
          </h2>
          <p className="bloom-lead mb-4 mt-1.5 max-w-[52ch]">
            Pick the flowers, colours and wrap, and watch it come together. We then make it by hand to match.
          </p>
          <BloomStudio />
        </section>
      ) : null}

      <BloomVsFresh
        brand={brand}
        image={bouquets.find((p) => p.image)?.image ?? heroImage}
      />

      <BloomDeliveryWays facts={facts} />

      {studio ? (
          <section className="mx-auto mt-14 max-w-6xl px-4 md:mt-20 md:px-8" aria-labelledby="bloom-how">
            <h2 id="bloom-how" className="bloom-display text-[1.5rem]">
              How a custom bouquet works
            </h2>
            <ol className="mt-4 grid gap-3 md:grid-cols-3">
              {[
                ['Make it here', 'Pick the flowers, colours, paper and ribbon. Your bouquet changes as you tap.'],
                ['Confirm on WhatsApp', 'Your design reaches us as it is. We reply with the final price and a delivery date.'],
                ['We bend, wrap and send', 'Your bouquet is made by hand and packed for delivery.'],
              ].map(([t, d], i) => (
                <li key={t} className="bloom-step">
                  <span className="bloom-step-num" aria-hidden>
                    {i + 1}
                  </span>
                  <div>
                    <p className="font-semibold">{t}</p>
                    <p className="mt-0.5 text-sm text-[var(--bloom-muted)]">{d}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
      ) : null}

      {/* Categories */}
      {categoryTiles.length > 1 ? (
        <section className="mt-12" aria-labelledby="bloom-cats">
          <SectionHead id="bloom-cats" title="Browse by craft" />
          <div className="bloom-rail mt-3 px-4 md:px-8">
            {categoryTiles.map((c) => (
              <Link key={c.slug} href={`/products?category=${c.slug}`} className="bloom-story">
                <span className="bloom-story-ring">
                  <span className="relative block h-full w-full overflow-hidden rounded-full bg-[var(--bloom-petal)]">
                    {c.image ? <SafeImage src={c.image} alt="" fill /> : null}
                  </span>
                </span>
                <span className="line-clamp-2 text-center text-xs font-semibold leading-tight">
                  {c.name}
                </span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {/* More pieces */}
      {others.length ? (
        <section className="mx-auto mt-12 max-w-6xl px-4 md:px-8" aria-labelledby="bloom-more">
          <div className="flex items-baseline justify-between">
            <h2 id="bloom-more" className="bloom-display text-[1.5rem]">
              More handmade pieces
            </h2>
            <Link href="/products" className="bloom-link">
              Shop all
            </Link>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-6 md:grid-cols-4 md:gap-x-5">
            {others.slice(0, 8).map((p) => (
              <BloomProductCard key={p.id} product={p} customisable={customisable(p)} />
            ))}
          </div>
        </section>
      ) : null}

      {/* Questions */}
      <section className="mx-auto mt-14 max-w-6xl px-4 md:px-8" aria-labelledby="bloom-faq">
        <div className="flex items-baseline justify-between">
          <h2 id="bloom-faq" className="bloom-display text-[1.5rem]">
            Before you gift
          </h2>
          <Link href="/faq" className="bloom-link">
            All questions
          </Link>
        </div>
        <StoreFaqList items={faq.slice(0, 5)} className="store-faq mt-4" />
      </section>

      {/* Closing nudge */}
      <section className="mx-4 mt-14 md:mx-auto md:max-w-6xl md:px-8">
        <div className="bloom-closer">
          <ChenilleFlower className="bloom-closer-flower h-14 w-14" color="#fff" center="var(--bloom-butter)" />
          <h2 className="bloom-display text-[1.7rem] leading-tight text-white md:text-[2.2rem]">
            Give flowers they get to keep.
          </h2>
          <p className="mt-2 max-w-md text-[0.95rem] text-white/85">
            {facts.sameDay
              ? `Order by ${facts.sameDay.cutoff} for today in ${facts.city ?? 'our city'}, or send it anywhere in India.`
              : 'Send it anywhere in India, boxed and ready to give.'}
          </p>
          <Link href="/products" className="bloom-btn is-light mt-5">
            Choose a bouquet
          </Link>
        </div>
      </section>
    </div>
  );
}

function SectionHead({
  id,
  title,
  action,
}: {
  id: string;
  title: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mx-auto flex max-w-6xl items-baseline justify-between px-4 md:px-8">
      <h2 id={id} className="bloom-display text-[1.5rem]">
        {title}
      </h2>
      {action}
    </div>
  );
}
