/** Same story as web `mfg-branch-cash-snapshot.ts` — manager / billers / total / deposit. */
export const BRANCH_CASH_COPY = {
  totalTitle: 'Total physical cash at branch',
  managerTitle: 'With branch manager',
  billersTitle: 'With billers',
  depositTitle: 'Can deposit to bank (max)',
  billerNotSpendable:
    'Cash still at the biller counter — approve handover before treating it as manager safe for deposit.',
  flowSummary:
    '1) Cash bill approved → one ledger line per sale (transaction receipt). 2) Handover approve → counter shift closed only (count vs bills on Biller counters — no extra ledger OUT). 3) Expense → cash OUT. Bank deposit from manager safe.',
  ledgerBalanceHint:
    'Manager safe = running balance on this ledger. Handover does not create separate “adjust” lines.',
} as const;
