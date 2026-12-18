// DATA CONTRACT for Day Book. UI only. Totals can be computed here or passed from the backend (see computeTotals).
export type Account = 'cash' | 'bank' | 'upi';
export type EntryKind = 'sale' | 'expense' | 'transfer';
export interface DayBookEntry {
  id: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  kind: EntryKind;
  title: string;
  ref: string;
  by: string;
  account?: Account;
  amount: number; // sale > 0, expense < 0, transfer: positive amount moved
  from?: Account;
  to?: Account;
  note?: string;
  /** For navigation to bill / expense detail */
  billId?: string | null;
  expenseSourceId?: string | null;
}
export type Period = 'today' | '7d' | 'month';
export interface DayBookProps {
  entries: DayBookEntry[];
  balances: Record<Account, number>;
  todayISO: string;
  onPeriodChange?: (p: Period) => void;
  onOpenEntry: (e: DayBookEntry) => void;
  onExport: () => void;
  onBack: () => void;
}
export const ACCOUNT_LABEL: Record<Account, string> = { cash: 'Cash', bank: 'Bank', upi: 'UPI' };

/** Money in/out. Internal transfers are optionally counted on both sides; net is the same either way. */
export function computeTotals(entries: DayBookEntry[], includeTransfers: boolean) {
  let inn = 0,
    out = 0,
    nIn = 0,
    nOut = 0,
    tf = 0;
  for (const e of entries) {
    if (e.kind === 'transfer') {
      tf += e.amount;
      if (includeTransfers) {
        inn += e.amount;
        out += e.amount;
        nIn++;
        nOut++;
      }
    } else if (e.amount > 0) {
      inn += e.amount;
      nIn++;
    } else {
      out += -e.amount;
      nOut++;
    }
  }
  return { inn, out, nIn, nOut, tf, net: inn - out };
}
