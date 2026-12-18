/** Shared manufacturing treasury (cash book) helpers — web + mobile. */

export type MfgTreasuryAccount = 'CASH' | 'BANK' | 'UPI' | 'ALL';

/** API `retailBranchId` query: `hq` | `all` | retail branch UUID */
export type MfgRetailBranchScope = 'hq' | 'all' | (string & {});

export type MfgTreasuryLedgerQuery = {
  from?: string;
  to?: string;
  retailBranchScope?: MfgRetailBranchScope;
  /** When scope is a branch UUID, pass it here (alias of retailBranchScope for branch desk). */
  retailBranchId?: string;
  legalEntityId?: string;
  bankAccountId?: string;
  account?: MfgTreasuryAccount;
};

export const MFG_TREASURY_RECEIPT_SOURCES = new Set([
  'SALE_RECEIPT',
  'INCOME',
  'OPENING_BALANCE',
  'ADJUSTMENT',
]);

export const MFG_TREASURY_PAYMENT_SOURCES = new Set([
  'EXPENSE',
  'PURCHASE_PAYMENT',
  'TRANSFER',
]);

export type MfgTreasuryMovementRow = {
  id: string;
  entryDate: string;
  createdAt?: string;
  account: string;
  accountLabel?: string;
  direction: string;
  amount: number;
  sourceType: string;
  ledgerTag?: string;
  ledgerTagLabel?: string;
  refNo?: string;
  narration?: string;
  bankLabel?: string | null;
  retailBranchName?: string | null;
};

export function resolveRetailBranchScopeParam(q: MfgTreasuryLedgerQuery): string | undefined {
  if (q.retailBranchId) return q.retailBranchId;
  const scope = q.retailBranchScope ?? 'hq';
  return scope;
}

export function buildTreasuryQueryString(
  base: Record<string, string>,
  q: MfgTreasuryLedgerQuery,
): URLSearchParams {
  const params = new URLSearchParams(base);
  if (q.from) params.set('from', q.from);
  if (q.to) params.set('to', q.to);
  const branch = resolveRetailBranchScopeParam(q);
  if (branch) params.set('retailBranchId', branch);
  if (q.legalEntityId) params.set('legalEntityId', q.legalEntityId);
  if (q.bankAccountId) params.set('bankAccountId', q.bankAccountId);
  return params;
}

export function isTreasuryReceipt(row: Pick<MfgTreasuryMovementRow, 'direction' | 'sourceType'>): boolean {
  if (row.direction !== 'IN') return false;
  return MFG_TREASURY_RECEIPT_SOURCES.has(row.sourceType);
}

export function isTreasuryPayment(row: Pick<MfgTreasuryMovementRow, 'direction' | 'sourceType'>): boolean {
  if (row.direction !== 'OUT') return false;
  if (row.sourceType === 'ADJUSTMENT') return false;
  return MFG_TREASURY_PAYMENT_SOURCES.has(row.sourceType);
}

export function filterTreasuryMovements(
  entries: MfgTreasuryMovementRow[],
  mode: 'receipts' | 'payments',
): MfgTreasuryMovementRow[] {
  return entries.filter((e) => (mode === 'receipts' ? isTreasuryReceipt(e) : isTreasuryPayment(e)));
}

export function sumTreasuryAmount(rows: MfgTreasuryMovementRow[]): number {
  return Math.round(rows.reduce((s, e) => s + e.amount, 0) * 100) / 100;
}
