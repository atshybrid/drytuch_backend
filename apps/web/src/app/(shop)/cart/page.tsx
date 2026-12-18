'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { useCart, cartLineKey } from '@/store/cart';
import { storeApi } from '@/lib/api/store';
import { formatInr } from '@/lib/utils';
import { SafeImage } from '@/components/ui/safe-image';
import { themeIdForStore } from '@/lib/store-theme';
import { AmrAgroCart } from '@/components/shop/amr-agro-cart';
import { HexBeeCartPage } from '@/components/shop/hexbee/HexBeeCartPage';
import { NishCraftsCart } from '@/components/shop/nish-crafts-cart';
import { SuspenseBoundary } from '@/components/suspense-boundary';

export default function CartPage() {
  const { data: store } = useQuery({
    queryKey: ['store-config'],
    queryFn: storeApi.config,
  });
  const theme = themeIdForStore(store);
  const { items, setQty, remove, subtotal } = useCart();
  const total = subtotal();

  const { data: shipping } = useQuery({
    queryKey: ['shipping', total],
    queryFn: () => storeApi.shipping(total),
    enabled: theme !== 'farm-mill' && theme !== 'hexbee' && total > 0,
  });

  if (theme === 'hexbee') {
    return (
      <SuspenseBoundary>
        <HexBeeCartPage />
      </SuspenseBoundary>
    );
  }

  if (theme === 'farm-mill') {
    return <AmrAgroCart />;
  }

  if (theme === 'home-decor') {
    return <NishCraftsCart />;
  }

  const freeMin = shipping?.freeShippingMin ?? store?.freeShippingMin ?? 1000;
  const merchandise = shipping?.merchandiseSubtotal ?? total;
  const progress = Math.min(100, (merchandise / freeMin) * 100);
  const remaining = Math.max(0, freeMin - merchandise);
  const awayMsg =
    remaining === 0
      ? 'You qualify for FREE delivery!'
      : remaining <= 1
        ? 'Add ₹1 more for FREE delivery!'
        : `You're ${formatInr(remaining)} away from FREE delivery!`;

  const payTotals = shipping?.paymentTotals;
  const estimatedTotal = payTotals?.online ?? shipping?.total ?? total;

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-lg px-4 py-24 text-center">
        <h1 className="font-display text-3xl text-forest">Your bag is empty</h1>
        <p className="mt-2 text-muted">Add products from the shop to continue.</p>
        <Link
          href="/products"
          className="mt-6 inline-flex rounded-full bg-forest px-6 py-3 text-sm font-semibold text-sand"
        >
          Continue shopping
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <h1 className="font-display text-4xl text-forest">Bag</h1>

      <div className="mt-6 rounded-2xl bg-white/50 p-4">
        <div className="mb-2 flex justify-between text-xs text-muted">
          <span>FREE delivery progress</span>
          <span>{awayMsg}</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-sand-deep">
          <div className="h-full bg-leaf transition-all" style={{ width: `${progress}%` }} />
        </div>
      </div>

      <ul className="mt-8 divide-y divide-forest/10">
        {items.map((item) => {
          const key = cartLineKey(item);
          return (
          <li key={key} className="flex gap-4 py-5">
            <div className="relative h-24 w-24 overflow-hidden rounded-xl bg-sand-deep">
              {item.image && <SafeImage src={item.image} alt={item.name} fill />}
            </div>
            <div className="flex flex-1 flex-col">
              <div className="flex justify-between gap-3">
                <div>
                  <Link href={`/products/${item.slug}`} className="font-medium hover:text-forest">
                    {item.name}
                  </Link>
                  {item.customization ? (
                    <p className="mt-1 text-xs text-muted whitespace-pre-line">{item.customization}</p>
                  ) : null}
                </div>
                <button type="button" className="shrink-0 text-sm text-muted hover:text-danger" onClick={() => remove(key)}>
                  Remove
                </button>
              </div>
              <p className="mt-1 text-forest">{formatInr(item.price)}</p>
              <div className="mt-auto flex items-center gap-3">
                <button
                  type="button"
                  className="rounded border border-forest/15 px-2 py-0.5"
                  onClick={() => setQty(key, item.quantity - 1)}
                >
                  −
                </button>
                <span>{item.quantity}</span>
                <button
                  type="button"
                  className="rounded border border-forest/15 px-2 py-0.5"
                  onClick={() => setQty(key, item.quantity + 1)}
                >
                  +
                </button>
              </div>
            </div>
          </li>
        );
        })}
      </ul>

      <div className="mt-8 rounded-2xl border border-forest/10 bg-white/40 p-5">
        <div className="flex justify-between text-sm">
          <span className="text-muted">Subtotal</span>
          <span>{formatInr(total)}</span>
        </div>
        <div className="mt-2 flex justify-between text-sm">
          <span className="text-muted">Delivery charges</span>
          <span>
            {shipping
              ? shipping.shippingFee === 0
                ? 'Free'
                : formatInr(shipping.shippingFee)
              : 'Calculating…'}
          </span>
        </div>
        <div className="mt-4 flex justify-between border-t border-forest/10 pt-4 font-semibold text-forest">
          <span>Estimated total (pay online)</span>
          <span>{formatInr(estimatedTotal)}</span>
        </div>
        {store?.codEnabled && payTotals ? (
          <p className="mt-2 text-[11px] leading-relaxed text-muted">
            Pay online & save {formatInr(payTotals.onlineDiscount)} · COD total{' '}
            {formatInr(payTotals.cod)} (+{formatInr(payTotals.codSurcharge)} handling). Prepay{' '}
            {formatInr(payTotals.codPrepayRequired ?? 0)} online (delivery fee, or 5% if free
            delivery) · balance cash on delivery.
          </p>
        ) : null}
        <Link
          href="/checkout"
          className="mt-5 flex w-full items-center justify-center rounded-full bg-forest py-3.5 text-sm font-semibold text-sand"
        >
          Proceed to checkout
        </Link>
      </div>
    </div>
  );
}
