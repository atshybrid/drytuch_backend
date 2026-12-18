'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import type { StoreProduct } from '@/lib/api/types';
import { SafeImage } from '@/components/ui/safe-image';
import { formatInr, discountPercent, cn } from '@/lib/utils';
import { useCart, originFromEvent } from '@/store/cart';
import { trackMetaAddToCart } from '@/lib/meta-pixel-events';

export function AmrAgroProductCard({ product, index = 0 }: { product: StoreProduct; index?: number }) {
  const add = useCart((s) => s.add);
  const setCartOpen = useCart((s) => s.setOpen);
  const out = product.stock <= 0;
  const low = product.stock > 0 && product.stock <= 5;
  const [justAdded, setJustAdded] = useState(false);
  const discount =
    product.compareAt && product.compareAt > product.price
      ? discountPercent(product.price, product.compareAt) ?? 0
      : 0;

  useEffect(() => {
    if (!justAdded) return;
    const t = setTimeout(() => setJustAdded(false), 2000);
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
    setCartOpen(true);
  }

  return (
    <article
      className={cn(
        'group flex flex-col overflow-hidden rounded-[1.25rem] border border-forest/10 bg-white shadow-[0_16px_40px_-28px_rgba(42,61,48,0.35)] transition active:scale-[0.99]',
        index % 2 === 1 && 'lg:translate-y-1',
      )}
    >
      <Link href={`/products/${product.slug}`} className="relative block">
        <div className="relative aspect-[4/5] overflow-hidden bg-meadow">
          {product.image ? (
            <SafeImage
              src={product.image}
              alt={product.name}
              fill
              className="object-cover transition duration-500 group-hover:scale-105"
            />
          ) : null}
          {discount > 0 ? (
            <span className="absolute left-2 top-2 rounded-full bg-chilli px-2 py-0.5 text-[10px] font-bold text-white">
              −{discount}%
            </span>
          ) : null}
          {out ? (
            <span className="absolute inset-0 flex items-center justify-center bg-forest/50 text-xs font-bold uppercase tracking-wide text-white">
              Sold out
            </span>
          ) : null}
        </div>
      </Link>
      <div className="flex flex-1 flex-col p-3">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-leaf">{product.category.name}</p>
        <Link href={`/products/${product.slug}`}>
          <h3 className="mt-0.5 line-clamp-2 font-display text-base leading-snug text-forest-deep">
            {product.name}
          </h3>
        </Link>
        <div className="mt-2 flex items-baseline gap-2">
          <span className="text-sm font-bold tabular-nums text-forest">{formatInr(product.price)}</span>
          {product.compareAt != null && product.compareAt > product.price ? (
            <span className="text-xs text-muted line-through">{formatInr(product.compareAt)}</span>
          ) : null}
        </div>
        {low ? <p className="mt-1 text-[10px] font-medium text-chilli">Only {product.stock} left</p> : null}
        <button
          type="button"
          disabled={out}
          onClick={quickAdd}
          className={cn(
            'mt-3 flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl text-xs font-semibold transition',
            justAdded
              ? 'bg-leaf/20 text-forest'
              : 'bg-forest text-white hover:bg-forest-deep disabled:opacity-40',
          )}
        >
          <Plus size={14} />
          {justAdded ? 'Added' : 'Add'}
        </button>
      </div>
    </article>
  );
}
