'use client';

import { MfgCard } from '@/components/manufacturing/manufacturing-ui';
import { BRANCH_CASH_COPY } from '@/components/manufacturing/mfg-branch-cash-snapshot';

/** Shared explainer — expenses, bank transfer, biller vs manager ledger. */
export function MfgBranchCashFlowNote({ className }: { className?: string }) {
  return (
    <MfgCard padding="sm" className={className ?? 'bg-stone-50 border-stone-200'}>
      <p className="text-2xs uppercase font-bold text-stone-700">How transactions hit the ledger</p>
      <p className="text-xs text-stone-700 mt-2 leading-relaxed">{BRANCH_CASH_COPY.flowSummary}</p>
      <p className="text-2xs text-stone-500 mt-2">{BRANCH_CASH_COPY.ledgerBalanceHint}</p>
    </MfgCard>
  );
}
