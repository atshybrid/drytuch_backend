'use client';

import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CreditCard, Package } from 'lucide-react';
import { storeApi } from '@/lib/api/store';
import type { StoreOrder } from '@/lib/api/types';
import { formatInr, cn } from '@/lib/utils';
import { ApiError } from '@/lib/api/client';
import { SuspenseBoundary } from '@/components/suspense-boundary';
import { openStoreCheckout } from '@/lib/store-checkout';
import { trackMetaPurchase } from '@/lib/meta-pixel-events';
import { clearPendingCheckout } from '@/lib/pending-checkout';
import { themeIdForStore } from '@/lib/store-theme';
import { HexBeeAppLayout } from '@/components/shop/hexbee/HexBeeAppLayout';

function paymentToneClass(tone?: StoreOrder['paymentStatusTone']) {
  switch (tone) {
    case 'ok':
      return 'text-leaf';
    case 'warn':
      return 'text-sun';
    case 'bad':
      return 'text-red-600';
    default:
      return 'text-muted';
  }
}

function canPayAgain(order: StoreOrder) {
  return order.paymentStatus === 'PENDING' || order.paymentStatus === 'FAILED';
}

function OrderCard({
  order,
  email,
  onRefresh,
}: {
  order: StoreOrder;
  email: string;
  onRefresh: () => void;
}) {
  const [paying, setPaying] = useState(false);
  const { data: store } = useQuery({
    queryKey: ['store-config'],
    queryFn: storeApi.config,
  });

  useEffect(() => {
    if (!canPayAgain(order)) return;
    if (store?.paymentGateway !== 'CASHFREE' && !order.cashfreeOrderId) return;
    void storeApi.paymentStatus(order.id).then(() => onRefresh()).catch(() => undefined);
  }, [order.id, order.paymentStatus, order.cashfreeOrderId, store?.paymentGateway, onRefresh]);

  async function onPayAgain() {
    setPaying(true);
    try {
      const brandName = store?.brandName || store?.name || 'Store';
      const result = await openStoreCheckout({
        order,
        brandName,
        prefill: {
          name: order.customerName,
          email: order.customerEmail,
          contact: order.customerPhone,
        },
        productIds: order.items.map((i) => i.productId || ''),
        cartItems: order.items.map((i) => ({
          productId: i.productId || '',
          quantity: i.quantity,
        })),
      });

      if (result.ok) {
        clearPendingCheckout();
        if (result.trackingNumber) {
          toast.success(`Payment successful! Tracking: ${result.trackingNumber}`);
        } else {
          toast.success('Payment successful!');
        }
        onRefresh();
        return;
      }

      if (result.reason === 'dismissed') {
        toast.message('Payment cancelled. You can try again anytime.');
        return;
      }

      toast.error(result.message || 'Payment could not be completed');
    } finally {
      setPaying(false);
    }
  }

  return (
    <div className="mt-8 rounded-2xl border border-forest/10 bg-white/50 p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-display text-xl text-forest">{order.orderNumber}</p>
          <p className="mt-1 text-sm text-muted">
            {new Date(order.createdAt).toLocaleString()}
          </p>
        </div>
        <div className="text-right text-sm">
          <p className="font-medium text-forest">{order.status}</p>
          <p className={cn('font-medium', paymentToneClass(order.paymentStatusTone))}>
            {order.paymentStatusLabel || order.paymentStatus}
          </p>
          {order.delhiveryStatus ? (
            <p className="mt-1 text-xs text-leaf">{order.delhiveryStatus}</p>
          ) : null}
        </div>
      </div>

      <ul className="mt-4 space-y-2 border-t border-forest/10 pt-4 text-sm">
        {order.items.map((i, idx) => (
          <li key={idx} className="flex justify-between gap-3">
            <span className="min-w-0">
              {i.name} × {i.quantity}
            </span>
            <span className="shrink-0 tabular-nums">{formatInr(i.price * i.quantity)}</span>
          </li>
        ))}
      </ul>

      <div className="mt-4 flex justify-between font-semibold text-forest">
        <span>Total</span>
        <span>{formatInr(order.total)}</span>
      </div>

      {canPayAgain(order) ? (
        <div className="mt-4 rounded-xl border border-sun/25 bg-sun/10 p-4">
          <p className="text-sm font-semibold text-forest">Payment pending</p>
          <p className="mt-1 text-[12px] text-muted">
            Complete payment to confirm your order. We&apos;ll start processing once paid.
          </p>
          <button
            type="button"
            disabled={paying}
            onClick={() => void onPayAgain()}
            className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-full bg-forest py-3 text-sm font-semibold text-sand disabled:opacity-50"
          >
            <CreditCard size={16} />
            {paying ? 'Opening payment…' : `Pay ${formatInr(order.total)}`}
          </button>
        </div>
      ) : null}

      {order.paymentStatus === 'PAID' && order.trackingNumber ? (
        <div className="mt-4 rounded-xl border border-forest/10 bg-meadow/20 p-4 text-sm">
          <p className="font-semibold text-forest">Shipment tracking</p>
          <p className="mt-1 font-mono text-forest">{order.trackingNumber}</p>
          {order.trackingUrl ? (
            <a
              href={order.trackingUrl}
              className="mt-3 inline-flex rounded-full bg-forest px-4 py-2 text-xs font-semibold text-sand"
              target="_blank"
              rel="noreferrer"
            >
              Track on Delhivery →
            </a>
          ) : null}
        </div>
      ) : order.paymentStatus === 'PAID' ? (
        <div className="mt-4 flex items-center gap-2 rounded-xl bg-meadow/30 px-4 py-3 text-sm text-forest">
          <Package size={16} className="text-leaf" />
          <span>Order confirmed — we&apos;ll ship soon.</span>
        </div>
      ) : null}
    </div>
  );
}

