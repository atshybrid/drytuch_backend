import type { StoreOrder } from '@/lib/api/types';

export type CustomerOrderTone = 'wait' | 'progress' | 'done' | 'off';

export type CustomerOrderStatus = {
  /** Short status, e.g. "On the way" */
  label: string;
  /** One plain sentence for the customer */
  hint: string;
  tone: CustomerOrderTone;
  /** 0 Placed · 1 Packed · 2 On the way · 3 Delivered; -1 = not started (unpaid / cancelled) */
  step: number;
};

export const CUSTOMER_ORDER_STEPS = ['Placed', 'Packed', 'On the way', 'Delivered'] as const;

function isCod(o: StoreOrder) {
  return o.paymentMode === 'COD' || o.paymentMethod === 'COD';
}

/** Money taken (or COD prepay in) so the shop will start packing. */
function paidEnough(o: StoreOrder) {
  if (o.canShip) return true;
  if (o.paymentStatus === 'PAID') return true;
  return isCod(o) && (o.paymentStatus === 'PARTIAL' || Number(o.codPrepayRequired ?? 0) === 0);
}

/** Plain-language order status for shoppers (track page and account). */
export function customerOrderStatus(o: StoreOrder): CustomerOrderStatus {
  const sameDay = o.deliveryMethod === 'SAME_DAY';
  if (o.status === 'CANCELLED') {
    return {
      label: o.paymentStatus === 'REFUNDED' ? 'Cancelled · refunded' : 'Cancelled',
      hint:
        o.paymentStatus === 'REFUNDED'
          ? 'Your money is on its way back. Banks take 5–7 working days.'
          : o.cancelReason || 'This order was cancelled.',
      tone: 'off',
      step: -1,
    };
  }
  if (o.status === 'DELIVERED') {
    return { label: 'Delivered', hint: 'Enjoy your order — thank you for shopping with us.', tone: 'done', step: 3 };
  }
  if (!paidEnough(o)) {
    return {
      label: 'Waiting for payment',
      hint: isCod(o)
        ? 'Pay the small online advance to confirm. The rest is paid in cash on delivery.'
        : 'Complete payment to confirm your order. We start packing once it is paid.',
      tone: 'wait',
      step: -1,
    };
  }
  const shipped = o.status === 'SHIPPED' || Boolean(o.trackingNumber || o.delhiveryWaybill);
  if (shipped) {
    return {
      label: 'On the way',
      hint: sameDay
        ? 'Our rider is bringing it to you today.'
        : 'With the courier. Use the tracking link below for live updates.',
      tone: 'progress',
      step: 2,
    };
  }
  if (o.status === 'PROCESSING' || o.packageWeightKg) {
    return {
      label: 'Packed',
      hint: sameDay ? 'Packed — a rider will pick it up soon.' : 'Packed — handing it to the courier soon.',
      tone: 'progress',
      step: 1,
    };
  }
  return {
    label: 'Order confirmed',
    hint: sameDay ? 'We are packing it for delivery today.' : 'We are packing your order.',
    tone: 'progress',
    step: 0,
  };
}

/** How the customer pays, in one line. */
export function customerPaymentLine(o: StoreOrder, formatInr: (n: number) => string) {
  if (o.paymentStatus === 'REFUNDED') return 'Refunded';
  if (isCod(o)) {
    const due = Number(o.codBalanceDue ?? 0);
    const advance = Number(o.codPrepaidAmount ?? 0);
    if (o.status === 'DELIVERED' || o.paymentStatus === 'PAID') return 'Cash on delivery · paid';
    if (o.paymentStatus === 'PARTIAL') {
      return `Advance ${formatInr(advance)} paid · pay ${formatInr(due)} in cash on delivery`;
    }
    return 'Cash on delivery';
  }
  if (o.paymentStatus === 'PAID') return 'Paid online';
  return 'Not paid yet';
}

/** Best tracking link: rider live link for same-day, courier link otherwise. */
export function customerTrackingLink(o: StoreOrder) {
  return o.courierMeta?.trackingUrl || o.trackingUrl || null;
}
