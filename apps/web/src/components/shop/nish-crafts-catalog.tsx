'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, Search } from 'lucide-react';
import { storeApi } from '@/lib/api/store';
import { NishProductTile } from '@/components/shop/nish-product-tile';
import { planesFromCategories, themeIdForStore, homeCopy } from '@/lib/store-theme';
import { cn } from '@/lib/utils';

export function NishCraftsCatalog() {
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
  const copy = homeCopy(store, theme);
  const filterPlanes = useMemo(() => {
    const nonEmpty = new Set(
      categories.filter((c) => (c._count?.products ?? 1) > 0).map((c) => c.slug),
    );
    return planesFromCategories(categories, theme).filter((p) => nonEmpty.has(p.slug));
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
    }, 280);
    return () => clearTimeout(t);
  }, [search, searchParam, category, featured, router]);

  const plane = filterPlanes.find((p) => p.slug === category);
  const title = plane?.title ?? (featured === 'true' ? copy.bestsellers : searchParam ? 'Search' : 'All pieces');
  const subtitle =
    plane?.blurb ??
    (featured === 'true'
      ? 'Studio favourites — handcrafted for your home.'
      : searchParam
        ? `Results for “${searchParam}”`
        : 'Handmade flowers, resin art and gifts.');

  const { data, isLoading } = useQuery({
    queryKey: ['products', category, featured, searchParam, page],
    queryFn: () =>
      storeApi.products({
        category: category || undefined,
        featured: featured || undefined,
        search: searchParam || undefined,
        page: 1,
        limit: 12 * page,
      }),
    placeholderData: (prev) => prev,
  });

  return (
    <div className="nish-shop-shell relative min-h-[60vh] pb-28 pt-[4.75rem] md:pb-12">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(900px_380px_at_0%_0%,rgba(139,115,85,0.07),transparent_55%)]" aria-hidden />

      <div className="relative mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="mb-6 flex items-start gap-3 md:mb-8">
          <Link
            href="/"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-ink/10 bg-white/90 text-ink shadow-sm"
            aria-label="Back home"
          >
            <ArrowLeft size={18} />
          </Link>
          <div>
            <p className="text-2xs font-semibold uppercase tracking-[0.22em] text-leaf">Collection</p>
            <h1 className="font-display text-3xl text-ink md:text-5xl">{title}</h1>
            <p className="mt-1 max-w-xl text-sm text-muted">{subtitle}</p>
          </div>
        </div>

        <div className="sticky top-[4.25rem] z-20 -mx-4 mb-6 border-y border-ink/8 bg-sand/92 px-4 py-3 backdrop-blur-xl sm:mx-0 sm:rounded-2xl sm:border">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex gap-2 overflow-x-auto pb-0.5 [-ms-overflow-style:none] scrollbar-none [&::-webkit-scrollbar]:hidden">
              <FilterChip href="/products" active={!category && !featured && !searchParam}>
                All
              </FilterChip>
              <FilterChip href="/products?featured=true" active={featured === 'true'}>
                Featured
              </FilterChip>
              {filterPlanes.map((c) => (
                <FilterChip
                  key={c.slug}
                  href={`/products?category=${c.slug}`}
                  active={category === c.slug}
                >
                  {c.short}
                </FilterChip>
              ))}
            </div>
            <label className="relative flex w-full items-center lg:max-w-sm">
              <Search size={16} className="pointer-events-none absolute left-3.5 text-muted" />
              <input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search bouquets, resin art, gifts…"
                aria-label="Search products"
                className="w-full rounded-full border-0 bg-white py-2.5 pl-10 pr-4 text-sm ring-1 ring-ink/10 outline-none focus:ring-2 focus:ring-leaf/35"
              />
            </label>
          </div>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 lg:gap-5">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="aspect-3/4 animate-pulse rounded-2xl bg-meadow-deep" />
            ))}
          </div>
        ) : (
          <>
            <p className="mb-4 text-xs text-muted tabular-nums">
              {data?.pagination?.total ?? 0} piece{(data?.pagination?.total ?? 0) === 1 ? '' : 's'}
            </p>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="grid grid-cols-2 gap-x-3 gap-y-8 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-5"
            >
              {(data?.products ?? []).map((p, i) => (
                <NishProductTile key={p.id} product={p} priority={i < 4} />
              ))}
            </motion.div>
            {!data?.products?.length ? (
              <div className="py-20 text-center">
                <p className="font-display text-2xl text-ink">Nothing in this collection</p>
                <p className="mt-2 text-sm text-muted">Try another category or clear search.</p>
                <Link href="/products" className="mt-6 inline-block text-sm font-semibold text-leaf">
                  View all
                </Link>
              </div>
            ) : null}
            {(data?.pagination?.total ?? 0) > (data?.products?.length ?? 0) ? (
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                className="mx-auto mt-10 flex rounded-full border border-ink/15 bg-white px-8 py-3 text-xs font-bold uppercase tracking-[0.14em] text-ink"
                onClick={() => setPage((p) => p + 1)}
              >
                Load more
              </motion.button>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}

function FilterChip({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={cn(
        'shrink-0 rounded-full px-4 py-2 text-[12px] font-semibold transition',
        active ? 'bg-ink text-sand' : 'bg-white/80 text-ink ring-1 ring-ink/10',
      )}
    >
      {children}
    </Link>
  );
}
