import type { InvoiceData } from './types';

export const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function money(n: number): string {
  const neg = n < 0;
  const [i, f] = Math.abs(r2(n)).toFixed(2).split('.');
  const g =
    i.length > 3 ? i.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + i.slice(-3) : i;
  return (neg ? '-' : '') + g + '.' + f;
}

export function calcInvoiceTotals(d: InvoiceData) {
  const rawLines = d.items.map((it) => {
    const gross = r2(it.mrp * it.qty);
    const disc = r2(it.discount || 0);
    const net = r2(gross - disc);
    return { it, gross, disc, net };
  });

  const gross = r2(rawLines.reduce((a, l) => a + l.gross, 0));
  const lineDiscount = r2(rawLines.reduce((a, l) => a + l.disc, 0));
  const billDiscount = r2(d.billDiscount?.amount ?? 0);
  const discount = r2(lineDiscount + billDiscount);
  const net = r2(gross - discount);
  const preBillNet = r2(rawLines.reduce((a, l) => a + l.net, 0));
  /** Spread bill-level coupon across lines so GST summary matches amount paid. */
  const lines = rawLines.map((l) => {
    const share = preBillNet > 0 ? l.net / preBillNet : 1;
    const adjustedNet = r2(share * net);
    const taxable = r2(adjustedNet / (1 + l.it.gstRate / 100));
    const tax = r2(adjustedNet - taxable);
    return { ...l, adjustedNet, taxable, tax };
  });

  const slabMap = new Map<number, { rate: number; taxable: number; tax: number }>();
  lines.forEach((l) => {
    const s = slabMap.get(l.it.gstRate) || { rate: l.it.gstRate, taxable: 0, tax: 0 };
    s.taxable = r2(s.taxable + l.taxable);
    s.tax = r2(s.tax + l.tax);
    slabMap.set(l.it.gstRate, s);
  });
  const slabs = [...slabMap.values()]
    .sort((a, b) => a.rate - b.rate)
    .map((s) => ({ ...s, cgst: r2(s.tax / 2), sgst: r2(s.tax - r2(s.tax / 2)) }));
  const roundOff = r2(Math.round(net) - net);
  const total = r2(net + roundOff);
  return {
    lines,
    slabs,
    gross,
    discount,
    lineDiscount,
    billDiscount,
    net,
    roundOff,
    total,
    totalTax: r2(slabs.reduce((a, s) => a + s.tax, 0)),
    qty: lines.reduce((a, l) => a + l.it.qty, 0),
    paid: r2(d.payments.reduce((a, p) => a + p.amount, 0)),
  };
}
