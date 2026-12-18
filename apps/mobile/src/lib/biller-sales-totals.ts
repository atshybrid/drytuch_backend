import type { BranchCounterTodayPayload } from './branch-counter-types';

type TenderRow = { paymentMode?: string; amount?: number };

type BillLike = {
  paymentMode?: string;
  grandTotal: number;
  payments?: TenderRow[] | null;
};

export function totalsFromBills(bills: BillLike[]) {
  let cashSales = 0;
  let upiSales = 0;
  let cardSales = 0;
  let otherSales = 0;
  for (const b of bills) {
    const total = Number(b.grandTotal ?? 0);
    if (total <= 0) continue;
    const payRows = (b.payments ?? []).filter((p) => Number(p.amount) > 0);
    if (payRows.length > 0) {
      for (const p of payRows) {
        const amt = Number(p.amount);
        const mode = String(p.paymentMode ?? '').toUpperCase();
        if (mode === 'CASH') cashSales += amt;
        else if (mode === 'UPI') upiSales += amt;
        else if (mode === 'BANK' || mode === 'CARD') cardSales += amt;
        else otherSales += amt;
      }
      continue;
    }
    const mode = String(b.paymentMode ?? 'CASH').toUpperCase();
    if (mode === 'SPLIT') {
      otherSales += total;
      continue;
    }
    if (mode === 'CASH') cashSales += total;
    else if (mode === 'UPI') upiSales += total;
    else if (mode === 'BANK' || mode === 'CARD') cardSales += total;
    else otherSales += total;
  }
  const totalSales = cashSales + upiSales + cardSales + otherSales;
  return {
    cashSales,
    upiSales,
    cardSales,
    otherSales,
    totalSales,
    billCount: bills.filter((b) => Number(b.grandTotal) > 0).length,
  };
}

function apiPaymentSplitSum(api: BranchCounterTodayPayload['shiftTotals']) {
  return (
    Number(api.cashSales ?? 0) +
    Number(api.upiSales ?? 0) +
    Number(api.cardSales ?? 0) +
    Number(api.otherSales ?? 0)
  );
}

function billsHaveTenderLines(bills: BillLike[]) {
  return bills.some((b) => (b.payments ?? []).some((p) => Number(p.amount) > 0));
}

/** Prefer API shift totals; fill gaps from today's bill list when split is missing or zero. */
export function mergeShiftTotalsForDisplay(
  api: BranchCounterTodayPayload['shiftTotals'],
  bills: BillLike[],
  openingCash?: number,
): BranchCounterTodayPayload['shiftTotals'] {
  const fromBills = totalsFromBills(bills);
  if (fromBills.totalSales <= 0) return api;

  const apiTotal = Number(api.totalSales ?? 0);
  const split = apiPaymentSplitSum(api);
  let useBills =
    apiTotal <= 0 ||
    split <= 0 ||
    (apiTotal > 0 && Math.abs(split - apiTotal) > 0.02);

  // API can show full total as cash while bills have split tender rows — totals still match.
  if (!useBills && billsHaveTenderLines(bills)) {
    const apiNonCash =
      Number(api.upiSales ?? 0) + Number(api.cardSales ?? 0) + Number(api.otherSales ?? 0);
    const billNonCash = fromBills.upiSales + fromBills.cardSales + fromBills.otherSales;
    if (billNonCash > 0.01 && apiNonCash < 0.01) useBills = true;
  }

  if (!useBills) return api;

  const open =
    openingCash ??
    Math.max(
      0,
      Number(api.netHandoverCash ?? api.expectedCashInDrawer ?? 0) -
        Number(api.cashSales ?? 0) +
        Number(api.cashExpenses ?? 0) +
        Number(api.returns ?? 0),
    );
  const cashExpenses = Number(api.cashExpenses ?? 0);
  const returns = Number(api.returns ?? 0);
  const expectedCashInDrawer = Math.round((open + fromBills.cashSales - cashExpenses - returns) * 100) / 100;

  return {
    ...api,
    cashSales: fromBills.cashSales,
    upiSales: fromBills.upiSales,
    cardSales: fromBills.cardSales,
    otherSales: fromBills.otherSales,
    totalSales: fromBills.totalSales,
    billCount: Math.max(api.billCount ?? 0, fromBills.billCount),
    expectedCashInDrawer,
    netHandoverCash: expectedCashInDrawer,
  };
}
