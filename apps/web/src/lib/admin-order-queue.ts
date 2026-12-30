import type { StoreOrder } from '@/lib/api/types';

export type OrderQueue =
  | 'all'
  | 'unpaid'
  | 'to_pack'
  | 'packing'
  | 'ready_ship'
  | 'in_transit'
  | 'delivered'
  | 'cancelled';

export const ORDER_QUEUES: Array<{ id: OrderQueue; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'unpaid', label: 'Unpaid' },
  { id: 'to_pack', label: 'To pack' },
  { id: 'packing', label: 'Packing' },
  { id: 'ready_ship', label: 'Ready to ship' },
  { id: 'in_transit', label: 'In transit' },
  { id: 'delivered', label: 'Delivered' },
  { id: 'cancelled', label: 'Cancelled' },
];

function isCodOrder(o: StoreOrder): boolean {
  return o.paymentMethod === 'COD' || o.paymentMode === 'COD';
}

/** Paid in full, COD prepay received, or backend `canShip` (incl. legacy COD). */
export function isFulfillmentPaid(o: StoreOrder): boolean {
  if (o.canShip) return true;
  if (o.paymentStatus === 'PAID') return true;
  if (isCodOrder(o) && o.paymentStatus === 'PARTIAL') return true;
  if (
    isCodOrder(o) &&
    o.paymentStatus === 'PENDING' &&
    Number(o.codPrepayRequired ?? 0) === 0 &&
    (o.status === 'CONFIRMED' || o.status === 'PROCESSING' || o.status === 'SHIPPED')
  ) {
    return true;
  }
  return false;
}

export function isReadyForDelhiveryManifest(o: StoreOrder): boolean {
  if (!isFulfillmentPaid(o)) return false;
  if (o.status === 'CANCELLED' || o.status === 'DELIVERED' || o.status === 'PENDING') {
    return false;
  }
  return true;
}

export function orderQueue(o: StoreOrder): OrderQueue | null {
  if (o.status === 'CANCELLED') return null;
  if (!isFulfillmentPaid(o)) return 'unpaid';
  if (o.status === 'DELIVERED') return 'delivered';
  if (o.delhiveryWaybill || o.trackingNumber || o.status === 'SHIPPED') return 'in_transit';
  if (o.status === 'PROCESSING') return 'ready_ship';
  if (o.status === 'CONFIRMED' || o.status === 'PENDING') return 'to_pack';
  return 'all';
}

export function isOpenUnpaid(o: StoreOrder): boolean {
  return o.status !== 'CANCELLED' && !isFulfillmentPaid(o);
}

export function isFulfillmentAheadOfPayment(o: StoreOrder): boolean {
  return (
    isOpenUnpaid(o) &&
    (o.status === 'PROCESSING' || o.status === 'SHIPPED' || o.status === 'DELIVERED')
  );
}

export function orderListActionChip(
  o: StoreOrder,
): { label: string; className: string; mono?: boolean } | null {
  // Closed orders: the status badge already says it — no extra chip.
  if (o.status === 'CANCELLED') return null;
  if (o.status === 'DELIVERED') return null;
  if (o.deliveryMethod === 'SAME_DAY' && o.courierProvider && o.status === 'SHIPPED') {
    return { label: 'Rider on the way', className: 'bg-violet-100 text-violet-900' };
  }
  if (o.delhiveryWaybill) {
    return {
      label: o.delhiveryWaybill,
      className: 'bg-violet-100 text-violet-900',
      mono: true,
    };
  }
  if (isFulfillmentPaid(o)) {
    return {
      label: o.packageWeightKg ? 'Packed' : 'Pack',
      className: 'bg-blue-100 text-blue-900',
    };
  }
  if (isFulfillmentAheadOfPayment(o)) {
    return {
      label: "Unpaid — don't ship",
      className: 'bg-red-100 text-red-900',
    };
  }
  return { label: 'Awaiting pay', className: 'bg-amber-100 text-amber-900' };
}

export function listSummary(orders: StoreOrder[]) {
  const counts = countByQueue(orders);
  const paid = orders.filter((o) => isFulfillmentPaid(o) && o.status !== 'CANCELLED').length;
  return { ...counts, paid };
}

export function matchesQueue(o: StoreOrder, queue: OrderQueue): boolean {
  if (queue === 'all') return true;
  if (queue === 'cancelled') return o.status === 'CANCELLED';
  if (queue === 'unpaid') return isOpenUnpaid(o);
  const q = orderQueue(o);
  if (queue === 'packing') {
    return (
      isFulfillmentPaid(o) &&
      !o.delhiveryWaybill &&
      !o.trackingNumber &&
      o.status === 'PROCESSING' &&
      !o.packageWeightKg
    );
  }
  if (queue === 'ready_ship') {
    // Closed or already shipped orders keep their packed weight, so check status too.
    if (q !== 'ready_ship' && q !== 'to_pack') return false;
    return (
      isFulfillmentPaid(o) &&
      !o.delhiveryWaybill &&
      !o.trackingNumber &&
      (o.status === 'PROCESSING' || Boolean(o.packageWeightKg))
    );
  }
  return q === queue;
}

export function countByQueue(orders: StoreOrder[]): Record<OrderQueue, number> {
  const counts: Record<OrderQueue, number> = {
    all: orders.length,
    unpaid: 0,
    to_pack: 0,
    packing: 0,
    ready_ship: 0,
    in_transit: 0,
    delivered: 0,
    cancelled: 0,
  };
  for (const o of orders) {
    if (matchesQueue(o, 'unpaid')) counts.unpaid += 1;
    if (matchesQueue(o, 'to_pack')) counts.to_pack += 1;
    if (matchesQueue(o, 'packing')) counts.packing += 1;
    if (matchesQueue(o, 'ready_ship')) counts.ready_ship += 1;
    if (matchesQueue(o, 'in_transit')) counts.in_transit += 1;
    if (matchesQueue(o, 'delivered')) counts.delivered += 1;
    if (matchesQueue(o, 'cancelled')) counts.cancelled += 1;
  }
  return counts;
}

