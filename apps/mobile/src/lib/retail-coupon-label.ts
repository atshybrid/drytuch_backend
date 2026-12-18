import { formatInr } from './format';

export function retailCouponDiscountLabel(c: {
  discountPercent: number;
  discountAmount?: number | null;
}): string {
  const flat = c.discountAmount != null ? Number(c.discountAmount) : 0;
  if (flat > 0) return `${formatInr(flat)} off`;
  const pct = Number(c.discountPercent);
  if (pct > 0) return `${pct}% off`;
  return 'Discount';
}
