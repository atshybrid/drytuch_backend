'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Minus, Plus, ShieldCheck, Truck } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import type { StoreProduct } from '@/lib/api/types';
import { AmrAgroProductCard } from '@/components/shop/amr-agro-product-card';
import { ProductReviews } from '@/components/shop/product-reviews';
import { SafeImage } from '@/components/ui/safe-image';
import { useCart, originFromEvent } from '@/store/cart';
import { formatInr, discountPercent, cn } from '@/lib/utils';
import { shopMediaUrl } from '@/lib/video';
import { storeApi } from '@/lib/api/store';
import { trackMetaAddToCart, trackMetaViewContent } from '@/lib/meta-pixel-events';

export function AmrAgroProductDetail({
  product: p,
  related,
}: {
  product: StoreProduct;
  variants?: StoreProduct[];
  related: StoreProduct[];
}) {
  const router = useRouter();
  const add = useCart((s) => s.add);
  const setCartOpen = useCart((s) => s.setOpen);
  const [activeImg, setActiveImg] = useState(0);
  const [qty, setQty] = useState(1);
  const [justAdded, setJustAdded] = useState(false);

  const { data: store } = useQuery({ queryKey: ['store-config'], queryFn: storeApi.config });

  const images = [p.image, ...(p.images ?? [])]
    .filter(Boolean)
    .map((u) => shopMediaUrl(u as string)) as string[];

  const discount =
    p.compareAt && p.compareAt > p.price ? discountPercent(p.price, p.compareAt) ?? 0 : 0;
  const out = p.stock <= 0;
  const low = p.stock > 0 && p.stock <= 5;

  useEffect(() => {
    trackMetaViewContent({ id: p.id, name: p.name, price: p.price });
  }, [p.id, p.name, p.price]);

  useEffect(() => {
    if (!justAdded) return;
    const t = setTimeout(() => setJustAdded(false), 2200);
    return () => clearTimeout(t);
  }, [justAdded]);

  function addToCart(e?: React.MouseEvent, goCheckout = false) {
    if (out || justAdded) return;
    add(
      {
        productId: p.id,
        slug: p.slug,
        name: p.name,
        price: p.price,
        image: p.image,
        stock: p.stock,
      },
      qty,
      e ? originFromEvent(e) : undefined,
    );
    trackMetaAddToCart({
      productId: p.id,
      name: p.name,
      price: p.price,
      quantity: qty,
    });
    setJustAdded(true);
    if (goCheckout) {
      router.push('/checkout');
    } else {
      setCartOpen(true);
    }
  }

  const desc = (p.description ?? 'Hygienically processed from trusted farm lots.')
    .split(/\n+/)
    .filter(Boolean);

  return (
    <div className="relative pb-32 lg:pb-12">
      <div className="amr-hero-mesh pointer-events-none absolute inset-0 -z-10 min-h-[40vh]" aria-hidden />

      <div className="mx-auto max-w-6xl px-4 pt-2 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={() => router.back()}
          className="mb-3 text-sm font-semibold text-forest"
        >
          ← Back
        </button>

        <div className="grid gap-6 lg:grid-cols-2 lg:gap-10">
          <div>
            <div className="relative overflow-hidden rounded-[1.5rem] border border-forest/10 bg-white p-3 shadow-sm">
              <div className="relative aspect-square overflow-hidden rounded-2xl bg-meadow">
                {images[activeImg] ? (
                  <SafeImage src={images[activeImg]} alt={p.name} fill fit="contain" priority className="p-4" />
                ) : null}
              </div>
              {images.length > 1 ? (
                <div className="mt-3 flex gap-2 overflow-x-auto">
                  {images.map((src, i) => (
                    <button
                      key={src + i}
                      type="button"
                      onClick={() => setActiveImg(i)}
                      className={cn(
                        'relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border-2 bg-meadow',
                        i === activeImg ? 'border-forest' : 'border-transparent',
                      )}
                    >
                      <SafeImage src={src} alt="" fill fit="contain" />
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-leaf">{p.category.name}</p>
            <h1 className="mt-2 font-display text-[clamp(1.75rem,5vw,2.5rem)] leading-tight text-forest-deep">
              {p.name}
            </h1>
            <div className="mt-4 flex flex-wrap items-baseline gap-3">
              <span className="text-2xl font-bold tabular-nums text-forest">{formatInr(p.price)}</span>
              {p.compareAt != null && p.compareAt > p.price ? (
                <span className="text-muted line-through">{formatInr(p.compareAt)}</span>
              ) : null}
              {discount > 0 ? (
                <span className="rounded-full bg-chilli/15 px-2 py-0.5 text-xs font-bold text-chilli">
                  {discount}% off
                </span>
              ) : null}
            </div>

            <ul className="mt-4 space-y-2 text-sm text-muted">
              <li className="flex items-center gap-2">
                <ShieldCheck size={16} className="text-leaf" />
                Lab-checked · no artificial colours
              </li>
              {store ? (
                <li className="flex items-center gap-2">
                  <Truck size={16} className="text-leaf" />
                  Free delivery over {formatInr(store.freeShippingMin)}
                </li>
              ) : null}
              <li>{out ? 'Out of stock' : low ? `Only ${p.stock} packs left` : `${p.stock} in stock`}</li>
            </ul>

            {p.weight != null ? (
              <p className="mt-2 text-sm text-muted">Net wt · {p.weight}{p.unit ?? 'g'}</p>
            ) : null}

            <div className="mt-6 hidden items-center gap-3 lg:flex">
              <div className="flex items-center rounded-xl border border-forest/15 bg-white">
                <button
                  type="button"
                  className="px-3 py-2"
                  onClick={() => setQty((n) => Math.max(1, n - 1))}
                  aria-label="Decrease"
                >
                  <Minus size={16} />
                </button>
                <span className="min-w-8 text-center font-semibold tabular-nums">{qty}</span>
                <button
                  type="button"
                  className="px-3 py-2"
                  onClick={() => setQty((n) => Math.min(p.stock || 99, n + 1))}
                  aria-label="Increase"
                >
                  <Plus size={16} />
                </button>
              </div>
              <button
                type="button"
                disabled={out}
                onClick={(e) => addToCart(e)}
                className="flex-1 rounded-xl bg-forest py-3 text-sm font-semibold text-white disabled:opacity-40"
              >
                Add to bag
              </button>
              <button
                type="button"
                disabled={out}
                onClick={(e) => addToCart(e, true)}
                className="rounded-xl border border-forest/20 bg-white px-5 py-3 text-sm font-semibold text-forest"
              >
                Buy now
              </button>
            </div>

            <div className="mt-8 rounded-2xl border border-forest/10 bg-white/80 p-4">
              <h2 className="font-display text-lg text-forest">About this pack</h2>
              <div className="mt-2 space-y-2 text-sm leading-relaxed text-muted">
                {desc.map((para) => (
                  <p key={para.slice(0, 24)}>{para}</p>
                ))}
              </div>
            </div>
          </div>
        </div>

        <section className="mt-12">
          <ProductReviews productSlug={p.slug} />
        </section>

        {related.length > 0 ? (
          <section className="mt-12">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-xl text-forest-deep">You may also like</h2>
              <Link href="/products" className="text-sm font-semibold text-sun-deep">Shop all</Link>
            </div>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {related.slice(0, 4).map((r, i) => (
                <AmrAgroProductCard key={r.id} product={r} index={i} />
              ))}
            </div>
          </section>
        ) : null}
      </div>

      {/* Mobile sticky bar */}
      <div className="fixed inset-x-0 bottom-[calc(3.25rem+env(safe-area-inset-bottom))] z-40 border-t border-forest/10 bg-sand/95 px-4 py-3 backdrop-blur-xl lg:hidden">
        <div className="mx-auto flex max-w-lg items-center gap-3">
          <div className="flex items-center rounded-xl border border-forest/15 bg-white">
            <button type="button" className="px-2.5 py-2" onClick={() => setQty((n) => Math.max(1, n - 1))}>
              <Minus size={14} />
            </button>
            <span className="min-w-6 text-center text-sm font-semibold">{qty}</span>
            <button
              type="button"
              className="px-2.5 py-2"
              onClick={() => setQty((n) => Math.min(p.stock || 99, n + 1))}
            >
              <Plus size={14} />
            </button>
          </div>
          <button
            type="button"
            disabled={out}
            onClick={(e) => addToCart(e)}
            className={cn(
              'flex-1 rounded-xl py-3 text-sm font-semibold',
              justAdded ? 'bg-leaf/25 text-forest' : 'bg-forest text-white',
            )}
          >
            {out ? 'Sold out' : justAdded ? 'Added ✓' : `Add · ${formatInr(p.price * qty)}`}
          </button>
        </div>
      </div>
    </div>
  );
}
