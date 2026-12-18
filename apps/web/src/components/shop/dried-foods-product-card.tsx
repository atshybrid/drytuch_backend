'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { StoreProduct } from '@/lib/api/types';
import { formatInr, discountPercent, cn } from '@/lib/utils';
import { SafeImage } from '@/components/ui/safe-image';
import { trackMetaAddToCart } from '@/lib/meta-pixel-events';
import { useCart, originFromEvent } from '@/store/cart';

export function DriedFoodsProductCard({
  product,
  compact = false,
}: {
  product: StoreProduct;
  compact?: boolean;
}) {
  const add = useCart((s) => s.add);
  const out = product.stock <= 0;
  const low = product.stock > 0 && product.stock <= 5;
  const [justAdded, setJustAdded] = useState(false);
  const discount =
    product.compareAt && product.compareAt > product.price
      ? discountPercent(product.price, product.compareAt) ?? 0
      : 0;

  useEffect(() => {
    if (!justAdded) return;
    const t = setTimeout(() => setJustAdded(false), 2200);
    return () => clearTimeout(t);
  }, [justAdded]);

  function quickAdd(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (out || justAdded) return;
    add(
      {
        productId: product.id,
        slug: product.slug,
        name: product.name,
        price: product.price,
        image: product.image,
        stock: product.stock,
      },
      1,
      originFromEvent(e),
    );
    trackMetaAddToCart({
      productId: product.id,
      name: product.name,
      price: product.price,
      quantity: 1,
    });
    setJustAdded(true);
  }

  return (
    <article
      className={cn(
        'group flex flex-col overflow-hidden rounded-xl border border-[var(--dt-parchment)]/12 bg-[var(--dt-crate-2)] shadow-[0_8px_24px_rgba(0,0,0,0.22)] transition duration-300 hover:-translate-y-1 hover:border-[var(--dt-saffron)]/45 hover:shadow-[0_14px_32px_rgba(0,0,0,0.35)]',
        compact && 'min-w-[210px] max-w-[240px] shrink-0 snap-start scroll-snap-align-start',
      )}
    >
      <Link href={`/products/${product.slug}`} className="block">
        <div
          className={cn(
            'relative overflow-hidden bg-gradient-to-b from-[#4a311e] to-[var(--dt-crate-3)]',
            compact ? 'aspect-[4/5]' : 'aspect-[4/5]',
          )}
        >
          {product.image ? (
            <SafeImage
              src={product.image}
              alt={product.name}
              fill
              fit="contain"
              className="p-3 sm:p-4 transition duration-500 group-hover:scale-[1.04]"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-4xl" aria-hidden>
              🥜
            </div>
          )}

          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-[var(--dt-crate-3)]/90 to-transparent"
            aria-hidden
          />

          {product.featured ? (
            <span
              className="absolute left-2.5 top-2.5 z-10 rounded-sm bg-[var(--dt-saffron)] px-2 py-1 font-mono text-[0.6rem] font-bold uppercase tracking-wide text-[var(--dt-ink)] shadow-sm"
            >
              Bestseller
            </span>
          ) : low ? (
            <span
              className="absolute left-2.5 top-2.5 z-10 rounded-sm bg-[var(--dt-danger)] px-2 py-1 font-mono text-[0.6rem] font-bold uppercase tracking-wide text-[var(--dt-parchment)]"
            >
              Low stock
            </span>
          ) : null}

          {discount > 0 ? (
            <span
              className="absolute right-2.5 top-2.5 z-10 rounded-sm bg-[var(--dt-tamarind)] px-1.5 py-1 font-mono text-[0.65rem] font-bold text-[var(--dt-parchment)]"
            >
              {discount}% OFF
            </span>
          ) : null}

          {out ? (
            <span
              className="absolute inset-x-3 bottom-3 z-10 rounded-md bg-black/55 px-2 py-1.5 text-center font-mono text-[0.68rem] font-semibold uppercase tracking-wide text-[var(--dt-parchment)]"
            >
              Out of stock
            </span>
          ) : null}
        </div>
      </Link>

      <div className="flex flex-1 flex-col gap-2.5 p-3.5 sm:p-4">
        <Link href={`/products/${product.slug}`} className="min-w-0">
          <h3 className="line-clamp-2 font-display text-[0.98rem] font-semibold leading-snug text-[var(--dt-parchment)] group-hover:text-[var(--dt-saffron-2)] sm:text-[1.05rem]">
            {product.name}
          </h3>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {product.weight ? (
            <span className="rounded-sm bg-[var(--dt-crate-3)] px-2 py-0.5 font-mono text-[0.65rem] text-[var(--dt-parchment-dim)]">
              {product.weight}{product.unit || 'g'}
            </span>
          ) : null}
          {low && !out ? (
            <span className="font-mono text-[0.65rem] text-[var(--dt-tamarind-2)]">
              Only {product.stock} left
            </span>
          ) : null}
        </div>

        <div className="flex items-baseline gap-2">
          <span className="font-mono text-[1.15rem] font-extrabold text-[var(--dt-saffron-2)]">
            {formatInr(product.price)}
          </span>
          {product.compareAt && product.compareAt > product.price ? (
            <span className="font-mono text-[0.78rem] text-[var(--dt-parchment-dim)] line-through">
              {formatInr(product.compareAt)}
            </span>
          ) : null}
        </div>

        <div className="mt-auto flex gap-2 pt-1">
          <button
            type="button"
            disabled={out}
            onClick={quickAdd}
            className={cn(
              'flex-1 rounded-md py-2.5 text-[0.78rem] font-bold transition active:scale-[0.98]',
              justAdded
                ? 'bg-[var(--dt-pista)] text-[var(--dt-ink)]'
                : out
                  ? 'bg-[var(--dt-crate-3)] text-[var(--dt-parchment-dim)]'
                  : 'bg-[var(--dt-saffron)] text-[var(--dt-ink)] hover:bg-[var(--dt-saffron-2)]',
            )}
          >
            {out ? 'Notify later' : justAdded ? 'In Bill ✓' : 'Add to Bill'}
          </button>
          <Link
            href={`/products/${product.slug}`}
            className="rounded-md border border-[var(--dt-parchment)]/25 px-3 py-2.5 text-center text-[0.78rem] font-semibold text-[var(--dt-parchment-dim)] transition hover:border-[var(--dt-saffron-2)] hover:text-[var(--dt-saffron-2)]"
          >
            View
          </Link>
        </div>
      </div>
    </article>
  );
}
