/** Client-side helpers for HQ “today” pulse (sales, payments, scope). */

export type RetailBillLike = {
  retailBranchId?: string | null;
  grandTotal?: number;
  amountPaid?: number;
  paymentMode?: string | null;
  payments?: Array<{ paymentMode?: string | null; amount: number }> | null;
};

export type PaymentBreakdown = { cash: number; upi: number; card: number; other: number };

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

export function billPaymentBreakdown(bill: RetailBillLike): PaymentBreakdown {
  const payRows = (bill.payments ?? []).filter((p) => Number(p.amount) > 0);
  if (payRows.length > 0) {
    let cash = 0;
    let upi = 0;
    let card = 0;
    let other = 0;
    for (const p of payRows) {
      const amt = Number(p.amount);
      const mode = String(p.paymentMode ?? '').toUpperCase();
      if (mode === 'CASH') cash += amt;
      else if (mode === 'UPI') upi += amt;
      else if (mode === 'BANK') card += amt;
      else other += amt;
    }
    return { cash: round2(cash), upi: round2(upi), card: round2(card), other: round2(other) };
  }

  const mode = String(bill.paymentMode ?? 'CASH').toUpperCase();
  const total = Number(bill.grandTotal ?? 0);
  if (mode === 'CREDIT') {
    const paid = Number(bill.amountPaid ?? 0);
    return { cash: 0, upi: 0, card: 0, other: round2(paid) };
  }
  if (mode === 'CASH') return { cash: round2(total), upi: 0, card: 0, other: 0 };
  if (mode === 'UPI') return { cash: 0, upi: round2(total), card: 0, other: 0 };
  if (mode === 'BANK') return { cash: 0, upi: 0, card: round2(total), other: 0 };
  return { cash: 0, upi: 0, card: 0, other: round2(total) };
}

export function sumPaymentBreakdowns(bills: RetailBillLike[]): PaymentBreakdown {
  let cash = 0;
  let upi = 0;
  let card = 0;
  let other = 0;
  for (const b of bills) {
    const row = billPaymentBreakdown(b);
    cash += row.cash;
    upi += row.upi;
    card += row.card;
    other += row.other;
  }
  return { cash: round2(cash), upi: round2(upi), card: round2(card), other: round2(other) };
}

export type BranchScope = {
  legalEntityId: string;
  /** Primary GST company (factory HQ) vs child distribution entities */
  entityFilter: '' | 'primary' | string;
};

export type BranchRow = {
  id: string;
  code?: string;
  name?: string;
  legalEntityId?: string | null;
  branchType?: string | null;
};

export function filterBranches(
  branches: BranchRow[],
  primaryLegalEntityId: string | undefined,
  entityFilter: string,
): BranchRow[] {
  if (!entityFilter) return branches;
  if (entityFilter === 'primary') {
    if (!primaryLegalEntityId) return branches;
    return branches.filter((b) => (b.legalEntityId ?? null) === primaryLegalEntityId);
  }
  return branches.filter((b) => (b.legalEntityId ?? null) === entityFilter);
}

export function istToday(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}
