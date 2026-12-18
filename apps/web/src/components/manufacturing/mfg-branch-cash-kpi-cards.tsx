'use client';

import { formatInr } from '@/lib/utils';
import { MfgCard } from '@/components/manufacturing/manufacturing-ui';
import type { BranchCashMetrics } from '@/components/manufacturing/mfg-branch-cash-metrics';
import { formatBranchCashPeriodHint } from '@/components/manufacturing/mfg-branch-cash-metrics';

type Props = {
  metrics: BranchCashMetrics;
  periodFrom?: string;
  periodTo?: string;
  /** When true, manager/biller map is shown above — hide duplicate safe/deposit cards. */
  compact?: boolean;
};

export function MfgBranchCashKpiCards({ metrics, periodFrom, periodTo, compact = false }: Props) {
  const periodHint = formatBranchCashPeriodHint(periodFrom, periodTo);

  if (compact) {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        <MfgCard padding="sm" className="bg-stone-50 border-stone-200">
          <p className="text-2xs uppercase font-semibold text-stone-600">Cash movement (selected period)</p>
          <p className="text-2xl font-bold tabular-nums text-stone-900 mt-1">{formatInr(metrics.periodNet)}</p>
          <p className="text-xs text-stone-600 mt-1">
            In {formatInr(metrics.periodIn)} · expense out {formatInr(metrics.periodOut)}
          </p>
          <p className="text-2xs text-stone-500 mt-1">{periodHint}</p>
          <p className="text-2xs text-stone-500 mt-1">
            Ledger flow for these dates — not “manager safe” and not “with billers”.
          </p>
        </MfgCard>
        <MfgCard padding="sm" className="bg-stone-50 border-stone-200">
          <p className="text-2xs uppercase text-stone-600 font-semibold">Quick guide</p>
          <ul className="text-xs text-stone-700 mt-2 leading-relaxed list-disc pl-4 space-y-1">
            <li>
              <strong>Count manager safe</strong> → “With branch manager” (green)
            </li>
            <li>
              <strong>Biller counter lo inka</strong> → “With billers” (amber) — approve handover
            </li>
            <li>
              <strong>Bank deposit slip</strong> → “Can deposit to bank (max)” (blue card)
            </li>
          </ul>
        </MfgCard>
      </div>
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <MfgCard padding="sm" className="border-emerald-800/30 bg-emerald-950 text-white sm:col-span-2 lg:col-span-1 ring-1 ring-emerald-700/40">
        <p className="text-2xs uppercase font-semibold text-emerald-100/90">Cash in safe (real)</p>
        <p className="text-3xl font-bold tabular-nums text-white mt-1">{formatInr(metrics.cashInSafe)}</p>
        <p className="text-xs text-emerald-100/80 mt-2 leading-relaxed">
          Physical cash in manager safe — not with billers.
        </p>
      </MfgCard>
      <MfgCard padding="sm" className="border-blue-200 bg-blue-50/50">
        <p className="text-2xs uppercase font-semibold text-blue-900/80">Ready to deposit to bank</p>
        <p className="text-2xl font-bold tabular-nums text-blue-950 mt-1">{formatInr(metrics.readyToDeposit)}</p>
      </MfgCard>
      <MfgCard padding="sm" className="bg-stone-50 border-stone-200">
        <p className="text-2xs uppercase font-semibold text-stone-600">Cash movement (selected period)</p>
        <p className="text-2xl font-bold tabular-nums text-stone-900 mt-1">{formatInr(metrics.periodNet)}</p>
        <p className="text-2xs text-stone-500 mt-1">{periodHint}</p>
      </MfgCard>
      <MfgCard padding="sm" className="bg-stone-50 border-stone-200">
        <p className="text-2xs uppercase text-stone-600 font-semibold">Which number to use?</p>
        <ul className="text-xs text-stone-700 mt-2 leading-relaxed list-disc pl-4 space-y-1">
          <li>
            <strong>Handover / safe count</strong> → manager card above
          </li>
          <li>
            <strong>Still at billers</strong> → amber card above
          </li>
        </ul>
      </MfgCard>
    </div>
  );
}
