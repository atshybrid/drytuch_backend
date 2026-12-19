'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Check, Plus } from 'lucide-react';
import type { StoreProduct } from '@/lib/api/types';
import { SafeImage } from '@/components/ui/safe-image';
import { trackMetaAddToCart } from '@/lib/meta-pixel-events';
import { useCart, originFromEvent } from '@/store/cart';
import { cn, discountPercent, formatInr } from '@/lib/utils';

/** Catalog names are pasted from Instagram captions — drop markdown bold and emoji. */
export function cleanProductName(name: string): string {
  return name
    .replace(/\*\*/g, '')
    .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function NishProductTile({
  product,
  priority = false,
}: {
  product: StoreProduct;
  priority?: boolean;
}) {
  const add = useCart((s) => s.add);
  const [added, setAdded] = useState(false);
  const out = product.stock <= 0;
  const name = cleanProductName(product.name);
  const off = discountPercent(product.price, product.compareAt);

  useEffect(() => {
    if (!added) return;
    const t = setTimeout(() => setAdded(false), 2200);
    return () => clearTimeout(t);
  }, [added]);

  function onAdd(e: React.MouseEvent) {
    e.preventDefault();
    if (out) return;
    add(
      {
        productId: product.id,
        slug: product.slug,
        name,
        price: product.price,
        image: product.image,
        stock: product.stock,
      },
      1,
      originFromEvent(e),
    );
    trackMetaAddToCart({ productId: product.id, name, price: product.price, quantity: 1 });
    setAdded(true);
  }

  return (
    <article className="nish-tile group flex flex-col">
      <Link
        href={`/products/${product.slug}`}
        className="relative block aspect-square overflow-hidden rounded-xl bg-meadow"
      >
        {product.image ? (
          <SafeImage
            src={product.image}
            alt={name}
            fill
            priority={priority}
            className="transition duration-500 group-hover:scale-[1.03]"
          />
        ) : null}
        {off != null && !out ? (
          <span className="absolute left-2 top-2 rounded-full bg-white px-2 py-0.5 text-[13px] font-semibold tabular-nums text-ink shadow-sm">
            −{off}%
          </span>
        ) : null}
        {out ? (
          <span className="absolute left-2 top-2 rounded-full bg-ink/80 px-2 py-0.5 text-[13px] font-medium text-white">
            Sold out
          </span>
        ) : null}
      </Link>

      <Link href={`/products/${product.slug}`} className="mt-2.5 block">
        <h3 className="line-clamp-2 min-h-[2.6em] text-[15px] leading-[1.3] text-ink">{name}</h3>
        <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
          <span className="text-base font-semibold tabular-nums text-ink">
            {formatInr(product.price)}
          </span>
          {product.compareAt != null && product.compareAt > product.price ? (
            <span className="text-[13px] tabular-nums text-muted line-through">
              {formatInr(product.compareAt)}
            </span>
          ) : null}
        </p>
      </Link>

      <button
        type="button"
        onClick={onAdd}
        disabled={out}
        aria-label={out ? `${name} is sold out` : `Add ${name} to bag`}
        className={cn(
          'mt-2.5 inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-xl text-sm font-semibold transition duration-150 active:scale-[0.97]',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink',
          out
            ? 'cursor-not-allowed border border-ink/10 text-muted'
            : added
              ? 'bg-ink text-white'
              : 'border border-ink/15 bg-white text-ink hover:border-ink hover:bg-ink hover:text-white',
        )}
      >
        {out ? (
          'Sold out'
        ) : added ? (
          <>
            <Check size={16} strokeWidth={2.5} aria-hidden /> Added
          </>
        ) : (
          <>
            <Plus size={16} strokeWidth={2.5} aria-hidden /> Add to bag
          </>
        )}
      </button>
    </article>
  );
}
