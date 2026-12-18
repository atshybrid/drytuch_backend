'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ShoppingBag } from 'lucide-react';
import { useCart, cartLineKey } from '@/store/cart';
import { storeApi } from '@/lib/api/store';
import { formatInr } from '@/lib/utils';
import { SafeImage } from '@/components/ui/safe-image';

export function NishCraftsCart() {
  const { items, setQty, remove, subtotal } = useCart();
  const total = subtotal();

  const { data: store } = useQuery({
    queryKey: ['store-config'],
    queryFn: storeApi.config,
  });

  const { data: shipping } = useQuery({
    queryKey: ['shipping', total],
    queryFn: () => storeApi.shipping(total),
    enabled: total > 0,
  });

  const freeMin = shipping?.freeShippingMin ?? store?.freeShippingMin ?? 1000;
  const merchandise = shipping?.merchandiseSubtotal ?? total;
  const progress = Math.min(100, (merchandise / freeMin) * 100);
  const remaining = Math.max(0, freeMin - merchandise);
  const payTotals = shipping?.paymentTotals;
  const estimatedTotal = payTotals?.online ?? shipping?.total ?? total;

  if (items.length === 0) {
    return (
      <div className="nish-shop-shell relative min-h-[70vh] px-4 pb-28 pt-[5.5rem]">
        <div className="relative mx-auto max-w-lg text-center">
          <ShoppingBag size={44} className="mx-auto text-leaf/50" strokeWidth={1.25} />
          <h1 className="mt-4 font-display text-3xl text-ink">Your bag is empty</h1>
          <p className="mt-2 text-sm text-muted">Discover handcrafted pieces for your home.</p>
          <Link
            href="/products"
            className="mt-8 inline-flex rounded-full bg-ink px-8 py-3.5 text-xs font-bold uppercase tracking-[0.14em] text-sand"
          >
            Browse collection
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="nish-shop-shell relative min-h-[70vh] pb-32 pt-[5.25rem]">
      <div className="relative mx-auto max-w-lg px-4 sm:max-w-xl">
        <div className="mb-5 flex items-center gap-3">
          <Link
            href="/products"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-ink/10 bg-white/90 text-ink"
          >
            <ArrowLeft size={18} />
          </Link>
          <div>
            <h1 className="font-display text-2xl text-ink">Your bag</h1>
            <p className="text-xs text-muted">{items.length} item{items.length === 1 ? '' : 's'}</p>
          </div>
        </div>

        <div className="rounded-2xl border border-ink/8 bg-white/95 p-4 shadow-[0_12px_40px_-28px_rgba(26,21,18,0.35)]">
          <div className="mb-2 flex justify-between text-xs text-muted">
            <span>Complimentary delivery</span>
            <span>
              {remaining === 0 ? 'Unlocked' : `${formatInr(remaining)} to go`}
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-meadow-deep">
            <div className="h-full bg-leaf transition-all" style={{ width: `${progress}%` }} />
          </div>
        </div>

        <ul className="mt-5 space-y-4">
          {items.map((item) => {
            const key = cartLineKey(item);
            return (
              <li
                key={key}
                className="flex gap-4 rounded-2xl border border-ink/8 bg-white/90 p-3 shadow-sm"
              >
                <Link
                  href={`/products/${item.slug}`}
                  className="relative h-24 w-20 shrink-0 overflow-hidden rounded-xl bg-meadow-deep"
                >
                  {item.image ? <SafeImage src={item.image} alt={item.name} fill /> : null}
                </Link>
                <div className="min-w-0 flex-1">
                  <Link href={`/products/${item.slug}`} className="font-display text-lg leading-tight text-ink">
                    {item.name}
                  </Link>
                  <p className="mt-1 text-sm font-semibold tabular-nums text-ink">
                    {formatInr(item.price * item.quantity)}
                  </p>
                  <div className="mt-2 flex items-center gap-2">
                    <button
                      type="button"
                      className="h-8 w-8 rounded-full border border-ink/15 text-sm"
                      onClick={() => setQty(key, Math.max(1, item.quantity - 1))}
                    >
                      −
                    </button>
                    <span className="w-6 text-center text-sm tabular-nums">{item.quantity}</span>
                    <button
                      type="button"
                      className="h-8 w-8 rounded-full border border-ink/15 text-sm"
                      onClick={() => setQty(key, item.quantity + 1)}
                    >
                      +
                    </button>
                    <button
                      type="button"
                      className="ml-auto text-xs font-semibold uppercase tracking-wide text-muted"
                      onClick={() => remove(key)}
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>

        <div className="mt-6 rounded-2xl bg-forest-deep p-5 text-white">
          <div className="flex justify-between text-sm">
            <span className="text-white/70">Subtotal</span>
            <span className="font-semibold tabular-nums">{formatInr(total)}</span>
          </div>
          <div className="mt-2 flex justify-between text-sm">
            <span className="text-white/70">Estimated total</span>
            <span className="font-display text-xl tabular-nums">{formatInr(estimatedTotal)}</span>
          </div>
          <Link
            href="/checkout"
            className="mt-5 flex w-full items-center justify-center rounded-full bg-white py-3.5 text-xs font-bold uppercase tracking-[0.14em] text-ink"
          >
            Proceed to checkout
          </Link>
        </div>
      </div>
    </div>
  );
}
