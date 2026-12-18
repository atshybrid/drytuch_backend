'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { storeApi } from '@/lib/api/store';
import { DriedFoodsNav } from '@/components/shop/dried-foods-nav';
import {
  DriedFoodsProductCarousel,
  categoryMatchesPlane,
} from '@/components/shop/dried-foods-product-carousel';
import { SafeImage } from '@/components/ui/safe-image';
import { CATEGORY_PLANES } from '@/lib/category-planes';
import { planesFromCategories, homeCopy, themeIdForStore } from '@/lib/store-theme';
import { formatInr } from '@/lib/utils';
import { cn } from '@/lib/utils';

const TESTIMONIALS = [
  {
    stars: '★★★★★',
    text: 'Almonds are genuinely fresh, not stale like supermarket packs. Reseal pouch is a nice touch.',
    who: 'Priya R., Hyderabad · Verified Buyer',
  },
  {
    stars: '★★★★★',
    text: 'Dehydrated okra turned out great for quick curries. Repeat customer now.',
    who: 'Kiran M., Vijayawada · Verified Buyer',
  },
  {
    stars: '★★★★☆',
    text: 'Delivery was quick, COD worked smoothly. Quality is consistently good.',
    who: 'Sunitha K., Bengaluru · Verified Buyer',
  },
] as const;

const FILTER_TABS = [
  { id: 'all', label: 'All' },
  { id: 'dry-fruits', label: 'Dry Fruits & Nuts' },
  { id: 'dry-vegetables', label: 'Dehydrated Veg & Fruit' },
  { id: 'dry-meat', label: 'Dry Meat' },
] as const;

type FilterId = (typeof FILTER_TABS)[number]['id'];

type PlaneLike = {
  slug: string;
  short: string;
  title: string;
  blurb: string;
  cover?: string;
};

