export type RetailPaymentTender = {
  amount: unknown;
  paymentMode?: string | null;
  notes?: string | null;
  transactionRef?: string | null;
  documentUrl?: string | null;
  documentName?: string | null;
};

export type RetailUpiPaymentChannel =
  | 'razorpay'
  | 'cashfree'
  | 'manual_photo'
  | 'manual_ref'
  | 'other';

export function formatRetailPaymentRefFromTender(
  payment: RetailPaymentTender | null | undefined,
): string | null {
  if (!payment) return null;
  const ref = String(payment.transactionRef ?? '').trim();
  if (ref) return ref;
  const notes = String(payment.notes ?? '');
  const rzp = notes.match(/Razorpay\s+PG\s*·\s*(\S+)/i);
  if (rzp?.[1]) return rzp[1];
  const cf = notes.match(/Cashfree\s+PG\s*·\s*(\S+)/i);
  if (cf?.[1]) return cf[1];
  return null;
}

export function classifyRetailUpiPaymentChannel(
  fields: Pick<RetailPaymentTender, 'paymentMode' | 'notes' | 'transactionRef' | 'documentUrl'>,
): RetailUpiPaymentChannel | null {
  const mode = String(fields.paymentMode ?? '').toUpperCase();
  if (mode !== 'UPI') return null;

  const notes = String(fields.notes ?? '').toLowerCase();
  const ref = String(fields.transactionRef ?? '').trim();

  if (notes.includes('razorpay') || ref.startsWith('pay_')) return 'razorpay';
  if (notes.includes('cashfree')) return 'cashfree';

  const hasDoc = Boolean(String(fields.documentUrl ?? '').trim());
  if (notes.includes('manual upi') || hasDoc) return 'manual_photo';
  if (notes.includes('pending accounts') || notes.includes('upi pending')) return 'manual_ref';
  if (ref) return 'manual_ref';

  return 'other';
}

export type RetailPaymentBreakdown = {
  cash: number;
  upi: number;
  card: number;
  other: number;
};

export function roundRetailMoney(n: number) {
  return Math.round(n * 100) / 100;
}

/** Sum tender rows per mode; uses payment lines when present (split bills). */
export function billPaymentBreakdown(bill: {
  paymentMode?: string | null;
  grandTotal?: unknown;
  amountPaid?: unknown;
  payments?: RetailPaymentTender[] | null;
}): RetailPaymentBreakdown {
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
    return {
      cash: roundRetailMoney(cash),
      upi: roundRetailMoney(upi),
      card: roundRetailMoney(card),
      other: roundRetailMoney(other),
    };
  }

  const mode = String(bill.paymentMode ?? 'CASH').toUpperCase();
  const total = Number(bill.grandTotal ?? 0);
  if (mode === 'CREDIT') {
    const paid = Number(bill.amountPaid ?? 0);
    return { cash: 0, upi: 0, card: 0, other: roundRetailMoney(paid) };
  }
  if (mode === 'CASH') return { cash: roundRetailMoney(total), upi: 0, card: 0, other: 0 };
  if (mode === 'UPI') return { cash: 0, upi: roundRetailMoney(total), card: 0, other: 0 };
  if (mode === 'BANK') return { cash: 0, upi: 0, card: roundRetailMoney(total), other: 0 };
  return { cash: 0, upi: 0, card: 0, other: roundRetailMoney(total) };
}

export function sumBillPaymentBreakdowns(
  bills: Array<{
    paymentMode?: string | null;
    grandTotal?: unknown;
    amountPaid?: unknown;
    payments?: RetailPaymentTender[] | null;
  }>,
): RetailPaymentBreakdown {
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
  return {
    cash: roundRetailMoney(cash),
    upi: roundRetailMoney(upi),
    card: roundRetailMoney(card),
    other: roundRetailMoney(other),
  };
}

function formatTenderAmount(amount: number) {
  return `₹${roundRetailMoney(amount).toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

export function formatRetailPaymentModeLabel(bill: {
  paymentMode?: string | null;
  payments?: RetailPaymentTender[] | null;
}): string {
  const payRows = (bill.payments ?? []).filter((p) => Number(p.amount) > 0);
  if (payRows.length > 1) {
    return payRows
      .map(
        (p) =>
          `${tenderModeLabel(p)} ${formatTenderAmount(Number(p.amount))}`,
      )
      .join(' + ');
  }
  if (payRows.length === 1) {
    return `${tenderModeLabel(payRows[0])} ${formatTenderAmount(Number(payRows[0].amount))}`;
  }
  const mode = String(bill.paymentMode ?? 'CASH').toUpperCase();
  if (mode === 'SPLIT') return 'Split';
  return tenderModeLabel({ paymentMode: mode, amount: 0 });
}

function tenderModeLabel(payment: RetailPaymentTender | string) {
  const row: RetailPaymentTender =
    typeof payment === 'string' ? { paymentMode: payment, amount: 0 } : payment;
  const m = String(row.paymentMode ?? '').toUpperCase();
  if (m === 'UPI') {
    const ch = classifyRetailUpiPaymentChannel(row);
    if (ch === 'razorpay') return 'Razorpay';
    if (ch === 'cashfree') return 'Cashfree QR';
    if (ch === 'manual_photo') return 'Manual · photo';
    if (ch === 'manual_ref') return 'Manual · ref';
    return 'UPI';
  }
  if (m === 'BANK') return 'Card';
  if (m === 'CREDIT') return 'Credit';
  if (m === 'SPLIT') return 'Split';
  return 'Cash';
}

const SPLIT_TOLERANCE = 0.05;

export function splitPaymentsWithinTolerance(
  rows: Array<{ amount: number }>,
  billTotal: number,
  tolerance = SPLIT_TOLERANCE,
) {
  const sum = roundRetailMoney(rows.reduce((s, r) => s + Number(r.amount), 0));
  const total = roundRetailMoney(billTotal);
  return Math.abs(sum - total) <= tolerance;
}

/** Nudge the last tender so split rows match the bill total (paise rounding). */
export function normalizeSplitPaymentAmounts<T extends { paymentMode: string; amount: number }>(
  rows: T[],
  billTotal: number,
): T[] {
  const total = roundRetailMoney(billTotal);
  const filtered = rows.filter((r) => Number(r.amount) > 0);
  if (!filtered.length) return filtered;

  const rounded = filtered.map((r) => ({ ...r, amount: roundRetailMoney(Number(r.amount)) }));
  const sum = roundRetailMoney(rounded.reduce((s, r) => s + r.amount, 0));
  const diff = roundRetailMoney(total - sum);
  if (Math.abs(diff) < 0.0001) return rounded;

  const out = [...rounded];
  out[out.length - 1] = {
    ...out[out.length - 1],
    amount: roundRetailMoney(out[out.length - 1].amount + diff),
  };
  return out;
}
