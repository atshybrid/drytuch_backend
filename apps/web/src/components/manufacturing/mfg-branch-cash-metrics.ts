/** Aligns web + mobile branch finance: ledger balance vs period cash flow. */

export type BranchCashLedgerSlice = {
  periodIn?: number;
  periodOut?: number;
  periodHandoverAdjustOut?: number;
  periodHandoverAdjustIn?: number;
  balance?: number;
};

export type BranchCashMetrics = {
  cashInSafe: number;
  readyToDeposit: number;
  periodIn: number;
  periodOut: number;
  periodHandoverAdjustOut: number;
  periodNet: number;
  /** periodIn − periodOut − handover adjust (matches manager safe change in period, not safe total). */
  periodLedgerNet: number;
};

export function resolveBranchCashMetrics(
  pos: Record<string, unknown> | null | undefined,
  ledger?: BranchCashLedgerSlice | null,
): BranchCashMetrics {
  const cashSummary = pos?.cashSummary as Record<string, unknown> | undefined;
  const monthFlow = (pos?.monthCashFlow ?? cashSummary?.monthCashFlow) as
    | { periodIn?: number; periodOut?: number; net?: number }
    | undefined;

  const periodIn = Number(ledger?.periodIn ?? monthFlow?.periodIn ?? 0);
  const periodOut = Number(ledger?.periodOut ?? monthFlow?.periodOut ?? 0);
  const handoverOut = Number(ledger?.periodHandoverAdjustOut ?? 0);
  const handoverIn = Number(ledger?.periodHandoverAdjustIn ?? 0);
  const periodLedgerNet = round2(periodIn - periodOut - handoverOut + handoverIn);
  const periodNet = round2(
    ledger?.periodIn != null || ledger?.periodOut != null
      ? periodLedgerNet
      : Number(monthFlow?.net ?? periodLedgerNet),
  );

  return {
    cashInSafe: Number(pos?.ledgerCashBalance ?? ledger?.balance ?? 0),
    readyToDeposit: Number(pos?.availableCashForDeposit ?? 0),
    periodIn: round2(periodIn),
    periodOut: round2(periodOut),
    periodHandoverAdjustOut: round2(handoverOut),
    periodNet,
    periodLedgerNet,
  };
}

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

export function formatBranchCashPeriodHint(from?: string, to?: string) {
  if (!from && !to) return 'Selected date range';
  if (from && to && from === to) return `On ${formatInDate(from)}`;
  if (from && to) return `${formatInDate(from)} – ${formatInDate(to)}`;
  return from ? `From ${formatInDate(from)}` : `To ${formatInDate(to!)}`;
}

function formatInDate(iso: string) {
  const d = new Date(iso.slice(0, 10));
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}
