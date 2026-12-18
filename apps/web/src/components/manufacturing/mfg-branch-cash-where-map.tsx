'use client';

import Link from 'next/link';
import { formatInr } from '@/lib/utils';
import { MfgCard } from '@/components/manufacturing/manufacturing-ui';
import { BRANCH_CASH_COPY, type BranchCashSnapshot } from '@/components/manufacturing/mfg-branch-cash-snapshot';

export type MfgBranchCashWhereMapProps = {
  snapshot: BranchCashSnapshot;
  billers?: Array<{
    operatorName: string;
    businessDate: string;
    cashInDrawer: number;
    needsManagerApproval?: boolean;
    status?: string;
  }>;
  /** Link to full ledger (optional). */
  ledgerHref?: string;
};

/** Primary cash UI — manager / billers / total / deposit max (no week-month on this block). */
export function MfgBranchCashWhereMap({ snapshot, billers = [], ledgerHref }: MfgBranchCashWhereMapProps) {
  const { managerSafe, withBillers, totalPhysical, depositable, pendingDepositHold, notInLedgerYet } =
    snapshot;
  const activeBillers = billers.filter((b) => b.cashInDrawer > 0);
  const pendingApproval = billers
    .filter((b) => b.needsManagerApproval)
    .reduce((s, b) => s + b.cashInDrawer, 0);

  return (
    <div className="space-y-3" data-mfg-cash-snapshot>
      <MfgCard padding="sm" className="border-emerald-300 bg-gradient-to-br from-emerald-50 to-white">
        <p className="text-2xs uppercase font-bold tracking-wide text-emerald-900/80">
          {BRANCH_CASH_COPY.totalTitle}
        </p>
        <p className="text-4xl font-bold tabular-nums text-emerald-950 mt-1">{formatInr(totalPhysical)}</p>
        <p className="text-sm text-stone-600 mt-2">{BRANCH_CASH_COPY.totalHint}</p>
        <p className="text-sm text-stone-800 mt-2 tabular-nums">
          {formatInr(managerSafe)} <span className="text-stone-500">manager</span>
          {' + '}
          {formatInr(withBillers)} <span className="text-stone-500">billers</span>
        </p>
      </MfgCard>

      <div className="grid gap-3 sm:grid-cols-2">
        <MfgCard padding="sm" className="border-emerald-400/60 bg-emerald-50/40 ring-1 ring-emerald-200/80">
          <p className="text-2xs uppercase font-bold text-emerald-950">{BRANCH_CASH_COPY.managerTitle}</p>
          <p className="text-xs text-stone-600 mt-0.5">{BRANCH_CASH_COPY.managerHint}</p>
          <p className="text-3xl font-bold tabular-nums text-emerald-900 mt-2">{formatInr(managerSafe)}</p>
        </MfgCard>

        <MfgCard padding="sm" className="border-amber-300/80 bg-amber-50/50">
          <p className="text-2xs uppercase font-bold text-amber-950">{BRANCH_CASH_COPY.billersTitle}</p>
          <p className="text-xs text-stone-600 mt-0.5">{BRANCH_CASH_COPY.billersHint}</p>
          <p className="text-2xs text-amber-950/90 mt-1">{BRANCH_CASH_COPY.billerNotSpendable}</p>
          <p className="text-3xl font-bold tabular-nums text-amber-900 mt-2">{formatInr(withBillers)}</p>
          {pendingApproval > 0 ? (
            <p className="text-xs text-amber-900 mt-2 font-medium">
              Approve handover: {formatInr(pendingApproval)}
            </p>
          ) : null}
        </MfgCard>
      </div>

      <MfgCard padding="sm" className="border-blue-300 bg-blue-50/60">
        <p className="text-2xs uppercase font-bold text-blue-950">{BRANCH_CASH_COPY.depositTitle}</p>
        <p className="text-xs text-stone-600 mt-0.5">{BRANCH_CASH_COPY.depositHint}</p>
        <p className="text-3xl font-bold tabular-nums text-blue-950 mt-2">{formatInr(depositable)}</p>
        {pendingDepositHold != null && pendingDepositHold > 0 ? (
          <p className="text-xs text-blue-900 mt-2">{BRANCH_CASH_COPY.pendingTransferNote(formatInr(pendingDepositHold))}</p>
        ) : null}
        {depositable < managerSafe - 0.01 && !pendingDepositHold ? (
          <p className="text-2xs text-stone-600 mt-2">
            Less than manager safe — check pending deposit requests in Cash deposits.
          </p>
        ) : null}
      </MfgCard>

      {activeBillers.length > 0 ? (
        <MfgCard padding="sm" className="bg-stone-50">
          <p className="text-xs font-semibold text-stone-800 mb-2">Biller breakdown</p>
          <ul className="space-y-2">
            {activeBillers.map((b, i) => (
              <li
                key={`${b.operatorName}-${b.businessDate}-${i}`}
                className="flex justify-between gap-2 text-sm border-b border-stone-100 pb-2 last:border-0"
              >
                <span>
                  <span className="font-medium text-stone-900">{b.operatorName}</span>
                  <span className="block text-2xs text-stone-500">
                    {b.businessDate}
                    {b.needsManagerApproval ? ' · Needs approval' : b.status === 'OPEN' ? ' · Counter open' : ''}
                  </span>
                </span>
                <span className="font-semibold tabular-nums text-amber-900">{formatInr(b.cashInDrawer)}</span>
              </li>
            ))}
          </ul>
        </MfgCard>
      ) : null}

      {notInLedgerYet != null && notInLedgerYet > 0 ? (
        <MfgCard padding="sm" className="border-amber-300 bg-amber-50/60">
          <p className="text-sm font-medium text-amber-950">
            {formatInr(notInLedgerYet)} collected but not in manager ledger yet
          </p>
          <p className="text-xs text-stone-700 mt-1">Close biller counter → you approve handover → moves to manager safe.</p>
        </MfgCard>
      ) : null}

      <MfgCard padding="sm" className="bg-stone-50 border-stone-200">
        <p className="text-2xs uppercase font-bold text-stone-700">How transactions hit the ledger</p>
        <p className="text-xs text-stone-700 mt-2 leading-relaxed">{BRANCH_CASH_COPY.flowSummary}</p>
        <p className="text-2xs text-stone-500 mt-2">{BRANCH_CASH_COPY.ledgerBalanceHint}</p>
      </MfgCard>

      {ledgerHref ? (
        <p className="text-xs text-stone-600 px-1">
          Each IN/OUT line on{' '}
          <Link href={ledgerHref} className="text-emerald-800 font-semibold underline">
            Branch cash ledger
          </Link>
          .
        </p>
      ) : null}
    </div>
  );
}
