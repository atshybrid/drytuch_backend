export type CashDiscountSlabInput = {
  maxDays: number;
  discountPercent: number;
};

export const DEFAULT_CASH_DISCOUNT_SLABS: CashDiscountSlabInput[] = [
  { maxDays: 7, discountPercent: 3 },
  { maxDays: 15, discountPercent: 2.5 },
  { maxDays: 30, discountPercent: 1 },
];

export function round2(n: number) {
  return Math.round(n * 100) / 100;
}

export function daysSinceBillDate(billDate: Date, paymentDate: Date) {
  const b = new Date(billDate);
  b.setHours(0, 0, 0, 0);
  const p = new Date(paymentDate);
  p.setHours(0, 0, 0, 0);
  return Math.max(0, Math.round((p.getTime() - b.getTime()) / 86_400_000));
}

/** First matching slab (sorted by maxDays asc): pay within N days → discount %. */
export function matchCashDiscountSlab(
  slabs: CashDiscountSlabInput[],
  daysSinceBill: number,
): { maxDays: number; discountPercent: number } | null {
  const ordered = [...slabs]
    .filter((s) => s.maxDays > 0 && s.discountPercent > 0)
    .sort((a, b) => a.maxDays - b.maxDays);
  for (const slab of ordered) {
    if (daysSinceBill <= slab.maxDays) return slab;
  }
  return null;
}

/** GST-compliant: fixed ₹ off bill (proportional split on taxable + tax). */
export function computeFixedCashDiscountOnBill(
  bill: { subtotal: number; taxAmount: number; grandTotal: number },
  discountTotal: number,
) {
  const cap = round2(Math.min(Math.max(0, discountTotal), bill.grandTotal));
  if (cap <= 0 || bill.grandTotal <= 0) {
    return {
      discountPercent: 0,
      cashDiscountTaxable: 0,
      cashDiscountTax: 0,
      cashDiscountTotal: 0,
      invoiceSubtotal: round2(bill.subtotal),
      invoiceTaxAmount: round2(bill.taxAmount),
      invoiceGrandTotal: round2(bill.grandTotal),
    };
  }
  const ratio = cap / bill.grandTotal;
  const cashDiscountTaxable = round2(bill.subtotal * ratio);
  const cashDiscountTax = round2(bill.taxAmount * ratio);
  const cashDiscountTotal = round2(cashDiscountTaxable + cashDiscountTax);
  const discountPercent =
    bill.grandTotal > 0 ? round2((cashDiscountTotal / bill.grandTotal) * 100) : 0;
  return {
    discountPercent,
    cashDiscountTaxable,
    cashDiscountTax,
    cashDiscountTotal,
    invoiceSubtotal: round2(bill.subtotal - cashDiscountTaxable),
    invoiceTaxAmount: round2(bill.taxAmount - cashDiscountTax),
    invoiceGrandTotal: round2(bill.grandTotal - cashDiscountTotal),
  };
}

/** GST-compliant: reduce taxable value + tax proportionally (cash discount at payment). */
export function computeCashDiscountOnBill(
  bill: { subtotal: number; taxAmount: number; grandTotal: number },
  discountPercent: number,
) {
  const pct = discountPercent / 100;
  const cashDiscountTaxable = round2(bill.subtotal * pct);
  const cashDiscountTax = round2(bill.taxAmount * pct);
  const cashDiscountTotal = round2(cashDiscountTaxable + cashDiscountTax);
  return {
    discountPercent,
    cashDiscountTaxable,
    cashDiscountTax,
    cashDiscountTotal,
    invoiceSubtotal: round2(bill.subtotal - cashDiscountTaxable),
    invoiceTaxAmount: round2(bill.taxAmount - cashDiscountTax),
    invoiceGrandTotal: round2(bill.grandTotal - cashDiscountTotal),
  };
}
