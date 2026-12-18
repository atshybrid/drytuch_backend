/**
 * Branch physical cash — one story for web + mobile copy.
 * Not week/month sales; only: manager safe, billers, total, bank deposit cap.
 */

export const BRANCH_CASH_COPY = {
  totalTitle: 'Total physical cash at branch',
  totalHint: 'Manager safe + biller counters. Bank & UPI balances are separate.',
  managerTitle: 'With branch manager',
  managerHint: 'Count this in your safe · already in cash ledger',
  billersTitle: 'With billers',
  billersHint: 'Still at counter — not in manager safe until handover approved',
  depositTitle: 'Can deposit to bank (max)',
  depositHint: 'From manager safe · pending approvals reduce this',
  pendingTransferNote: (amount: string) =>
    `${amount} held for pending deposit approval — not counted in deposit max`,
  billerNotSpendable:
    'Cash still at biller counters — approve handover before bank deposit from manager safe.',
  flowSummary:
    '1) Cash bill approved → one ledger receipt (IN), same as the sale. 2) Manager approves handover → shift closed (drawer count recorded; not a second transaction). 3) Expense approved → cash OUT. Bank deposit uses manager safe only.',
  ledgerBalanceHint:
    'Manager safe = balance on this page. Use “Can deposit to bank” for transfers — not month in minus out alone.',
} as const;

export type BranchCashSnapshot = {
  /** Manager safe — physical cash in ledger (count this). */
  managerSafe: number;
  /** Cash still with billers (drawers / pending handover). */
  withBillers: number;
  /** managerSafe + withBillers */
  totalPhysical: number;
  /** Max cash manager can submit as bank deposit now. */
  depositable: number;
  /** Pending CT approvals (optional UI). */
  pendingDepositHold?: number;
  notInLedgerYet?: number;
  todayCashSales?: number;
};

export function buildBranchCashSnapshot(
  pos: Record<string, unknown> | null | undefined,
): BranchCashSnapshot {
  const cashSummary = (pos?.cashSummary ?? {}) as Record<string, unknown>;
  const managerSafe = Number(pos?.ledgerCashBalance ?? cashSummary.releasedInLedger ?? 0);
  const withBillers = Number(cashSummary.withBillers ?? 0);
  const depositable = Number(pos?.availableCashForDeposit ?? cashSummary.readyToDeposit ?? 0);
  const pendingHold = Number(pos?.pendingTransferAmount ?? 0);
  const totalPhysical = Number(
    pos?.physicalCashTotal ?? cashSummary.physicalCashTotal ?? managerSafe + withBillers,
  );
  return {
    managerSafe: round2(managerSafe),
    withBillers: round2(withBillers),
    totalPhysical: round2(totalPhysical),
    depositable: round2(depositable),
    pendingDepositHold: pendingHold > 0 ? round2(pendingHold) : undefined,
    notInLedgerYet: Number(cashSummary.notInLedgerYet ?? pos?.unpostedCashSales ?? 0) || undefined,
    todayCashSales: Number(cashSummary.todayCashSales ?? pos?.todayCashSales ?? 0) || undefined,
  };
}

function round2(n: number) {
  return Math.round(n * 100) / 100;
}
