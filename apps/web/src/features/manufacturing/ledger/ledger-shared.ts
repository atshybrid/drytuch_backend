export type LedgerClearSource = {
  title: string;
  detail?: string;
  billId?: string;
  billNo?: string;
  creditNoteId?: string;
  creditNoteNo?: string;
  receiptNo?: string;
  schemeName?: string;
};

export type LedgerEntry = {
  id: string;
  entryType: string;
  refNo: string | null;
  debit: number;
  credit: number;
  balanceAfter: number;
  /** Running receivable balance (scheme rewards earned do not change this until applied). */
  displayBalanceAfter?: number;
  /** Commercial credit earned — wallet line, not book balance. */
  memoEntry?: boolean;
  notes: string | null;
  entryDate: string;
  clearSource?: LedgerClearSource;
};

export type LedgerPagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

export const ENTRY_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'SALE_RECEIVABLE', label: 'Sales' },
  { id: 'GRN_PAYABLE', label: 'Purchases' },
  { id: 'SCHEME_REWARD_EARNED', label: 'Scheme rewards' },
  { id: 'SCHEME_REWARD_USED', label: 'Reward used' },
  { id: 'CASH_DISCOUNT', label: 'Cash discount' },
  { id: 'RECEIPT', label: 'Receipts' },
  { id: 'PAYMENT', label: 'Payments' },
] as const;

export const ENTRY_TYPE_LABELS: Record<string, string> = {
  SALE_RECEIVABLE: 'Sales Invoice',
  RECEIPT: 'Receipt',
  PAYMENT: 'Payment',
  ADJUSTMENT: 'Adjustment',
  INTEREST_CHARGE: 'Interest charge',
  INTEREST_RECEIPT: 'Interest collected',
  INTEREST_GST: 'GST on interest',
  INTEREST_WAIVED: 'Interest waived',
  CREDIT_NOTE_ISSUED: 'Credit note',
  CREDIT_NOTE_APPLIED: 'Credit applied',
  SCHEME_REWARD: 'Scheme reward',
  SCHEME_REWARD_EARNED: 'Scheme Reward',
  SCHEME_REWARD_USED: 'Reward Used',
  SCHEME_REWARD_EXPIRED: 'Reward Expired',
  SCHEME_REWARD_CANCELLED: 'Reward Cancelled',
  CASH_DISCOUNT: 'Cash discount',
  PO_PAYABLE: 'PO estimate (legacy)',
  GRN_PAYABLE: 'Purchase (GRN QC)',
  ADVANCE_PAID: 'Advance paid',
};

export function formatLedgerDate(d?: string) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function entryTypeLabel(t: string) {
  return ENTRY_TYPE_LABELS[t] ?? t.replace(/_/g, ' ');
}

export function ledgerSourceText(e: LedgerEntry) {
  if (e.clearSource?.title) {
    return e.clearSource.detail
      ? `${e.clearSource.title} — ${e.clearSource.detail}`
      : e.clearSource.title;
  }
  return [e.refNo, e.notes].filter(Boolean).join(' · ') || '—';
}

export function entryTypeBadgeClass(entryType: string) {
  if (entryType.includes('RECEIPT') || entryType.includes('PAYMENT')) {
    return 'bg-emerald-100 text-emerald-800';
  }
  if (entryType === 'CASH_DISCOUNT') return 'bg-amber-50 text-amber-900';
  if (entryType === 'PO_PAYABLE') return 'bg-sky-100 text-sky-900';
  if (entryType === 'GRN_PAYABLE') return 'bg-violet-100 text-violet-900';
  if (entryType.includes('SALE')) return 'bg-amber-100 text-amber-900';
  if (entryType.includes('SCHEME_REWARD')) return 'bg-purple-100 text-purple-900';
  return 'bg-stone-100 text-stone-700';
}
