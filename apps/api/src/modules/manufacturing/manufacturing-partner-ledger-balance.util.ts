import { ManufactureLedgerEntryType } from '@prisma/client';

/** Earned commercial credits — visible in statement; book balance changes on apply. */
const MEMO_EARN_ENTRY_TYPES = new Set<string>([
  ManufactureLedgerEntryType.SCHEME_REWARD_EARNED,
]);

export type PartnerLedgerBalanceRow = {
  id: string;
  entryType: string;
  debit: number;
  credit: number;
  balanceAfter: number;
  entryDate: Date | string;
  createdAt?: Date | string;
};

export function partnerLedgerEntryAffectsBookBalance(entryType: string): boolean {
  return !MEMO_EARN_ENTRY_TYPES.has(entryType);
}

export function computePartnerLedgerDisplayBalances(
  entries: PartnerLedgerBalanceRow[],
  openingBalance = 0,
): Map<string, number> {
  const sorted = [...entries].sort((a, b) => {
    const da = new Date(a.entryDate).getTime();
    const db = new Date(b.entryDate).getTime();
    if (da !== db) return da - db;
    const ca = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const cb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return ca - cb;
  });

  let run = openingBalance;
  const map = new Map<string, number>();
  for (const e of sorted) {
    if (partnerLedgerEntryAffectsBookBalance(e.entryType)) {
      run = Math.round((run + e.debit - e.credit) * 100) / 100;
    }
    map.set(e.id, run);
  }
  return map;
}
