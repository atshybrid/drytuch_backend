import type { Account, DayBookEntry, EntryKind } from './types';

export type ApiDayBookEntry = {
  id: string;
  entryDate?: string;
  createdAt?: string;
  direction?: string;
  amount?: number;
  account?: string;
  sourceType?: string;
  sourceId?: string | null;
  refNo?: string | null;
  narration?: string | null;
  ledgerTagLabel?: string;
  receiptKindLabel?: string;
  customerName?: string | null;
  billNo?: string | null;
  collectedByName?: string | null;
  managerPostedByName?: string | null;
};

function toAccount(raw: string | undefined): Account {
  const u = String(raw ?? 'CASH').toUpperCase();
  if (u === 'BANK') return 'bank';
  if (u === 'UPI') return 'upi';
  return 'cash';
}

function timeIst(iso?: string): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Kolkata',
    });
  } catch {
    return '';
  }
}

function classifyKind(e: ApiDayBookEntry): EntryKind {
  const st = String(e.sourceType ?? '');
  if (st === 'EXPENSE' || st === 'PURCHASE_PAYMENT') return 'expense';
  if (st === 'SALE_RECEIPT' || st === 'INCOME') return 'sale';
  if (String(e.direction) === 'IN') return 'sale';
  return 'expense';
}

function saleTitle(e: ApiDayBookEntry): string {
  const customer = e.customerName?.trim();
  if (customer) return customer;
  if (e.billNo) return `Bill ${e.billNo}`;
  return e.receiptKindLabel ?? e.ledgerTagLabel ?? 'Sale';
}

function expenseTitle(e: ApiDayBookEntry): string {
  const narr = e.narration?.trim();
  if (narr) return narr;
  return e.ledgerTagLabel ?? e.receiptKindLabel ?? 'Expense';
}

function transferTitle(e: ApiDayBookEntry): string {
  const narr = e.narration?.trim();
  if (narr) {
    return narr.replace(/^Cash deposit\s*/i, '').trim() || 'Cash deposit';
  }
  return e.receiptKindLabel ?? 'Cash deposit';
}

function byName(e: ApiDayBookEntry): string {
  return (
    e.managerPostedByName?.trim() ||
    e.collectedByName?.trim() ||
    '—'
  );
}

/**
 * Merge TRANSFER legs that share refNo into one brown transfer row (cash→bank etc.).
 */
export function mapApiEntriesToDayBook(entries: ApiDayBookEntry[]): DayBookEntry[] {
  const transferBuckets = new Map<string, ApiDayBookEntry[]>();
  const rest: ApiDayBookEntry[] = [];

  for (const e of entries) {
    const ref = e.refNo?.trim();
    if (String(e.sourceType) === 'TRANSFER' && ref) {
      const list = transferBuckets.get(ref) ?? [];
      list.push(e);
      transferBuckets.set(ref, list);
    } else {
      rest.push(e);
    }
  }

  const out: DayBookEntry[] = [];

  for (const [ref, legs] of transferBuckets) {
    const outLeg = legs.find((l) => String(l.direction) === 'OUT');
    const inLeg = legs.find((l) => String(l.direction) === 'IN');
    if (outLeg && inLeg) {
      const anchor = outLeg;
      const amount = Math.abs(Number(outLeg.amount ?? inLeg.amount ?? 0));
      out.push({
        id: `transfer-${ref}`,
        date: String(anchor.entryDate ?? '').slice(0, 10),
        time: timeIst(anchor.createdAt),
        kind: 'transfer',
        title: transferTitle(anchor),
        ref,
        by: byName(anchor),
        from: toAccount(outLeg.account),
        to: toAccount(inLeg.account),
        amount,
        note: anchor.narration?.trim() || undefined,
      });
    } else {
      rest.push(...legs);
    }
  }

  for (const e of rest) {
    const kind = classifyKind(e);
    const amt = Math.abs(Number(e.amount ?? 0));
    const signed = kind === 'expense' ? -amt : amt;
    const date = String(e.entryDate ?? '').slice(0, 10);
    out.push({
      id: String(e.id),
      date,
      time: timeIst(e.createdAt),
      kind,
      title: kind === 'sale' ? saleTitle(e) : expenseTitle(e),
      ref: e.refNo?.trim() || e.billNo?.trim() || String(e.id).slice(0, 8),
      by: byName(e),
      account: toAccount(e.account),
      amount: signed,
      note: e.narration?.trim() || undefined,
      billId: kind === 'sale' && e.sourceId ? e.sourceId : null,
      expenseSourceId: kind === 'expense' && e.sourceId ? e.sourceId : null,
    });
  }

  out.sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
  return out;
}

export function mapApiBalances(
  rows: Array<{ account: string; balance: number }>,
): Record<Account, number> {
  const balances: Record<Account, number> = { cash: 0, bank: 0, upi: 0 };
  for (const r of rows) {
    const k = String(r.account).toUpperCase();
    if (k === 'CASH') balances.cash += Number(r.balance ?? 0);
    else if (k === 'BANK') balances.bank += Number(r.balance ?? 0);
    else if (k === 'UPI') balances.upi += Number(r.balance ?? 0);
  }
  return balances;
}
