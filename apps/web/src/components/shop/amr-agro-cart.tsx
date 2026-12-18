'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ShoppingBag } from 'lucide-react';
import { useCart, cartLineKey } from '@/store/cart';
import { storeApi } from '@/lib/api/store';
import { formatInr } from '@/lib/utils';
import { SafeImage } from '@/components/ui/safe-image';

export function AmrAgroCart() {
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

  const freeMin = shipping?.freeShippingMin ?? store?.freeShippingMin ?? 799;
  const merchandise = shipping?.merchandiseSubtotal ?? total;
  const progress = Math.min(100, (merchandise / freeMin) * 100);
  const remaining = Math.max(0, freeMin - merchandise);
  const payTotals = shipping?.paymentTotals;
  const estimatedTotal = payTotals?.online ?? shipping?.total ?? total;

  if (items.length === 0) {
    return (
      <div className="amr-app-hero relative min-h-[70vh] px-4 pb-24 pt-4">
        <div className="amr-hero-mesh pointer-events-none absolute inset-0" aria-hidden />
        <div className="relative mx-auto max-w-lg text-center pt-16">
          <ShoppingBag size={48} className="mx-auto text-forest/30" />
          <h1 className="mt-4 font-display text-2xl text-forest-deep">Your bag is empty</h1>
          <p className="mt-2 text-sm text-muted">Add farm spices from the shop.</p>
          <Link
            href="/products"
            className="mt-6 inline-flex rounded-full bg-forest px-6 py-3 text-sm font-semibold text-white"
          >
            Start shopping
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="amr-app-hero relative min-h-[70vh] pb-28 pt-2">
      <div className="amr-hero-mesh pointer-events-none absolute inset-0" aria-hidden />
      <div className="relative mx-auto max-w-lg px-4 sm:max-w-xl">
        <div className="mb-4 flex items-center gap-3">
          <Link
            href="/products"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-forest/12 bg-white/90 text-forest"
          >
            <ArrowLeft size={18} />
          </Link>
          <h1 className="font-display text-2xl text-forest-deep">Your bag</h1>
        </div>

        <div className="rounded-2xl border border-forest/10 bg-white/90 p-4 shadow-sm">
          <div className="mb-2 flex justify-between text-xs text-muted">
            <span>Free delivery</span>
            <span>
              {remaining === 0
                ? 'Unlocked!'
                : `${formatInr(remaining)} to go`}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-meadow">
            <div className="h-full bg-leaf transition-all" style={{ width: `${progress}%` }} />
          </div>
        </div>

        <ul className="mt-4 space-y-3">
          {items.map((item) => {
            const key = cartLineKey(item);
            return (
              <li
                key={key}
                className="flex gap-3 rounded-2xl border border-forest/10 bg-white p-3 shadow-sm"
              >
                <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-meadow">
                  {item.image ? <SafeImage src={item.image} alt="" fill /> : null}
                </div>
                <div className="flex min-w-0 flex-1 flex-col">
                  <Link href={`/products/${item.slug}`} className="line-clamp-2 text-sm font-semibold text-forest">
                    {item.name}
                  </Link>
                  <p className="mt-1 text-sm font-bold tabular-nums text-forest">{formatInr(item.price)}</p>
                  <div className="mt-auto flex items-center justify-between">
                    <div className="flex items-center rounded-lg border border-forest/15">
                      <button
                        type="button"
                        className="px-2.5 py-1 text-sm"
                        onClick={() => setQty(key, item.quantity - 1)}
                      >
                        −
                      </button>
                      <span className="min-w-6 text-center text-sm font-semibold">{item.quantity}</span>
                      <button
                        type="button"
                        className="px-2.5 py-1 text-sm"
                        onClick={() => setQty(key, item.quantity + 1)}
                      >
                        +
                      </button>
                    </div>
                    <button
                      type="button"
                      className="text-xs font-semibold text-chilli"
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

        <div className="mt-6 rounded-2xl border border-forest/10 bg-white p-4 shadow-sm">
          <div className="flex justify-between text-sm">
            <span className="text-muted">Subtotal</span>
            <span className="font-semibold tabular-nums">{formatInr(total)}</span>
          </div>
          <div className="mt-2 flex justify-between text-sm">
            <span className="text-muted">Delivery</span>
            <span>
              {shipping
                ? shipping.shippingFee === 0
                  ? 'Free'
                  : formatInr(shipping.shippingFee)
                : '…'}
            </span>
          </div>
          <div className="mt-3 flex justify-between border-t border-forest/10 pt-3 font-bold text-forest">
            <span>Total</span>
            <span className="tabular-nums">{formatInr(estimatedTotal)}</span>
          </div>
          {store?.codEnabled && payTotals ? (
            <p className="mt-2 text-[11px] leading-relaxed text-muted">
              COD: prepay {formatInr(payTotals.codPrepayRequired ?? 0)} online, rest on delivery.
            </p>
          ) : null}
          <Link
            href="/checkout"
            className="mt-4 flex w-full items-center justify-center rounded-xl bg-forest py-3.5 text-sm font-semibold text-white"
          >
            Checkout
          </Link>
        </div>
      </div>
    </div>
  );
}