export function pipelineStep(order: StoreOrder): number {
  if (!isFulfillmentPaid(order)) return 0;
  if (order.status === 'PENDING' || order.status === 'CONFIRMED') return 1;
  if (!order.packageWeightKg && order.status !== 'PROCESSING') return 2;
  if (!order.delhiveryWaybill && !order.trackingNumber) return 3;
  const pickup = (order.delhiveryStatus ?? '').toLowerCase().includes('pickup');
  if (!pickup && order.status !== 'SHIPPED' && order.status !== 'DELIVERED') return 4;
  if (order.status !== 'DELIVERED') return 5;
  return 6;
}

export type OrderBadge = { label: string; className: string };

/** How the parcel goes out. Always shown, so a standard order is never left unlabelled. */
export function orderDeliveryBadge(o: StoreOrder): OrderBadge {
  return o.deliveryMethod === 'SAME_DAY'
    ? { label: 'Same-day', className: 'bg-violet-100 text-violet-900' }
    : { label: 'Standard', className: 'bg-slate-100 text-slate-700' };
}

/** Whether the money is in, and what is still to be collected. */
export function orderPaymentBadge(o: StoreOrder): OrderBadge {
  const ok = 'bg-emerald-100 text-emerald-900';
  const due = 'bg-amber-100 text-amber-900';
  const off = 'bg-slate-100 text-slate-700';
  if (o.paymentStatus === 'REFUNDED') return { label: 'Refunded', className: off };
  if (isCodOrder(o)) {
    if (o.paymentStatus === 'PAID') return { label: 'COD, cash collected', className: ok };
    if (o.status === 'CANCELLED') return { label: 'COD', className: off };
    if (!isFulfillmentPaid(o)) return { label: 'COD, advance not paid', className: due };
    const balance = Math.round(Number(o.codBalanceDue ?? 0));
    return balance > 0
      ? { label: `COD, collect ₹${balance.toLocaleString('en-IN')}`, className: due }
      : { label: 'COD', className: due };
  }
  if (o.paymentStatus === 'PAID') return { label: 'Paid online', className: ok };
  if (o.status === 'CANCELLED') return { label: 'Not paid', className: off };
  return {
    label: o.paymentStatus === 'FAILED' ? 'Payment failed' : 'Not paid',
    className: due,
  };
}

export type NextStepTone = 'act' | 'wait' | 'move' | 'done' | 'off';

/**
 * One plain-language line per order: what the owner should do next (or what we are
 * waiting for). Used by the order list and the order screen so both say the same thing.
 */
export function orderNextStep(o: StoreOrder): { label: string; hint: string; tone: NextStepTone } {
  const cod = isCodOrder(o);
  const balance = Number(o.codBalanceDue ?? 0);
  const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

  if (o.status === 'CANCELLED') {
    return { label: 'Cancelled', hint: o.cancelReason || 'No action needed', tone: 'off' };
  }
  if (o.status === 'DELIVERED') {
    return {
      label: 'Delivered',
      hint: cod && balance > 0 ? `Collect ${inr(balance)} cash` : 'All done',
      tone: 'done',
    };
  }
  if (!isFulfillmentPaid(o)) {
    return cod
      ? {
          label: 'Waiting for advance',
          hint: `Customer must pay ${inr(Number(o.codPrepayRequired ?? 0))} online first. Don't pack yet.`,
          tone: 'wait',
        }
      : {
          label: 'Waiting for payment',
          hint: "Customer hasn't paid yet. Don't pack yet.",
          tone: 'wait',
        };
  }
  const codNote = cod && balance > 0 ? ` Collect ${inr(balance)} cash on delivery.` : '';
  if (o.deliveryMethod === 'SAME_DAY') {
    if (o.status === 'SHIPPED') {
      return {
        label: 'Rider on the way',
        hint: 'Mark delivered when the customer gets it.',
        tone: 'move',
      };
    }
    if (!o.courierOrderId) {
      return { label: 'Pack & book a rider', hint: 'Same-day order: deliver today.', tone: 'act' };
    }
    return { label: 'Rider booked', hint: 'Hand the parcel to the rider.', tone: 'move' };
  }
  if (o.status === 'SHIPPED') {
    return { label: 'On the way', hint: `With the courier.${codNote}`.trim(), tone: 'move' };
  }
  if (o.delhiveryWaybill || o.trackingNumber) {
    return {
      label: 'Hand over to courier',
      hint: 'Shipment created. Waiting for pickup.',
      tone: 'move',
    };
  }
  if (o.status === 'PROCESSING' || o.packageWeightKg) {
    return {
      label: 'Create shipment',
      hint: `Packed. Book the courier pickup.${codNote}`,
      tone: 'act',
    };
  }
  const payNote = !cod
    ? 'Pack the items, then book the courier.'
    : balance > 0
      ? `COD: collect ${inr(balance)} cash on delivery.`
      : 'COD order.';
  return { label: 'Pack this order', hint: payNote, tone: 'act' };
}

export const NEXT_STEP_TONE_CLASS: Record<NextStepTone, string> = {
  act: 'bg-[var(--nc-ink)] text-[var(--nc-paper)]',
  wait: 'bg-amber-100 text-amber-900',
  move: 'bg-sky-100 text-sky-900',
  done: 'bg-emerald-100 text-emerald-900',
  off: 'bg-slate-100 text-slate-600',
};
