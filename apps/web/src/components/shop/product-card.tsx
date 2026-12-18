'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { Check, Plus, ShoppingBag } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { StoreProduct } from '@/lib/api/types';
import { formatInr, cn, discountPercent } from '@/lib/utils';
import { SafeImage } from '@/components/ui/safe-image';
import { trackMetaAddToCart } from '@/lib/meta-pixel-events';
import { useCart, originFromEvent } from '@/store/cart';

export function ProductCard({
  product,
  index = 0,
  compact = false,
  gallery = false,
}: {
  product: StoreProduct;
  index?: number;
  compact?: boolean;
  /** Home-decor gallery tiles — visible card chrome on mobile */
  gallery?: boolean;
}) {
  const add = useCart((s) => s.add);
  const out = product.stock <= 0;
  const [justAdded, setJustAdded] = useState(false);

  useEffect(() => {
    if (!justAdded) return;
    const t = setTimeout(() => setJustAdded(false), 2800);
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

  const motionProps =
    index < 6
      ? { initial: false as const }
      : {
          initial: { opacity: 0, y: 16 },
          whileInView: { opacity: 1, y: 0 },
          viewport: { once: true, margin: '-24px' },
          transition: {
            delay: Math.min(index * 0.03, 0.2),
            duration: 0.35,
            ease: [0.22, 1, 0.36, 1] as const,
          },
        };

  return (
    <motion.article
      {...motionProps}
      whileHover={compact ? undefined : { y: -4 }}
      className="group"
    >
      <div
        className={cn(
          'overflow-hidden bg-white ring-1 ring-forest/8',
          gallery && 'decor-product-card bg-white/90 ring-ink/12',
          compact
            ? 'rounded-2xl shadow-[0_6px_20px_-14px_rgba(27,67,50,0.35)]'
            : 'rounded-2xl transition duration-300 group-hover:ring-leaf/40 group-hover:shadow-[0_18px_40px_-24px_rgba(20,83,45,0.45)] bg-white/70',
          gallery && compact && 'rounded-none shadow-none',
        )}
      >
        <Link href={`/products/${product.slug}`} className="block">
          <div
            className={cn(
              'relative overflow-hidden bg-meadow-deep',
              compact ? 'aspect-square' : 'aspect-4/5',
            )}
          >
            {product.image ? (
              <SafeImage
                src={product.image}
                alt={product.name}
                fill
                zoom={!compact}
                priority={index < 4}
                className={cn(!compact && 'transition duration-700 group-hover:scale-110')}
              />
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-muted">No image</div>
            )}
            <div className="pointer-events-none absolute inset-0 bg-linear-to-t from-forest-deep/45 via-transparent to-transparent" />
            {product.featured && (
              <span
                className={cn(
                  'absolute left-2 top-2 rounded-full bg-leaf font-semibold uppercase tracking-wide text-forest-deep',
                  compact ? 'px-1.5 py-0.5 text-3xs' : 'left-3 top-3 px-2.5 py-1 text-2xs',
                )}
              >
                Featured
              </span>
            )}
            {discountPercent(product.price, product.compareAt) != null && (
              <span
                className={cn(
                  'absolute font-bold uppercase tracking-wide text-sand',
                  compact
                    ? 'bottom-2 left-2 rounded-md bg-danger px-1.5 py-0.5 text-3xs'
                    : 'bottom-3 left-3 rounded-md bg-danger px-2 py-1 text-2xs',
                  out && 'opacity-60',
                )}
              >
                {discountPercent(product.price, product.compareAt)}% OFF
              </span>
            )}
            {out && (
              <span className="absolute right-2 top-2 rounded-full bg-ink/70 px-2 py-0.5 text-3xs font-medium text-sand">
                Sold out
              </span>
            )}
          </div>
        </Link>

        <div className={cn(compact ? 'space-y-2 p-2.5' : 'space-y-3 p-3.5 sm:p-4')}>
          <Link href={`/products/${product.slug}`} className="block space-y-0.5">
            {!compact && (
              <p className="text-2xs font-semibold uppercase tracking-caps text-leaf">
                {product.category.name}
              </p>
            )}
            <h3
              className={cn(
                'font-medium leading-snug text-ink',
                compact ? 'line-clamp-2 text-[13px]' : 'line-clamp-2 group-hover:text-forest',
              )}
            >
              {product.name}
            </h3>
            <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
              <span
                className={cn(
                  'font-semibold tabular-nums text-forest',
                  compact ? 'text-[14px]' : 'text-base',
                )}
              >
                {formatInr(product.price)}
              </span>
              {product.compareAt != null && product.compareAt > product.price && (
                <>
                  <span className="text-caption text-muted line-through tabular-nums">
                    {formatInr(product.compareAt)}
                  </span>
                  <span className="text-caption font-semibold text-danger">
                    {discountPercent(product.price, product.compareAt)}% off
                  </span>
                </>
              )}
            </div>
          </Link>

          <motion.button
            type="button"
            disabled={out}
            onClick={quickAdd}
            animate={justAdded ? { scale: [1, 1.04, 1] } : { scale: 1 }}
            transition={{ duration: 0.35 }}
            className={cn(
              'relative flex w-full items-center justify-center gap-1.5 overflow-hidden font-semibold transition active:scale-[0.97]',
              compact ? 'rounded-xl py-2 text-xs' : 'rounded-full py-2.5 text-sm gap-2',
              out
                ? 'cursor-not-allowed bg-sand-deep text-muted'
                : justAdded
                  ? 'bg-sun text-forest-deep'
                  : 'bg-forest text-sand',
            )}
          >
            {out ? (
              'Out of stock'
            ) : justAdded ? (
              <>
                <Check size={compact ? 14 : 16} strokeWidth={2.75} />
                Added
              </>
            ) : (
              <>
                <Plus size={compact ? 14 : 16} strokeWidth={2.5} />
                {compact ? 'Add' : 'Add to bag'}
                {!compact && <ShoppingBag size={14} className="opacity-70" />}
              </>
            )}
          </motion.button>
        </div>
      </div>
    </motion.article>
  );
}
