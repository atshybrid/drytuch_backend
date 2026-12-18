function round2(n: number) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** Billing qty on supply bill line → base stock units (pcs) using uom e.g. CASE×24. */
export function stockUnitsFromBillUom(billingQty: number, uom: string | null | undefined): number {
  const qty = Number(billingQty);
  if (!Number.isFinite(qty) || qty <= 0) return 0;
  const raw = (uom ?? 'PCS').trim();
  const casePack = raw.match(/CASE\s*[×x*]\s*(\d+(?:\.\d+)?)/i);
  if (casePack) {
    const upc = Number(casePack[1]) || 12;
    return round2(qty * upc);
  }
  if (/^CASE$/i.test(raw)) return round2(qty * 12);
  return round2(qty);
}