function TrackInner({ isHexBee = false }: { isHexBee?: boolean }) {
  const params = useSearchParams();
  const [orderNumber, setOrderNumber] = useState(params.get('orderNumber') ?? '');
  const [email, setEmail] = useState(params.get('email') ?? '');
  const [order, setOrder] = useState<StoreOrder | null>(null);
  const [loading, setLoading] = useState(false);
  const [autoTried, setAutoTried] = useState(false);

  const lookup = useCallback(async (num: string, mail: string) => {
    setLoading(true);
    setOrder(null);
    try {
      const res = await storeApi.trackOrder(num, mail);
      setOrder(res.order);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Order not found');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const num = params.get('orderNumber');
    const mail = params.get('email');
    if (!num || !mail || autoTried) return;
    setAutoTried(true);
    void lookup(num, mail);
  }, [params, autoTried, lookup]);

  useEffect(() => {
    if (!order) return;
    const paidOnline =
      order.paymentStatus === 'PAID' || order.razorpayVerified === true;
    const codPlaced =
      order.paymentMode === 'COD' &&
      order.paymentStatus === 'PENDING' &&
      order.status !== 'CANCELLED';
    if (!paidOnline && !codPlaced) return;

    trackMetaPurchase({
      value: Number(order.total),
      productIds: order.items.map((i) => i.productId || '').filter(Boolean),
      orderId: order.id,
      items: order.items.map((i) => ({
        productId: i.productId || '',
        quantity: i.quantity,
      })),
    });
  }, [order]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    await lookup(orderNumber, email);
  }

  return (
    <div className={isHexBee ? 'max-w-lg' : 'mx-auto max-w-lg px-4 py-6 sm:px-6 sm:py-12'}>
      {isHexBee ? (
        <div className="sec-head">
          <small>Track</small>
          <h2>Track order</h2>
          <p className="pin-msg" style={{ marginTop: 6 }}>
            Order number + email — or sign in on Account for every order.
          </p>
        </div>
      ) : (
        <>
          <h1 className="font-display text-2xl text-forest sm:text-4xl">Track order</h1>
          <p className="mt-1 text-sm text-muted">
            Enter order number and email — or sign in on Account for all orders.
          </p>
        </>
      )}

      <form onSubmit={onSubmit} className="mt-6 space-y-3.5 sm:mt-8 sm:space-y-4">
        <label className="block text-sm">
          <span className="mb-1.5 block text-muted">Order number</span>
          <input
            required
            value={orderNumber}
            onChange={(e) => setOrderNumber(e.target.value)}
            placeholder="DT-XXXXX-XXXX"
            className="w-full rounded-2xl border-0 bg-white px-3.5 py-3 text-[15px] shadow-sm outline-hidden ring-1 ring-forest/10 focus:ring-2 focus:ring-forest/25 sm:rounded-xl sm:border sm:border-forest/15 sm:bg-white/70 sm:py-2.5 sm:text-sm"
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block text-muted">Email</span>
          <input
            required
            type="email"
            inputMode="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-2xl border-0 bg-white px-3.5 py-3 text-[15px] shadow-sm outline-hidden ring-1 ring-forest/10 focus:ring-2 focus:ring-forest/25 sm:rounded-xl sm:border sm:border-forest/15 sm:bg-white/70 sm:py-2.5 sm:text-sm"
          />
        </label>
        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-full bg-forest py-3.5 text-sm font-semibold text-sand active:scale-[0.98] disabled:opacity-50"
        >
          {loading ? 'Looking up…' : 'Track'}
        </button>
      </form>

      {order ? (
        <OrderCard
          order={order}
          email={email}
          onRefresh={() => void lookup(order.orderNumber, email)}
        />
      ) : null}
    </div>
  );
}

function TrackPageBody() {
  const { data: store } = useQuery({
    queryKey: ['store-config'],
    queryFn: storeApi.config,
  });
  const isHexBee = themeIdForStore(store) === 'hexbee';

  const track = (
    <SuspenseBoundary fallback={<div className="p-10 text-center text-muted">Loading…</div>}>
      <TrackInner isHexBee={isHexBee} />
    </SuspenseBoundary>
  );

  if (isHexBee) {
    return (
      <HexBeeAppLayout subpage>
        <div className="wrap hb-track" style={{ paddingTop: 8, paddingBottom: 120 }}>
          {track}
        </div>
      </HexBeeAppLayout>
    );
  }

  return track;
}

export default function TrackPage() {
  return <TrackPageBody />;
}
