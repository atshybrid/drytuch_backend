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
import { ChenilleFlower, ChenilleStem } from '@/components/shop/bloom/chenille-stem';
import {
  bookingEnabled,
  flowersFor,
  occasionsFor,
  themeConfigOf,
  useBloomBooking,
  whatsappNumber,
} from '@/components/shop/bloom/bloom-booking';
import { formatInr } from '@/lib/utils';

const HERO_STEM = 'M10 300 C 40 220, 130 250, 120 170 S 40 80, 150 40';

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
  const flowers = flowersFor(store);
  const wa = whatsappNumber(store);
  const canBook = bookingEnabled(store);
  const brand = store?.brandName || store?.name || 'our studio';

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
  const cheapestFlower = flowers.reduce<number | null>(
    (min, f) => (f.extraPrice && (min === null || f.extraPrice < min) ? f.extraPrice : min),
    null,
  );

  return (
    <div className="bloom-skin bloom-page pb-28 md:pb-16">
      {/* Hero */}
      <section className="mx-auto grid max-w-6xl gap-6 px-4 pt-[calc(4.25rem+env(safe-area-inset-top)+1.25rem)] md:grid-cols-[1.05fr_1fr] md:items-center md:gap-12 md:px-8 md:pt-28">
        <div className="relative z-10 md:order-1">
          <h1 className="bloom-display bloom-hero-title">
            {str(cfg.heroTitle) ?? 'Flowers that never wilt.'}
          </h1>
          <p className="bloom-lead mt-4 max-w-[34ch]">
            {str(cfg.heroSubtitle) ??
              (canBook
                ? `Pipe-cleaner bouquets bent by hand at ${brand}. Pick a ready one, or tell us the colours and we make yours.`
                : `Pipe-cleaner bouquets bent by hand at ${brand}. Pick one you love and we ship it to your door.`)}
          </p>
          <div className="mt-6 flex flex-wrap gap-2.5">
            {canBook ? (
              <button type="button" onClick={() => openBooking()} className="bloom-btn">
                Book a custom bouquet
              </button>
            ) : null}
            <Link href="#ready" className={canBook ? 'bloom-btn is-ghost' : 'bloom-btn'}>
              Shop ready bouquets
            </Link>
            {canBook ? null : (
              <Link href="/products" className="bloom-btn is-ghost">
                See all items
              </Link>
            )}
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-[22rem] md:order-2 md:max-w-[26rem]">
          <ChenilleStem
            d={HERO_STEM}
            viewBox="0 0 170 310"
            width={8}
            className="pointer-events-none absolute -bottom-8 -left-6 z-0 w-[42%] md:-left-12"
          />
          <ChenilleFlower className="bloom-pop pointer-events-none absolute -right-3 -top-4 z-10 h-16 w-16 md:h-20 md:w-20" />
          <div className="bloom-arch relative z-[1] aspect-[4/5] w-full overflow-hidden">
            {heroImage ? (
              <SafeImage src={heroImage} alt={`Handmade bouquet by ${brand}`} fill priority />
            ) : (
              <div className="flex h-full items-center justify-center">
                <ChenilleFlower className="h-24 w-24" />
              </div>
            )}
          </div>
        </div>
      </section>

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

      {canBook ? (
        <>
          {/* Build your own */}
          <section className="mx-4 mt-12 md:mx-auto md:max-w-6xl md:px-8">
            <div className="bloom-build">
              <div className="max-w-md">
                <h2 className="bloom-display text-[1.7rem] leading-tight">Make it yours</h2>
                <p className="mt-2 text-[0.95rem] opacity-85">
                  Choose the flowers, the colours and the date. We confirm the price with you on
                  WhatsApp.
                </p>
              </div>
              <div className="bloom-rail -mx-5 mt-4 px-5" aria-label="Flowers you can pick">
                {flowers.slice(0, 12).map((f) => (
                  <span key={f.id} className="bloom-flower-chip">
                    <span aria-hidden>{f.emoji ?? '🌸'}</span>
                    {f.label}
                  </span>
                ))}
              </div>
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <button type="button" onClick={() => openBooking()} className="bloom-btn is-light">
                  Start booking
                </button>
                {cheapestFlower ? (
                  <span className="text-sm opacity-85">Stems from {formatInr(cheapestFlower)}</span>
                ) : null}
              </div>
            </div>
          </section>

          {/* How booking works — a real sequence */}
          <section className="mx-auto mt-12 max-w-6xl px-4 md:px-8" aria-labelledby="bloom-how">
            <h2 id="bloom-how" className="bloom-display text-[1.5rem]">
              How booking works
            </h2>
            <ol className="mt-4 grid gap-3 md:grid-cols-3">
              {[
                [
                  'Pick flowers and colours',
                  'Use the flower button below. It takes about a minute.',
                ],
                ['Confirm on WhatsApp', 'We reply with the final price and a delivery date.'],
                ['We bend, wrap and ship', 'Your bouquet is made by hand and packed for delivery.'],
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
        </>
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

      {/* Why chenille */}
      <section className="mx-auto mt-14 max-w-6xl px-4 md:px-8">
        <ul className="grid gap-4 border-y border-[var(--bloom-line)] py-6 md:grid-cols-3">
          {[
            ['Lasts for years', 'No water, no fading petals. Dust it and it looks new.'],
            ['No pollen', 'Safe to gift to anyone with flower allergies.'],
            ['Bent by hand', 'Every stem is shaped one at a time, so no two are alike.'],
          ].map(([t, d]) => (
            <li key={t} className="flex gap-3">
              <ChenilleFlower className="mt-0.5 h-7 w-7 shrink-0" color="var(--bloom-stem)" />
              <div>
                <p className="font-semibold">{t}</p>
                <p className="text-sm text-[var(--bloom-muted)]">{d}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* Footer */}
      <footer className="mx-auto mt-10 max-w-6xl px-4 text-sm md:px-8">
        <p className="bloom-display text-xl">{brand}</p>
        <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-[var(--bloom-muted)]">
          {wa ? (
            <li>
              <a
                href={`https://wa.me/${wa}`}
                target="_blank"
                rel="noopener noreferrer"
                className="bloom-link"
              >
                WhatsApp us
              </a>
            </li>
          ) : null}
          {store?.supportEmail ? (
            <li>
              <a href={`mailto:${store.supportEmail}`} className="bloom-link">
                {store.supportEmail}
              </a>
            </li>
          ) : null}
          {store?.socialLinks?.instagram ? (
            <li>
              <a
                href={store.socialLinks.instagram}
                target="_blank"
                rel="noopener noreferrer"
                className="bloom-link"
              >
                Instagram
              </a>
            </li>
          ) : null}
          <li>
            <Link href="/track" className="bloom-link">
              Track order
            </Link>
          </li>
          <li>
            <Link href="/returns" className="bloom-link">
              Returns
            </Link>
          </li>
        </ul>
        <p className="mt-4 text-xs text-[var(--bloom-muted)]">
          {store?.codEnabled ? 'Cash on delivery available. ' : ''}
          {store?.freeShippingMin ? `Free shipping over ${formatInr(store.freeShippingMin)}.` : ''}
        </p>
      </footer>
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
