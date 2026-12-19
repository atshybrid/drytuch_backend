'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Check, Plus } from 'lucide-react';
import type { StoreProduct } from '@/lib/api/types';
import { SafeImage } from '@/components/ui/safe-image';
import { cleanProductName } from '@/components/shop/nish-product-tile';
import { trackMetaAddToCart } from '@/lib/meta-pixel-events';
import { useCart, originFromEvent } from '@/store/cart';
import { cn, discountPercent, formatInr } from '@/lib/utils';

export function BloomProductCard({
  product,
  customisable = false,
  priority = false,
  className,
}: {
  product: StoreProduct;
  customisable?: boolean;
  priority?: boolean;
  className?: string;
}) {
  const add = useCart((s) => s.add);
  const [added, setAdded] = useState(false);
  const out = product.stock <= 0;
  const name = cleanProductName(product.name);
  const off = discountPercent(product.price, product.compareAt);

  useEffect(() => {
    if (!added) return;
    const t = setTimeout(() => setAdded(false), 1800);
    return () => clearTimeout(t);
  }, [added]);

  function onAdd(e: React.MouseEvent) {
    e.preventDefault();
    if (out) return;
    add(
      { productId: product.id, slug: product.slug, name, price: product.price, image: product.image, stock: product.stock },
      1,
      originFromEvent(e),
    );
    trackMetaAddToCart({ productId: product.id, name, price: product.price, quantity: 1 });
    setAdded(true);
  }

  return (
    <article className={cn('bloom-card group', className)}>
      <Link href={`/products/${product.slug}`} className="block">
        <div className="relative aspect-square overflow-hidden rounded-[20px] bg-[var(--bloom-petal)]">
          {product.image ? (
            <SafeImage src={product.image} alt={name} fill priority={priority} className="transition-transform duration-500 group-hover:scale-[1.03]" />
          ) : null}
          {customisable ? <span className="bloom-tag absolute left-2 top-2">Made to order</span> : null}
          {off && off > 0 && !customisable ? <span className="bloom-tag is-sale absolute left-2 top-2">{off}% off</span> : null}
          {out ? <span className="absolute inset-x-2 bottom-2 rounded-full bg-white/90 py-1 text-center text-xs font-semibold">Sold out</span> : null}
        </div>
        <h3 className="mt-2.5 line-clamp-2 text-[0.92rem] font-semibold leading-snug">{name}</h3>
      </Link>
      <div className="mt-1 flex items-center justify-between gap-2">
        <p className="flex items-baseline gap-1.5">
          <span className="font-bold">{formatInr(product.price)}</span>
          {product.compareAt && product.compareAt > product.price ? (
            <span className="text-xs text-[var(--bloom-muted)] line-through">{formatInr(product.compareAt)}</span>
          ) : null}
        </p>
        <button
          type="button"
          onClick={onAdd}
          disabled={out}
          className={cn('bloom-add', added && 'is-added')}
          aria-label={added ? `${name} added to bag` : `Add ${name} to bag`}
        >
          {added ? <Check size={17} /> : <Plus size={17} />}
        </button>
      </div>
    </article>
  );
}
