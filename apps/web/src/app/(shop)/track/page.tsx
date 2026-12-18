'use client';

import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CreditCard, MapPin, MessageCircle, Package, Truck } from 'lucide-react';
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
import { SafeImage } from '@/components/ui/safe-image';
import { CustomerOrderProgress } from '@/components/shop/customer-order-progress';
import {
  customerPaymentLine,
  customerTrackingLink,
} from '@/lib/customer-order-status';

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

  const trackLink = customerTrackingLink(order);
  const sameDay = order.deliveryMethod === 'SAME_DAY';
  const rider = order.courierMeta?.riderName
    ? `${order.courierMeta.riderName}${order.courierMeta.riderPhone ? ` · ${order.courierMeta.riderPhone}` : ''}`
    : null;
  const supportDigits = String(store?.supportPhone ?? '').replace(/\D/g, '');
  const waSupport =
    supportDigits.length >= 10
      ? `https://wa.me/${supportDigits.length === 10 ? `91${supportDigits}` : supportDigits}?text=${encodeURIComponent(
          `Hi, I need help with my order ${order.orderNumber}.`,
        )}`
      : null;
  const placed = new Date(order.createdAt).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
  const row = 'flex justify-between gap-3';

  return (
    <div className="mt-8 space-y-3">
      <div className="flex items-baseline justify-between gap-3 px-1">
        <p className="font-display text-xl text-forest">{order.orderNumber}</p>
        <p className="text-[12px] text-muted">{placed}</p>
      </div>

      <CustomerOrderProgress order={order} />

      {canPayAgain(order) && order.status !== 'CANCELLED' ? (
        <button
          type="button"
          disabled={paying}
          onClick={() => void onPayAgain()}
          className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-forest py-3.5 text-sm font-semibold text-sand disabled:opacity-50"
        >
          <CreditCard size={16} />
          {paying ? 'Opening payment…' : `Pay ${formatInr(order.total)}`}
        </button>
      ) : null}

      {trackLink || order.trackingNumber || rider ? (
        <div className="rounded-2xl bg-white p-4 text-sm shadow-sm ring-1 ring-forest/10">
          <p className="flex items-center gap-2 font-semibold text-forest">
            <Truck size={16} className="text-leaf" />
            {sameDay ? 'Your rider' : 'Courier tracking'}
          </p>
          {rider ? <p className="mt-1 text-forest">{rider}</p> : null}
          {order.trackingNumber && !sameDay ? (
            <p className="mt-1 font-mono text-[13px] text-muted">{order.trackingNumber}</p>
          ) : null}
          {trackLink ? (
            <a
              href={trackLink}
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-forest px-4 py-2.5 text-[13px] font-semibold text-sand"
            >
              {sameDay ? 'See rider on map' : 'Track parcel'}
            </a>
          ) : null}
        </div>
      ) : null}

      <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-forest/10">
        <ul className="space-y-2.5">
          {order.items.map((i, idx) => (
            <li key={i.id ?? idx} className="flex items-center gap-3">
              <span className="relative size-12 shrink-0 overflow-hidden rounded-xl bg-[#F2EEE8]">
                {i.image ? (
                  <SafeImage src={i.image} alt="" fill fit="contain" />
                ) : (
                  <span className="flex h-full w-full items-center justify-center">
                    <Package size={16} className="text-leaf" />
                  </span>
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-[13px] font-medium text-forest">
                  {i.name.replace(/\*\*/g, '')}
                </span>
                <span className="text-[11px] text-muted">Qty {i.quantity}</span>
              </span>
              <span className="shrink-0 text-[13px] font-semibold tabular-nums text-forest">
                {formatInr(i.lineTotal ?? i.price * i.quantity)}
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-4 space-y-1.5 border-t border-forest/10 pt-3 text-[13px] text-muted">
          <p className={row}>
            <span>Items</span>
            <span className="tabular-nums">{formatInr(order.subtotal)}</span>
          </p>
          {Number(order.discountAmount) > 0 ? (
            <p className={row}>
              <span>Discount{order.couponCode ? ` (${order.couponCode})` : ''}</span>
              <span className="tabular-nums">−{formatInr(order.discountAmount)}</span>
            </p>
          ) : null}
          <p className={row}>
            <span>{sameDay ? 'Same-day delivery' : 'Delivery'}</span>
            <span className="tabular-nums">
              {Number(order.shippingFee) > 0 ? formatInr(order.shippingFee) : 'Free'}
            </span>
          </p>
          <p className={cn(row, 'pt-1 text-[15px] font-semibold text-forest')}>
            <span>Total</span>
            <span className="tabular-nums">{formatInr(order.total)}</span>
          </p>
          <p className="pt-1 text-[12px]">{customerPaymentLine(order, formatInr)}</p>
        </div>
      </div>

      <div className="rounded-2xl bg-white p-4 text-sm shadow-sm ring-1 ring-forest/10">
        <p className="flex items-center gap-2 font-semibold text-forest">
          <MapPin size={16} className="text-leaf" />
          Delivering to
        </p>
        <p className="mt-1 text-forest">{order.customerName}</p>
        <p className="text-[13px] leading-relaxed text-muted">
          {order.shippingAddress}
          <br />
          {order.shippingCity}, {order.shippingState} {order.shippingPincode}
        </p>
      </div>

      {waSupport ? (
        <a
          href={waSupport}
          target="_blank"
          rel="noreferrer"
          className="flex items-center justify-center gap-2 rounded-full py-3 text-[13px] font-semibold text-forest ring-1 ring-forest/15"
        >
          <MessageCircle size={16} />
          Need help? Chat on WhatsApp
        </a>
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
