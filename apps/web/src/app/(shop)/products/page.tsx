'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Search } from 'lucide-react';
import { storeApi } from '@/lib/api/store';
import { ProductCard } from '@/components/shop/product-card';
import { DriedFoodsProductCard } from '@/components/shop/dried-foods-product-card';
import { CATEGORY_PLANES, planeForSlug } from '@/lib/category-planes';
import { planesFromCategories, themeIdForStore } from '@/lib/store-theme';
import { cn } from '@/lib/utils';
import { SuspenseBoundary } from '@/components/suspense-boundary';
import { AmrAgroCatalog } from '@/components/shop/amr-agro-catalog';
import { HexBeeCatalogPage } from '@/components/shop/hexbee/HexBeeCatalogPage';
import { NishCraftsCatalog } from '@/components/shop/nish-crafts-catalog';

function CatalogInner() {
  const router = useRouter();
  const params = useSearchParams();
  const category = params.get('category') ?? '';
  const featured = params.get('featured') ?? '';
  const searchParam = params.get('search') ?? '';
  const [search, setSearch] = useState(searchParam);
  const [page, setPage] = useState(1);

  const { data: store } = useQuery({ queryKey: ['store-config'], queryFn: storeApi.config });
  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: storeApi.categories,
  });
  const theme = themeIdForStore(store);
  const filterPlanes = useMemo(() => {
    const fromApi = planesFromCategories(categories, theme);
    if (fromApi.length) return fromApi;
    if (theme === 'dried-foods') {
      return CATEGORY_PLANES.map((p) => ({
        slug: p.slug,
        short: p.short,
        title: p.title,
        blurb: p.blurb,
      }));
    }
    return fromApi;
  }, [categories, theme]);

  useEffect(() => {
    setSearch(searchParam);
    setPage(1);
  }, [searchParam, category, featured]);

  useEffect(() => {
    const t = setTimeout(() => {
      if (search === searchParam) return;
      const q = new URLSearchParams();
      if (category) q.set('category', category);
      if (featured) q.set('featured', featured);
      if (search.trim()) q.set('search', search.trim());
      router.replace(`/products${q.toString() ? `?${q}` : ''}`);
    }, 320);
    return () => clearTimeout(t);
  }, [search, searchParam, category, featured, router]);

  const plane =
    filterPlanes.find((p) => p.slug === category) ?? planeForSlug(category);

  const { data, isLoading } = useQuery({
    queryKey: ['products', category, featured, searchParam, page],
    queryFn: () =>
      storeApi.products({
        category: category || undefined,
        featured: featured || undefined,
        search: searchParam || undefined,
        page,
        limit: 12,
      }),
  });

  const title = plane?.title ?? (featured === 'true' ? 'Featured' : 'Shop all');
  const subtitle =
    plane?.blurb ??
    (featured === 'true'
      ? theme === 'home-decor'
        ? 'Studio favourites — handcrafted for your home.'
        : 'Customer favourites with one-tap add.'
      : theme === 'home-decor'
        ? 'Browse wall art, resin, lippan & pipe-cleaner pieces.'
        : 'Dry vegetables, fruits & meat — search and add.');

  const isCrate = theme === 'dried-foods';

  if (theme === 'hexbee') {
    return (
      <SuspenseBoundary>
        <HexBeeCatalogPage />
      </SuspenseBoundary>
    );
  }

  if (theme === 'farm-mill') {
    return <AmrAgroCatalog />;
  }

  if (theme === 'home-decor') {
    return <NishCraftsCatalog />;
  }

  return (
    <div
      className={cn(
        'mx-auto max-w-6xl px-3 py-3 sm:px-6 sm:py-10',
        theme === 'dried-foods' && 'dried-foods-catalog max-w-none px-[6vw] py-6',
      )}
    >
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="mb-3 md:mb-8"
      >
        <p
          className={cn(
            'hidden text-xs font-semibold uppercase tracking-[0.18em] md:block',
            isCrate ? 'font-mono text-[var(--dt-pista)]' : 'text-leaf',
          )}
        >
          Catalog
        </p>
        <h1
          className={cn(
            'font-display text-2xl md:mt-2 md:text-5xl',
            isCrate ? 'font-bold text-[var(--dt-parchment)]' : 'text-forest',
          )}
        >
          {title}
        </h1>
        <p className={cn('mt-1 hidden max-w-xl md:mt-2 md:block', isCrate ? 'text-[var(--dt-parchment-dim)]' : 'text-muted')}>
          {subtitle}
        </p>
      </motion.div>

      {/* Sticky search + filters */}
      <div
        className={cn(
          'sticky z-30 -mx-3 mb-4 border-y px-3 py-2.5 backdrop-blur-xl sm:mx-0 sm:mb-8 sm:rounded-2xl sm:border sm:px-4 sm:py-3',
          isCrate
            ? 'top-14 border-[var(--dt-parchment)]/15 bg-[var(--dt-crate-2)]/95 sm:top-16'
            : 'top-14 border-forest/10 bg-sand/95 sm:top-16',
        )}
      >
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5 [-ms-overflow-style:none] scrollbar-none lg:pb-0 [&::-webkit-scrollbar]:hidden">
            <FilterChip href="/products" active={!category && !featured && !searchParam} isCrate={isCrate}>
              All
            </FilterChip>
            <FilterChip href="/products?featured=true" active={featured === 'true'} isCrate={isCrate}>
              Featured
            </FilterChip>
            {filterPlanes.map((c) => (
              <FilterChip
                key={c.slug}
                href={`/products?category=${c.slug}`}
                active={category === c.slug}
                isCrate={isCrate}
              >
                {c.short}
              </FilterChip>
            ))}
          </div>

          <label className="relative flex w-full items-center md:max-w-md">
            <Search
              size={16}
              className={cn(
                'pointer-events-none absolute left-3.5',
                isCrate ? 'text-[var(--dt-parchment-dim)]' : 'text-forest/50',
              )}
            />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search products…"
              enterKeyHint="search"
              className={cn(
                'w-full rounded-2xl border-0 py-2.5 pl-10 pr-4 text-[15px] shadow-sm outline-hidden md:rounded-full md:text-sm',
                isCrate
                  ? 'bg-[var(--dt-crate-3)] text-[var(--dt-parchment)] ring-1 ring-[var(--dt-parchment)]/15 focus:ring-2 focus:ring-[var(--dt-saffron)]/40'
                  : 'bg-white ring-1 ring-forest/10 focus:ring-2 focus:ring-leaf/40 md:border md:border-forest/15',
              )}
            />
          </label>
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 md:gap-3 lg:grid-cols-4 lg:gap-5">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="animate-pulse overflow-hidden rounded-2xl bg-white/50 ring-1 ring-forest/8">
              <div className="aspect-square bg-meadow-deep md:aspect-[4/5]" />
              <div className="space-y-2 p-3">
                <div className="h-3 w-1/3 rounded bg-sand-deep" />
                <div className="h-4 w-2/3 rounded bg-sand-deep" />
                <div className="h-8 rounded-xl bg-sand-deep" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <>
          <p className="mb-3 text-[12px] text-muted md:mb-4 md:text-sm">
            {data?.pagination?.total ?? 0} product
            {(data?.pagination?.total ?? 0) === 1 ? '' : 's'}
            {searchParam ? ` for “${searchParam}”` : ''}
          </p>
          <div
            className={cn(
              'grid grid-cols-2 gap-2.5 md:grid-cols-3 md:gap-3 lg:grid-cols-4 lg:gap-5',
              theme === 'dried-foods' &&
                'grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-5',
            )}
          >
            {(data?.products ?? []).map((p, i) =>
              theme === 'dried-foods' ? (
                <DriedFoodsProductCard key={p.id} product={p} />
              ) : (
                <ProductCard
                  key={p.id}
                  product={p}
                  index={i}
                  compact
                  gallery={false}
                />
              ),
            )}
          </div>
          {!data?.products?.length && (
            <div className="py-20 text-center">
              <p className="font-display text-2xl text-forest">Nothing here yet</p>
              <p className="mt-2 text-muted">Try another category or clear search.</p>
              <Link href="/products" className="mt-6 inline-block text-sm font-semibold text-leaf">
                Reset filters
              </Link>
            </div>
          )}
          {(data?.pagination?.totalPages ?? 0) > 1 && (
            <div className="mt-8 flex justify-center gap-2 md:mt-10">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="rounded-full border border-forest/20 px-4 py-2 text-sm disabled:opacity-40"
              >
                Previous
              </button>
              <span className="px-3 py-2 text-sm text-muted">
                {page} / {data?.pagination.totalPages}
              </span>
              <button
                type="button"
                disabled={page >= (data?.pagination.totalPages ?? 1)}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-full border border-forest/20 px-4 py-2 text-sm disabled:opacity-40"
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function FilterChip({
  href,
  active,
  children,
  isCrate = false,
}: {
  href: string;
  active: boolean;
  children: React.ReactNode;
  isCrate?: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn(
        'shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium transition',
        isCrate
          ? active
            ? 'bg-[var(--dt-saffron)] font-semibold text-[var(--dt-ink)]'
            : 'border border-[var(--dt-parchment)]/25 text-[var(--dt-parchment)] hover:border-[var(--dt-saffron-2)] hover:text-[var(--dt-saffron-2)]'
          : active
            ? 'bg-forest text-sand shadow-sm shadow-forest/20'
            : 'bg-white/70 text-ink ring-1 ring-forest/10 hover:bg-meadow-deep',
      )}
    >
      {children}
    </Link>
  );
}

export default function ProductsPage() {
  return (
    <SuspenseBoundary fallback={<div className="p-10 text-center text-muted">Loading…</div>}>
      <CatalogInner />
    </SuspenseBoundary>
  );
}
