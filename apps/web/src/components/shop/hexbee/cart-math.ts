// apps/web/src/components/shop/hexbee/cart-math.ts
// Fixes "NaN" qty and "—" totals: every number goes through toNum(), so a missing
// or differently-named field can never turn the bill into NaN.

export const toNum = (v: unknown, fallback = 0): number => {
  const n = typeof v === 'string' ? parseFloat(v) : Number(v);
  return Number.isFinite(n) ? n : fallback;
};

export const inr = (n: unknown): string =>
  '₹' + Math.round(toNum(n)).toLocaleString('en-IN');

/** Normalise whatever shape our cart store returns into one shape the UI uses. */
export type CartLine = {
  key: string; name: string; size: string; image?: string; category?: string;
  qty: number; price: number; mrp: number; line: number; lineMrp: number;
};

export function normaliseLine(item: any, lineKey?: string): CartLine {
  const qty = Math.max(0, Math.floor(toNum(item.quantity ?? item.qty ?? item.count, 0)));
  const price = toNum(item.price ?? item.variant?.price ?? item.salePrice, 0);
  const mrp =
    toNum(item.mrp ?? item.variant?.mrp ?? item.compareAt ?? item.compareAtPrice, price) ||
    price;
  return {
    key: lineKey ?? String(item.id ?? item.key ?? `${item.productId}:${item.variantId ?? ''}`),
    name: item.name ?? item.product?.name ?? '',
    size: item.size ?? item.sizeLabel ?? item.variant?.name ?? item.variant?.label ?? '',
    image: item.image ?? item.product?.images?.[0],
    category: item.category ?? item.hexbeeCat ?? item.product?.category?.slug,
    qty, price, mrp, line: price * qty, lineMrp: mrp * qty,
  };
}

export type Totals = {
  lines: CartLine[]; count: number; sub: number; mrp: number;
  disc: number; ship: number; total: number; save: number;
};

export function computeTotals(
  items: any[],
  opts: { couponPct?: number; couponMin?: number; freeAt?: number; shipFee?: number } = {},
): Totals {
  const { couponPct = 0, couponMin = 0, freeAt = 599, shipFee = 49 } = opts;
  const lines = (items ?? []).map((item) => normaliseLine(item)).filter((l) => l.qty > 0);
  const count = lines.reduce((a, l) => a + l.qty, 0);
  const sub = lines.reduce((a, l) => a + l.line, 0);
  const mrp = lines.reduce((a, l) => a + l.lineMrp, 0);
  const disc = couponPct && sub >= couponMin ? Math.round((sub * couponPct) / 100) : 0;
  const ship = count && sub < freeAt ? shipFee : 0;
  const total = Math.max(0, sub - disc + ship);
  return { lines, count, sub, mrp, disc, ship, total, save: Math.max(0, mrp - sub) + disc };
}

export const payLabel = (method: 'upi' | 'card' | 'cod', total: number) =>
  method === 'cod' ? `Place order · ${inr(total)}` : `Pay ${inr(total)} · ${method === 'upi' ? 'UPI' : 'Card'}`;
