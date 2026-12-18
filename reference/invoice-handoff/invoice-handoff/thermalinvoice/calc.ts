// Prices are GST-INCLUSIVE (MRP). taxable = net / (1 + rate). All rounding to 2 decimals happens here and nowhere else.
import { InvoiceData } from './types';
export const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
/** Indian grouping, always 2 decimals: 1592 -> "1,592.00", 123456.5 -> "1,23,456.50". No Intl needed (Hermes safe). */
export function money(n: number): string {
  const neg = n < 0, [i, f] = Math.abs(r2(n)).toFixed(2).split('.');
  const g = i.length > 3 ? i.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + i.slice(-3) : i;
  return (neg ? '-' : '') + g + '.' + f;
}
export function calc(d: InvoiceData) {
  const lines = d.items.map(it => { const gross = r2(it.mrp * it.qty), disc = r2(it.discount || 0), net = r2(gross - disc), taxable = r2(net / (1 + it.gstRate / 100)); return { it, gross, disc, net, taxable, tax: r2(net - taxable) }; });
  const slabMap = new Map<number, { rate: number; taxable: number; tax: number }>();
  lines.forEach(l => { const s = slabMap.get(l.it.gstRate) || { rate: l.it.gstRate, taxable: 0, tax: 0 }; s.taxable = r2(s.taxable + l.taxable); s.tax = r2(s.tax + l.tax); slabMap.set(l.it.gstRate, s); });
  const slabs = [...slabMap.values()].sort((a, b) => a.rate - b.rate).map(s => ({ ...s, cgst: r2(s.tax / 2), sgst: r2(s.tax - r2(s.tax / 2)) }));
  const gross = r2(lines.reduce((a, l) => a + l.gross, 0)), discount = r2(lines.reduce((a, l) => a + l.disc, 0)), net = r2(gross - discount);
  const roundOff = r2(Math.round(net) - net), total = r2(net + roundOff);
  return { lines, slabs, gross, discount, net, roundOff, total, totalTax: r2(slabs.reduce((a, s) => a + s.tax, 0)), qty: lines.reduce((a, l) => a + l.it.qty, 0), paid: r2(d.payments.reduce((a, p) => a + p.amount, 0)) };
}
