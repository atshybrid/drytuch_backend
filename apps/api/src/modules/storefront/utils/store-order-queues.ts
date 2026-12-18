import type { StoreOrderStatus, StorePaymentMethod, StorePaymentStatus } from '@prisma/client';

/** Matches mobile `store-admin/lib/orders.ts` queue buckets. */
export type StoreQueue = 'unpaid' | 'pack' | 'ready' | 'transit' | 'delivered' | 'cancelled';

export type OrderQueueInput = {
  status: StoreOrderStatus;
  paymentStatus: StorePaymentStatus;
  paymentMethod: StorePaymentMethod;
};

export function isFulfillmentPaid(o: OrderQueueInput & { codPrepayRequired?: unknown }): boolean {
  if (o.paymentStatus === 'PAID') return true;
  if (o.paymentMethod === 'COD' && o.paymentStatus === 'PARTIAL') return true;
  if (
    o.paymentMethod === 'COD' &&
    o.paymentStatus === 'PENDING' &&
    Number(o.codPrepayRequired ?? 0) === 0 &&
    (o.status === 'CONFIRMED' || o.status === 'PROCESSING' || o.status === 'SHIPPED')
  ) {
    return true;
  }
  return false;
}

export function queueOf(o: OrderQueueInput): StoreQueue {
  if (o.status === 'CANCELLED') return 'cancelled';
  if (o.status === 'DELIVERED') return 'delivered';
  if (o.status === 'SHIPPED') return 'transit';
  if (!isFulfillmentPaid(o)) return 'unpaid';
  if (o.status === 'PROCESSING') return 'ready';
  return 'pack';
}

export function countStoreQueues(orders: OrderQueueInput[]): Record<StoreQueue, number> {
  const c: Record<StoreQueue, number> = {
    unpaid: 0,
    pack: 0,
    ready: 0,
    transit: 0,
    delivered: 0,
    cancelled: 0,
  };
  for (const o of orders) c[queueOf(o)]++;
  return c;
}
