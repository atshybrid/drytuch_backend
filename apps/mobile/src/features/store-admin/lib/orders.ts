import type { Order, OrderStatus, Product } from '../data/sample';

export const formatINR = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');

/** Short, readable order ref for cards and headers (full UUID stays in search & copy). */
export function orderShortId(id: string): string {
  const stripped = id.replace(/-/g, '');
  if (stripped.length >= 8) {
    return `#${stripped.slice(0, 4).toUpperCase()}·${stripped.slice(-4).toUpperCase()}`;
  }
  return id.length > 14 ? `#${id.slice(0, 8)}…` : id;
}

export type Queue = 'unpaid' | 'pack' | 'ready' | 'transit' | 'delivered' | 'cancelled';
export const QUEUES: { key: Queue | 'all'; label: string }[] = [
  { key: 'all', label: 'All' }, { key: 'unpaid', label: 'Unpaid' }, { key: 'pack', label: 'To pack' },
  { key: 'ready', label: 'Ready to ship' }, { key: 'transit', label: 'In transit' },
  { key: 'delivered', label: 'Delivered' }, { key: 'cancelled', label: 'Cancelled' },
];
export const QUEUE_HELP: Record<Queue, string> = {
  unpaid: 'Not safe to pack. Online payment is missing or the COD prepay has not arrived.',
  pack: 'Paid or COD prepay received. Pack these next.',
  ready: 'Packed. Create the Delhivery AWB and schedule pickup.',
  transit: 'Handed to Delhivery. Tracking updates automatically.',
  delivered: 'Delivered. Collect COD cash where a balance is still due.',
  cancelled: 'Cancelled orders. Stock has been restored.',
};

/** Mirrors backend rule: isFulfillmentPaid = PAID or (COD + PARTIAL). */
export const isFulfillmentPaid = (o: Order) => o.paymentStatus === 'PAID' || (o.method === 'COD' && o.paymentStatus === 'PARTIAL');

export function queueOf(o: Order): Queue {
  if (o.status === 'CANCELLED') return 'cancelled';
  if (o.status === 'DELIVERED') return 'delivered';
  if (o.status === 'SHIPPED') return 'transit';
  if (!isFulfillmentPaid(o)) return 'unpaid';
  if (o.status === 'PROCESSING') return 'ready';
  return 'pack';
}

export function countQueues(orders: Order[]) {
  const c: Record<Queue, number> = { unpaid: 0, pack: 0, ready: 0, transit: 0, delivered: 0, cancelled: 0 };
  orders.forEach((o) => c[queueOf(o)]++);
  return c;
}

/** Shipping tier: ₹80 below ₹1,000, free above. COD prepay = delivery fee, or 5% when shipping is free. */
export function orderMath(o: Order, products: Product[]) {
  const sub = o.items.reduce((s, it) => s + (products.find((p) => p.id === it.productId)?.price ?? 0) * it.qty, 0);
  const ship = sub >= 1000 ? 0 : 80;
  const total = sub + ship;
  const prepay = o.method === 'COD' ? (ship > 0 ? ship : Math.round(total * 0.05)) : 0;
  return { sub, ship, total, prepay, balance: total - prepay };
}

export const STATUS_LABEL: Record<OrderStatus, { label: string; tone: Tone }> = {
  PENDING: { label: 'Pending', tone: 'neutral' }, CONFIRMED: { label: 'Confirmed', tone: 'info' },
  PROCESSING: { label: 'Packed', tone: 'primary' }, SHIPPED: { label: 'Shipped', tone: 'info' },
  DELIVERED: { label: 'Delivered', tone: 'ok' }, CANCELLED: { label: 'Cancelled', tone: 'bad' },
};
export type Tone = 'ok' | 'warn' | 'bad' | 'info' | 'primary' | 'neutral';

export function paymentBadge(o: Order, balance: number, prepay: number): { label: string; tone: Tone } {
  switch (o.paymentStatus) {
    case 'PAID': return { label: 'Paid', tone: 'ok' };
    case 'PARTIAL': return { label: `COD · ${formatINR(balance)} due`, tone: 'warn' };
    case 'FAILED': return { label: 'Payment failed', tone: 'bad' };
    case 'REFUNDED': return { label: 'Refunded', tone: 'neutral' };
    default: return { label: o.method === 'COD' ? `Prepay ${formatINR(prepay)} pending` : 'Unpaid', tone: 'bad' };
  }
}

export function stepsDone(o: Order) {
  const paid = isFulfillmentPaid(o);
  let d = paid ? 1 : 0;
  if (paid && ['CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED'].includes(o.status)) d = 2;
  if (['PROCESSING', 'SHIPPED', 'DELIVERED'].includes(o.status)) d = 3;
  if (['SHIPPED', 'DELIVERED'].includes(o.status)) d = 4;
  if (o.status === 'DELIVERED') d = 5;
  return d;
}

export const initials = (name: string) => name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();

/** Product names from the web admin sometimes arrive with markdown/emoji ("**Rose Bouquet** 🌹"). Clean for display. */
export const cleanName = (s: string) =>
  s.replace(/\*\*/g, '').replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '').replace(/\s{2,}/g, ' ').trim();
