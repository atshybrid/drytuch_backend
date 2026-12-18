import { formatInr } from '../../../lib/format';

export type SplitTender = { paymentMode: 'CASH' | 'UPI' | 'BANK'; amount: number };

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

export const SPLIT_PAY_TOLERANCE = 0.05;

export function normalizeSplitPayments(rows: SplitTender[], billTotal: number): SplitTender[] {
  const total = round2(billTotal);
  const filtered = rows.filter((r) => r.amount > 0);
  if (!filtered.length) return filtered;

  const rounded = filtered.map((r) => ({ ...r, amount: round2(r.amount) }));
  const sum = round2(rounded.reduce((s, r) => s + r.amount, 0));
  const diff = round2(total - sum);
  if (Math.abs(diff) < 0.0001) return rounded;

  const out = [...rounded];
  out[out.length - 1] = {
    ...out[out.length - 1],
    amount: round2(out[out.length - 1].amount + diff),
  };
  return out;
}

export function buildSplitPaymentsFromFields(
  cash: string,
  upi: string,
  card: string,
  billTotal: number,
): SplitTender[] {
  const rows = (
    [
      { paymentMode: 'CASH' as const, amount: Number(cash || 0) },
      { paymentMode: 'UPI' as const, amount: Number(upi || 0) },
      { paymentMode: 'BANK' as const, amount: Number(card || 0) },
    ] as SplitTender[]
  ).filter((r) => r.amount > 0);

  if (rows.length < 2) return rows;
  if (!splitPaymentsMatchTotal(rows, billTotal)) return rows;
  return normalizeSplitPayments(rows, billTotal);
}

export function splitPaymentsMatchTotal(
  rows: Array<{ amount: number }>,
  billTotal: number,
  tolerance = SPLIT_PAY_TOLERANCE,
) {
  const sum = round2(rows.reduce((s, r) => s + r.amount, 0));
  const total = round2(billTotal);
  return Math.abs(sum - total) <= tolerance;
}

export function splitSumFromFields(cash: string, upi: string, card: string) {
  return round2(Number(cash || 0) + Number(upi || 0) + Number(card || 0));
}

export type SplitPayField = 'cash' | 'upi' | 'card';

function parseSplitField(s: string) {
  const t = s.trim();
  if (!t) return 0;
  const n = Number(t);
  return Number.isFinite(n) ? n : 0;
}

function formatSplitAmount(n: number) {
  const v = round2(n);
  if (v <= 0) return '';
  return String(v);
}

const SPLIT_FIELDS: SplitPayField[] = ['cash', 'upi', 'card'];

function splitFieldValues(cash: string, upi: string, card: string) {
  return { cash, upi, card };
}

function blankSplitFields(values: Record<SplitPayField, string>) {
  return SPLIT_FIELDS.filter((k) => !values[k].trim());
}

/** While typing: if only one mode is still empty, put the bill remainder there. */
export function autoFillSplitOnChange(
  billTotal: number,
  cash: string,
  upi: string,
  card: string,
  edited: SplitPayField,
  newValue: string,
): { cash: string; upi: string; card: string } {
  const next = splitFieldValues(cash, upi, card);
  next[edited] = newValue;
  const blanks = blankSplitFields(next);
  if (blanks.length !== 1) return next;

  const target = blanks[0];
  // Avoid fighting the keyboard while the third mode (card) is still empty.
  if (target === 'card') return next;
  const sumOthers = SPLIT_FIELDS.filter((k) => k !== target).reduce(
    (s, k) => s + parseSplitField(next[k]),
    0,
  );
  next[target] = formatSplitAmount(billTotal - sumOthers);
  return next;
}

/** After leaving a field: typical Cash+UPI split auto-fills the partner when two rows are still empty. */
export function autoFillSplitOnBlur(
  billTotal: number,
  cash: string,
  upi: string,
  card: string,
  edited: SplitPayField,
): { cash: string; upi: string; card: string } {
  const next = splitFieldValues(cash, upi, card);
  const blanks = blankSplitFields(next);
  if (!blanks.length) return next;

  if (blanks.length === 1) {
    const target = blanks[0];
    const sumOthers = SPLIT_FIELDS.filter((k) => k !== target).reduce(
      (s, k) => s + parseSplitField(next[k]),
      0,
    );
    next[target] = formatSplitAmount(billTotal - sumOthers);
    return next;
  }

  const partner: SplitPayField =
    edited === 'cash'
      ? blanks.includes('upi')
        ? 'upi'
        : 'card'
      : edited === 'upi'
        ? blanks.includes('cash')
          ? 'cash'
          : 'card'
        : blanks.includes('upi')
          ? 'upi'
          : 'cash';
  const sumOthers = SPLIT_FIELDS.filter((k) => k !== partner).reduce(
    (s, k) => s + parseSplitField(next[k]),
    0,
  );
  next[partner] = formatSplitAmount(billTotal - sumOthers);
  return next;
}

type TenderRow = { paymentMode?: string; amount?: number };

function tenderLabel(mode: string) {
  const m = mode.toUpperCase();
  if (m === 'UPI') return 'UPI';
  if (m === 'BANK') return 'Card';
  if (m === 'CREDIT') return 'Credit';
  if (m === 'SPLIT') return 'Split';
  return 'Cash';
}

function formatTenderWithAmount(mode: string, amount: number) {
  return `${tenderLabel(mode)} ${formatInr(amount)}`;
}

/** List + slip label — uses payment lines when API sends them (split bills). */
export function retailPaymentDisplayLabel(
  paymentMode?: string,
  payments?: TenderRow[] | null,
  paymentLabel?: string,
) {
  const payRows = (payments ?? []).filter((p) => Number(p.amount) > 0);
  if (payRows.length > 1) {
    return payRows
      .map((p) => formatTenderWithAmount(String(p.paymentMode ?? 'CASH'), Number(p.amount)))
      .join(' + ');
  }
  if (payRows.length === 1) {
    return formatTenderWithAmount(String(payRows[0].paymentMode ?? 'CASH'), Number(payRows[0].amount));
  }
  if (paymentLabel?.trim()) return paymentLabel.trim();
  return tenderLabel(paymentMode ?? 'CASH');
}

export function aggregateRetailPayments(
  bills: Array<{
    paymentMode?: string;
    grandTotal?: number;
    amountPaid?: number;
    payments?: TenderRow[] | null;
  }>,
) {
  let cash = 0;
  let upi = 0;
  let card = 0;
  let others = 0;
  for (const b of bills) {
    const payRows = (b.payments ?? []).filter((p) => Number(p.amount) > 0);
    if (payRows.length > 0) {
      for (const p of payRows) {
        const amt = Number(p.amount);
        const mode = String(p.paymentMode ?? '').toUpperCase();
        if (mode === 'CASH') cash += amt;
        else if (mode === 'UPI') upi += amt;
        else if (mode === 'BANK') card += amt;
        else others += amt;
      }
      continue;
    }
    const mode = String(b.paymentMode ?? 'CASH').toUpperCase();
    const total = Number(b.grandTotal ?? 0);
    if (mode === 'CREDIT') others += Number(b.amountPaid ?? 0);
    else if (mode === 'CASH') cash += total;
    else if (mode === 'UPI') upi += total;
    else if (mode === 'BANK') card += total;
    else others += total;
  }
  return { cash: round2(cash), upi: round2(upi), card: round2(card), others: round2(others) };
}
