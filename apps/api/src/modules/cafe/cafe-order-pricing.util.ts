import type { Decimal } from '@prisma/client/runtime/library';

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export type CafeMenuItemPriceInput = {
  price: number | Decimal;
  gstPercent: number | Decimal;
};

export type CafeComputedLine = {
  unitPrice: number;
  gstPercent: number;
  quantity: number;
  lineSubtotal: number;
  taxAmount: number;
  lineTotal: number;
};

/** Same rules as CafeOrderService.createOrder line loop (non-pass items). */
export function computeCafeOrderLine(
  item: CafeMenuItemPriceInput,
  quantity: number,
  opts?: { isPassItem?: boolean },
): CafeComputedLine {
  const isPassItem = opts?.isPassItem ?? false;
  const unitPrice = isPassItem ? 0 : Number(item.price);
  const gstPercent = isPassItem ? 0 : Number(item.gstPercent);
  const qty = quantity;
  const lineSubtotal = round2(unitPrice * qty);
  const taxAmount = isPassItem ? 0 : round2((lineSubtotal * gstPercent) / 100);
  const lineTotal = round2(lineSubtotal + taxAmount);
  return {
    unitPrice,
    gstPercent,
    quantity: qty,
    lineSubtotal,
    taxAmount,
    lineTotal,
  };
}

export type CafeDraftLineTotals = {
  lineSubtotal: number;
  taxAmount: number;
  lineTotal: number;
};

export function sumCafeDraftTotals(lines: CafeDraftLineTotals[]): {
  subtotal: number;
  tax: number;
  total: number;
} {
  let subtotal = 0;
  let tax = 0;
  for (const l of lines) {
    subtotal += l.lineSubtotal;
    tax += l.taxAmount;
  }
  return {
    subtotal: round2(subtotal),
    tax: round2(tax),
    total: round2(subtotal + tax),
  };
}
