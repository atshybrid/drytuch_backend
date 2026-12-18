import { manufacturingApi } from './api';
import { unwrapData } from './unwrap';
import { mergeShiftTotalsForDisplay } from './biller-sales-totals';
import { counterOpeningCash, counterShiftBusinessDate } from './branch-counter-utils';
import type { BranchCounterTodayPayload } from './branch-counter-types';

export type ShiftBillRow = {
  paymentMode?: string;
  grandTotal: number;
  payments?: Array<{ paymentMode?: string; amount?: number }>;
};

export function mapShiftBillsFromReport(raw: Array<Record<string, unknown>>): ShiftBillRow[] {
  return raw.map((b) => ({
    paymentMode: b.paymentMode != null ? String(b.paymentMode) : undefined,
    grandTotal: Number(b.grandTotal ?? 0),
    payments: Array.isArray(b.payments)
      ? (b.payments as Array<Record<string, unknown>>).map((p) => ({
          paymentMode: p.paymentMode != null ? String(p.paymentMode) : undefined,
          amount: Number(p.amount ?? 0),
        }))
      : undefined,
  }));
}

/** Align counter UI cash/UPI split + expected drawer with sales report tender lines. */
export async function enrichCounterPayloadShiftTotals(
  branchId: string,
  base: BranchCounterTodayPayload,
  opts?: { mineOnly?: boolean },
): Promise<BranchCounterTodayPayload> {
  const businessDate = counterShiftBusinessDate(base);
  const opening = counterOpeningCash(base);
  try {
    const res = await manufacturingApi.retailBranchSalesReport(branchId, {
      from: businessDate,
      to: businessDate,
      mineOnly: opts?.mineOnly ?? true,
    });
    const data = unwrapData<{ bills?: Array<Record<string, unknown>> }>(res.data);
    const bills = mapShiftBillsFromReport(data.bills ?? []);
    return {
      ...base,
      shiftTotals: mergeShiftTotalsForDisplay(base.shiftTotals, bills, opening),
    };
  } catch {
    return base;
  }
}
