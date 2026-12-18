'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { StoreProduct } from '@/lib/api/types';
import { DriedFoodsProductCard } from '@/components/shop/dried-foods-product-card';
import { cn } from '@/lib/utils';

const SCROLL_RAIL =
  'flex gap-4 overflow-x-auto pb-3 scroll-smooth snap-x snap-mandatory [-ms-overflow-style:none] [scrollbar-width:thin] [&::-webkit-scrollbar]:h-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-[var(--dt-saffron)]/40';

export function DriedFoodsProductCarousel({
  products,
  title,
  subtitle,
  seeAllHref,
  seeAllLabel = 'See all →',
  loading = false,
  skeletonCount = 4,
  className,
}: {
  products: StoreProduct[];
  title?: React.ReactNode;
  subtitle?: string;
  seeAllHref?: string;
  seeAllLabel?: string;
  loading?: boolean;
  skeletonCount?: number;
  className?: string;
}) {
  const railRef = useRef<HTMLDivElement>(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);

  const updateScroll = useCallback(() => {
    const el = railRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    setCanLeft(scrollLeft > 6);
    setCanRight(scrollLeft + clientWidth < scrollWidth - 6);
  }, []);

  useEffect(() => {
    updateScroll();
    const el = railRef.current;
    if (!el) return;
    el.addEventListener('scroll', updateScroll, { passive: true });
    const ro = new ResizeObserver(updateScroll);
    ro.observe(el);
    return () => {
      el.removeEventListener('scroll', updateScroll);
      ro.disconnect();
    };
  }, [products, loading, updateScroll]);

  function scroll(dir: 'left' | 'right') {
    const el = railRef.current;
    if (!el) return;
    const card = el.querySelector('article');
    const gap = 16;
    const step = (card?.offsetWidth ?? 220) + gap;
    el.scrollBy({ left: dir === 'left' ? -step * 2 : step * 2, behavior: 'smooth' });
  }

  const showHeader = title || subtitle || seeAllHref;

  return (
    <section className={cn('relative', className)}>
      {showHeader ? (
        <div className="mb-4 flex items-end justify-between gap-4 sm:pr-14">
          <div className="min-w-0">
            {title ? (
              <h2 className="font-display text-[1.5rem] font-bold leading-tight text-[var(--dt-parchment)] sm:text-[1.65rem]">
                {title}
              </h2>
            ) : null}
            {subtitle ? (
              <p className="mt-1 text-[0.88rem] text-[var(--dt-parchment-dim)]">{subtitle}</p>
            ) : null}
          </div>
          {seeAllHref ? (
            <Link
              href={seeAllHref}
              className="shrink-0 font-mono text-[0.78rem] tracking-wide text-[var(--dt-saffron-2)] hover:underline"
            >
              {seeAllLabel}
            </Link>
          ) : null}
        </div>
      ) : null}

      <div className="relative">
        {canLeft ? (
          <button
            type="button"
            aria-label="Scroll left"
            onClick={() => scroll('left')}
            className="absolute -left-3 top-[42%] z-10 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-[var(--dt-parchment)]/20 bg-[var(--dt-crate-2)] text-[var(--dt-parchment)] shadow-lg transition hover:border-[var(--dt-saffron)] hover:text-[var(--dt-saffron-2)] sm:flex"
          >
            <ChevronLeft size={20} />
          </button>
        ) : null}
        {canRight ? (
          <button
            type="button"
            aria-label="Scroll right"
            onClick={() => scroll('right')}
            className="absolute -right-3 top-[42%] z-10 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-[var(--dt-parchment)]/20 bg-[var(--dt-crate-2)] text-[var(--dt-parchment)] shadow-lg transition hover:border-[var(--dt-saffron)] hover:text-[var(--dt-saffron-2)] sm:flex"
          >
            <ChevronRight size={20} />
          </button>
        ) : null}

        <div
          ref={railRef}
          className={cn(SCROLL_RAIL, 'pr-[6vw] sm:pr-0')}
          style={{
            maskImage: canRight
              ? 'linear-gradient(to right, black 92%, transparent 100%)'
              : undefined,
          }}
        >
          {loading
            ? Array.from({ length: skeletonCount }).map((_, i) => (
                <div
                  key={i}
                  className="min-w-[210px] max-w-[240px] shrink-0 snap-start h-[320px] animate-pulse rounded-xl bg-[var(--dt-crate-2)]"
                />
              ))
            : products.map((p) => <DriedFoodsProductCard key={p.id} product={p} compact />)}
        </div>
      </div>

      {!loading && products.length > 0 ? (
        <p className="mt-2 font-mono text-[0.65rem] text-[var(--dt-parchment-dim)] sm:hidden">
          Swipe row to browse →
        </p>
      ) : null}
    </section>
  );
}

/** Match API category slug to static plane slug (dry-fruits-nuts ↔ dry-fruits). */
export function categoryMatchesPlane(catSlug: string, planeSlug: string) {
  if (catSlug === planeSlug) return true;
  if (catSlug.startsWith(`${planeSlug}-`) || catSlug.startsWith(`${planeSlug}_`)) return true;
  if (planeSlug === 'dry-fruits' && /fruit|nut|almond|kaju|anjeer/i.test(catSlug)) return true;
  if (planeSlug === 'dry-vegetables' && /vegetable|dehydrat|okra|bhindi/i.test(catSlug)) return true;
  if (planeSlug === 'dry-meat' && /meat|jerky|sukka/i.test(catSlug)) return true;
  return false;
}
