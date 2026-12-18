export function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(' ');
}

export function formatInr(n: number | string | null | undefined) {
  const v = Number(n);
  if (!Number.isFinite(v)) return '—';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(v);
}

/** % off when MRP (compareAt) > sell price. */
export function discountPercent(
  price: number | string | null | undefined,
  mrp: number | string | null | undefined,
): number | null {
  const sell = Number(price);
  const compare = Number(mrp);
  if (!Number.isFinite(sell) || !Number.isFinite(compare) || compare <= sell || sell < 0) {
    return null;
  }
  return Math.round(((compare - sell) / compare) * 100);
}
