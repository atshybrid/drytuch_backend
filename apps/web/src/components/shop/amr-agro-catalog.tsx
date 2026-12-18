'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, Search, SlidersHorizontal } from 'lucide-react';
import { storeApi } from '@/lib/api/store';
import { planesFromCategories, themeIdForStore } from '@/lib/store-theme';
import { cn } from '@/lib/utils';
import { AmrAgroProductCard } from '@/components/shop/amr-agro-product-card';

export function AmrAgroCatalog() {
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
  const filterPlanes = useMemo(
    () => planesFromCategories(categories, theme),
    [categories, theme],
  );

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
  const title = plane?.title ?? (featured === 'true' ? 'Featured' : searchParam ? 'Search' : 'Shop');
  const subtitle =
    plane?.blurb ??
    (searchParam
      ? `Results for “${searchParam}”`
      : 'Farm spices & staples — add to bag in one tap.');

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

  return (
    <div className="amr-app-hero relative min-h-[60vh] pb-24 lg:pb-10">
      <div className="amr-hero-mesh pointer-events-none absolute inset-0" aria-hidden />

      <div className="relative mx-auto max-w-6xl px-4 pt-2 sm:px-6 lg:px-8">
        <div className="mb-4 flex items-center gap-3">
          <Link
            href="/"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-forest/12 bg-white/90 text-forest shadow-sm"
            aria-label="Back home"
          >
            <ArrowLeft size={18} />
          </Link>
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-display text-2xl text-forest-deep">{title}</h1>
            <p className="truncate text-sm text-muted">{subtitle}</p>
          </div>
        </div>

        <label className="relative flex h-12 items-center gap-2 rounded-2xl border border-forest/12 bg-white/95 px-3 shadow-sm">
          <Search size={18} className="shrink-0 text-forest/45" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search spices, masala, pack size…"
            enterKeyHint="search"
            className="min-w-0 flex-1 bg-transparent text-[15px] outline-hidden"
          />
          {search ? (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="text-xs font-semibold text-sun-deep"
            >
              Clear
            </button>
          ) : null}
        </label>

        <div className="mt-3 flex items-center gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-muted">
            <SlidersHorizontal size={12} />
            Filter
          </span>
          <FilterChip href="/products" active={!category && !featured && !searchParam}>All</FilterChip>
          <FilterChip href="/products?featured=true" active={featured === 'true'}>Featured</FilterChip>
          {filterPlanes.map((c) => (
            <FilterChip key={c.slug} href={`/products?category=${c.slug}`} active={category === c.slug}>
              {c.short}
            </FilterChip>
          ))}
        </div>

        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="mt-4 text-xs text-muted"
        >
          {isLoading ? 'Loading…' : `${data?.pagination?.total ?? 0} products`}
        </motion.p>

        {isLoading ? (
          <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="animate-pulse rounded-[1.25rem] bg-white/60 p-3 ring-1 ring-forest/8">
                <div className="aspect-[4/5] rounded-xl bg-meadow" />
                <div className="mt-3 h-4 rounded bg-meadow" />
              </div>
            ))}
          </div>
        ) : (
          <>
            <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
              {(data?.products ?? []).map((p, i) => (
                <AmrAgroProductCard key={p.id} product={p} index={i} />
              ))}
            </div>
            {!data?.products?.length && (
              <div className="mt-16 rounded-2xl border border-dashed border-forest/20 bg-white/60 px-6 py-14 text-center">
                <p className="font-display text-xl text-forest">No matches</p>
                <p className="mt-2 text-sm text-muted">Try another word or category.</p>
                <Link href="/products" className="mt-6 inline-block text-sm font-semibold text-sun-deep">
                  Reset filters
                </Link>
              </div>
            )}
            {(data?.pagination?.totalPages ?? 0) > 1 && (
              <div className="mt-8 flex justify-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="rounded-full border border-forest/20 bg-white px-4 py-2 text-sm disabled:opacity-40"
                >
                  Prev
                </button>
                <span className="px-3 py-2 text-sm text-muted">
                  {page} / {data?.pagination.totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= (data?.pagination.totalPages ?? 1)}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded-full border border-forest/20 bg-white px-4 py-2 text-sm disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            )}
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
        'shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition',
        active
          ? 'bg-forest text-white shadow-sm'
          : 'bg-white/80 text-forest ring-1 ring-forest/12',
      )}
    >
      {children}
    </Link>
  );
}