/** Harvest-crate landing for DryTuch / sun-dried ecommerce. */
export function DriedFoodsHome() {
  const [filter, setFilter] = useState<FilterId>('all');

  const { data: store } = useQuery({ queryKey: ['store-config'], queryFn: storeApi.config });
  const { data: featured, isLoading: featuredLoading } = useQuery({
    queryKey: ['products', 'featured'],
    queryFn: () => storeApi.products({ featured: 'true', limit: 12 }),
  });
  const { data: catalog, isLoading: catalogLoading } = useQuery({
    queryKey: ['products', 'home-catalog'],
    queryFn: () => storeApi.products({ limit: 48 }),
  });
  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: storeApi.categories,
  });

  const theme = themeIdForStore(store);
  const copy = homeCopy(store, theme);
  const brand = store?.brandName || store?.name || 'DryTuch';

  const planes = useMemo((): PlaneLike[] => {
    const fromApi = planesFromCategories(categories, theme);
    if (fromApi.length) return fromApi;
    return CATEGORY_PLANES.map((p) => ({
      slug: p.slug,
      short: p.short,
      title: p.title,
      blurb: p.blurb,
      cover: p.cover,
    }));
  }, [categories, theme]);

  const allProducts = catalog?.products ?? [];
  const hotPicks = featured?.products?.length
    ? featured.products.slice(0, 8)
    : allProducts.slice(0, 8);

  const aisles = useMemo(() => {
    const grouped = planes
      .map((plane) => ({
        plane,
        products: allProducts.filter((p) => categoryMatchesPlane(p.category.slug, plane.slug)),
      }))
      .filter((a) => a.products.length > 0);

    const matchedIds = new Set(grouped.flatMap((a) => a.products.map((p) => p.id)));
    const rest = allProducts.filter((p) => !matchedIds.has(p.id));
    if (rest.length > 0) {
      grouped.push({
        plane: {
          slug: 'more',
          short: 'More',
          title: 'More from the crate',
          blurb: 'Handpicked sun-dried essentials',
        },
        products: rest,
      });
    }
    return grouped;
  }, [planes, allProducts]);

  const filtered = useMemo(() => {
    if (filter === 'all') return [];
    return allProducts.filter((p) => categoryMatchesPlane(p.category.slug, filter));
  }, [allProducts, filter]);

  const activePlane = planes.find((p) => p.slug === filter);

  const heroProducts = hotPicks.slice(0, 3);
  const pouchStyles = [
    'bg-[var(--dt-saffron-2)] top-0 left-[8%] -rotate-6 z-[3] w-[180px] h-[220px]',
    'bg-[var(--dt-pista)] top-[55px] right-[6%] rotate-6 z-[2] w-[160px] h-[200px]',
    'bg-[var(--dt-tamarind)] bottom-0 left-[32%] rotate-2 z-[1] w-[145px] h-[180px] text-[var(--dt-parchment)]',
  ];

  return (
    <div className="dried-foods-shell relative text-[var(--dt-parchment)]">
      <div
        className="pointer-events-none fixed inset-0 z-0 opacity-40"
        style={{
          backgroundImage:
            'repeating-linear-gradient(90deg, rgba(0,0,0,0.12) 0px, rgba(0,0,0,0.12) 1px, transparent 1px, transparent 90px), repeating-linear-gradient(0deg, rgba(0,0,0,0.10) 0px, rgba(0,0,0,0.10) 1px, transparent 1px, transparent 90px)',
        }}
        aria-hidden
      />

      <div className="relative z-[1]">
        <DriedFoodsNav />

        {/* Hero */}
        <section className="grid items-center gap-10 px-[6vw] py-[6vh] lg:grid-cols-[1.1fr_0.9fr]">
          <div>
            <p className="mb-4 flex items-center gap-2.5 font-mono text-[0.76rem] uppercase tracking-[2px] text-[var(--dt-saffron-2)]">
              <span className="text-[var(--dt-tamarind)]">◆</span>
              Sun-dried · Slow-processed · Zero preservatives
            </p>
            <h1 className="font-display text-[clamp(2.3rem,4.6vw,4rem)] font-bold leading-[1.03] tracking-tight text-[var(--dt-parchment)]">
              Straight from the
              <br />
              <em className="font-normal not-italic text-[var(--dt-saffron-2)]">farm crate</em>
              <br />
              to your kitchen jar.
            </h1>
            <p className="mt-5 max-w-[480px] text-[1.02rem] leading-relaxed text-[var(--dt-parchment-dim)]">
              {copy.tagline}
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-4">
              <a
                href="#catalog"
                className="rounded-sm bg-[var(--dt-saffron)] px-7 py-4 text-[0.92rem] font-bold text-[var(--dt-ink)] shadow-[4px_4px_0_var(--dt-tamarind)] transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[6px_6px_0_var(--dt-tamarind)]"
              >
                Shop the Crate
              </a>
              <Link
                href="/products"
                className="rounded-sm border border-[var(--dt-parchment)]/35 px-5 py-3.5 text-[0.9rem] font-semibold text-[var(--dt-parchment)] transition hover:border-[var(--dt-saffron-2)] hover:text-[var(--dt-saffron-2)]"
              >
                Browse catalog →
              </Link>
            </div>
            {store ? (
              <p className="mt-4 font-mono text-[0.72rem] text-[var(--dt-parchment-dim)]">
                Free shipping on orders above {formatInr(store.freeShippingMin)}
              </p>
            ) : null}
          </div>

          <div className="relative mx-auto flex h-[280px] w-full max-w-md items-center justify-center sm:h-[380px]">
            {heroProducts.length > 0
              ? heroProducts.map((p, i) => (
                  <Link
                    key={p.id}
                    href={`/products/${p.slug}`}
                    className={cn(
                      'pouch-card absolute flex flex-col items-center justify-center rounded-[18px_18px_40%_40%/18px_18px_60%_60%] border border-black/15 text-center shadow-[0_20px_40px_rgba(0,0,0,0.4)]',
                      pouchStyles[i] ?? pouchStyles[0],
                      i === 2 && '[&_.pouch-name]:text-[var(--dt-parchment)] [&_.pouch-wt]:text-[var(--dt-parchment)]',
                    )}
                  >
                    {p.image ? (
                      <div className="relative mb-2 h-20 w-20 overflow-hidden rounded-2xl bg-black/10 p-1">
                        <SafeImage
                          src={p.image}
                          alt=""
                          fill
                          fit="contain"
                          className="transition group-hover:scale-105"
                        />
                      </div>
                    ) : (
                      <span className="mb-2 text-[2.2rem]">🌰</span>
                    )}
                    <span className="pouch-name font-display text-base font-bold text-[var(--dt-ink)] line-clamp-2 px-2">
                      {p.name}
                    </span>
                    {p.weight ? (
                      <span className="pouch-wt mt-0.5 font-mono text-[0.66rem] text-[var(--dt-ink)]/65">
                        {p.weight}{p.unit || 'g'} PACK
                      </span>
                    ) : null}
                  </Link>
                ))
              : (
                <>
                  <div className={cn('pouch-card absolute flex flex-col items-center justify-center', pouchStyles[0])}>
                    <span className="text-[2.2rem]">🌰</span>
                    <span className="font-display font-bold text-[var(--dt-ink)]">Dry Fruits</span>
                  </div>
                  <div className={cn('pouch-card absolute flex flex-col items-center justify-center', pouchStyles[1])}>
                    <span className="text-[2.2rem]">🥭</span>
                    <span className="font-display font-bold text-[var(--dt-ink)]">Dehydrated</span>
                  </div>
                  <div className={cn('pouch-card absolute flex flex-col items-center justify-center', pouchStyles[2])}>
                    <span className="text-[2.2rem]">🫘</span>
                    <span className="font-display font-bold">Sun-dried</span>
                  </div>
                </>
              )}
          </div>
        </section>

        {/* Trust strip */}
        <div
          className="flex flex-wrap justify-between gap-4 border-y border-dashed border-[var(--dt-parchment)]/25 px-[6vw] py-5 font-mono text-[0.75rem] text-[var(--dt-parchment-dim)]"
        >
          <div><span className="mr-1.5 text-[var(--dt-saffron-2)]">✓</span>Lab-tested quality</div>
          <div><span className="mr-1.5 text-[var(--dt-saffron-2)]">✓</span>Direct from farms</div>
          <div><span className="mr-1.5 text-[var(--dt-saffron-2)]">✓</span>Reseal-lock pouches</div>
          <div><span className="mr-1.5 text-[var(--dt-saffron-2)]">✓</span>COD pan-India</div>
        </div>

        {/* Hot sales carousel */}
        <section className="px-[6vw] pb-2 pt-8">
          <DriedFoodsProductCarousel
            title={
              <>
                🔥 Hot Right <span className="font-normal italic text-[var(--dt-saffron-2)]">Now</span>
              </>
            }
            seeAllHref="#catalog"
            seeAllLabel="View full catalog →"
            products={hotPicks}
            loading={featuredLoading && !hotPicks.length}
          />
        </section>

        {/* Catalog — aisle carousels */}
        <section id="catalog" className="px-[6vw] py-[5vh] pb-[8vh]">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <h2 className="font-display text-[1.9rem] font-bold text-[var(--dt-parchment)]">
              Pick your <span className="font-normal italic text-[var(--dt-saffron-2)]">crate</span>
            </h2>
            <div className="flex flex-wrap gap-2">
              {FILTER_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={cn(
                    'rounded-full border px-4 py-2 text-[0.84rem] font-semibold transition',
                    filter === tab.id
                      ? 'border-[var(--dt-saffron)] bg-[var(--dt-saffron)] text-[var(--dt-ink)]'
                      : 'border-[var(--dt-parchment)]/30 text-[var(--dt-parchment-dim)] hover:border-[var(--dt-saffron)] hover:text-[var(--dt-parchment)]',
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {planes.length > 0 ? (
            <div className="mb-10 flex gap-4 overflow-x-auto pb-2 snap-x snap-mandatory scroll-smooth [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {planes.slice(0, 3).map((plane) => (
                <Link
                  key={plane.slug}
                  href={`/products?category=${plane.slug}`}
                  className="group relative min-w-[min(280px,78vw)] shrink-0 snap-start overflow-hidden rounded-lg border border-[var(--dt-parchment)]/10 bg-[var(--dt-crate-2)] transition hover:border-[var(--dt-saffron)]/40 sm:min-w-[300px]"
                >
                  {plane.cover ? (
                    <div className="relative aspect-[16/9] overflow-hidden bg-[var(--dt-crate-3)]">
                      <SafeImage
                        src={plane.cover}
                        alt=""
                        fill
                        fit="cover"
                        className="opacity-85 transition duration-500 group-hover:scale-105 group-hover:opacity-100"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[var(--dt-crate-2)] via-[var(--dt-crate-2)]/40 to-transparent" />
                    </div>
                  ) : null}
                  <div className="p-4">
                    <p className="font-mono text-[0.62rem] uppercase tracking-wide text-[var(--dt-pista)]">
                      Category
                    </p>
                    <p className="mt-1 font-display text-xl font-semibold text-[var(--dt-parchment)] group-hover:text-[var(--dt-saffron-2)]">
                      {plane.title}
                    </p>
                    <p className="mt-1 text-sm text-[var(--dt-parchment-dim)]">{plane.blurb}</p>
                  </div>
                </Link>
              ))}
            </div>
          ) : null}

          {filter === 'all' ? (
            <div className="space-y-10">
              {catalogLoading && !allProducts.length
                ? Array.from({ length: 2 }).map((_, i) => (
                    <DriedFoodsProductCarousel key={i} loading skeletonCount={5} products={[]} />
                  ))
                : aisles.map((aisle) => (
                    <DriedFoodsProductCarousel
                      key={aisle.plane.slug}
                      title={aisle.plane.title}
                      subtitle={aisle.plane.blurb}
                      seeAllHref={`/products?category=${aisle.plane.slug}`}
                      products={aisle.products}
                    />
                  ))}
            </div>
          ) : filtered.length === 0 ? (
            <p className="py-12 text-center text-[var(--dt-parchment-dim)]">
              No products in this aisle yet.{' '}
              <button
                type="button"
                onClick={() => setFilter('all')}
                className="text-[var(--dt-saffron-2)] underline"
              >
                Browse all aisles
              </button>
            </p>
          ) : (
            <DriedFoodsProductCarousel
              title={activePlane?.title ?? FILTER_TABS.find((t) => t.id === filter)?.label}
              subtitle={activePlane?.blurb}
              seeAllHref={`/products?category=${filter}`}
              seeAllLabel="Full catalog →"
              products={filtered}
              loading={catalogLoading}
            />
          )}

          <div className="mt-10 text-center">
            <Link
              href="/products"
              className="inline-flex rounded-sm border border-[var(--dt-parchment)]/30 px-6 py-3 text-[0.9rem] font-semibold text-[var(--dt-parchment)] transition hover:border-[var(--dt-saffron-2)] hover:text-[var(--dt-saffron-2)]"
            >
              View complete shop →
            </Link>
          </div>
        </section>

        {/* Testimonials */}
        <section className="px-[6vw] py-[6vh]">
          <div className="mb-6">
            <h2 className="font-display text-[1.9rem] font-bold text-[var(--dt-parchment)]">
              What buyers <span className="font-normal italic text-[var(--dt-saffron-2)]">say</span>
            </h2>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {TESTIMONIALS.map((t) => (
              <div
                key={t.who}
                className="rounded-[10px] border border-[var(--dt-parchment)]/10 bg-[var(--dt-crate-2)] p-5"
              >
                <span className="mb-2 block text-[var(--dt-saffron-2)] tracking-wider">{t.stars}</span>
                <p className="text-[0.88rem] leading-relaxed text-[var(--dt-parchment-dim)]">{t.text}</p>
                <p className="mt-3 font-mono text-[0.72rem] text-[var(--dt-saffron-2)]">— {t.who}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Footer */}
        <footer
          className="flex flex-wrap justify-between gap-4 border-t border-[var(--dt-parchment)]/12 px-[6vw] py-11 pb-28 text-[0.8rem] text-[var(--dt-parchment-dim)] md:pb-11"
        >
          <div className="font-display text-lg font-black text-[var(--dt-parchment)]">{brand}</div>
          <div className="flex flex-wrap gap-4">
            <Link href="/products" className="hover:text-[var(--dt-saffron-2)]">Shop</Link>
            <Link href="/track" className="hover:text-[var(--dt-saffron-2)]">Track order</Link>
            <Link href="/account" className="hover:text-[var(--dt-saffron-2)]">Account</Link>
          </div>
          <div>© {new Date().getFullYear()} {brand}. Sun-dried goodness.</div>
        </footer>
      </div>
    </div>
  );
}
