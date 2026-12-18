'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { formatInr } from '@/lib/utils';
import { MfgCard, MfgLoadingPanel } from '@/components/manufacturing/manufacturing-ui';

/** Plain-language month-end incentive flow + sample numbers. */
export function HrmIncentiveFlowGuide() {
  return (
    <MfgCard className="space-y-4 bg-gradient-to-br from-emerald-50/80 to-white border-emerald-100">
      <h3 className="font-semibold text-emerald-950">How outlet incentives work (simple)</h3>
      <ol className="list-decimal list-inside space-y-2 text-sm text-stone-700">
        <li>
          <strong>Add staff</strong> under HRM → Employees → link them to <strong>company + outlet</strong> (Manager or
          Sales/biller).
        </li>
        <li>
          <strong>Set rules</strong> on the outlet → Incentives page: scheme name, sales slabs (e.g. ₹1L → 2%), manager /
          biller / assistant split (must total 100%), and optional ₹ per item.
        </li>
        <li>
          In <strong>HR → Employee</strong>, turn on <strong>Eligible for branch sales incentive</strong> for each person who
          should earn (managers and billers who are off are skipped).
        </li>
        <li>
          Staff sell on mobile → bills count for that outlet for the month.
        </li>
        <li>
          Month end: <strong>Calculate</strong> → check amounts → <strong>Finalize</strong> →{' '}
          <strong>Push to payroll</strong>.
        </li>
        <li>
          Staff see total on mobile <strong>My pay</strong>; owner pays via HRM → Payroll.
        </li>
      </ol>

      <div className="rounded-xl border border-emerald-200 bg-white p-4 text-sm">
        <p className="font-semibold text-stone-900">Sample (example numbers only)</p>
        <ul className="mt-2 space-y-1 text-stone-600">
          <li>Outlet: <strong>Nandhi Hills Bee Hivey</strong></li>
          <li>Month sales (cash + UPI + card): <strong>{formatInr(100_000)}</strong></li>
          <li>Rule: <strong>2% of sales</strong> → gross incentive pool = <strong>{formatInr(2_000)}</strong></li>
          <li>Split: Manager 60% = {formatInr(1_200)} · Sales staff pool 30% = {formatInr(600)} · Assistant 10% = {formatInr(200)}</li>
          <li>
            If 2 billers in sales pool: each gets ~{formatInr(300)} (system splits by rules on the incentive page).
          </li>
          <li>
            Biller <strong>Rachana</strong> also has monthly salary {formatInr(12_000)} — net pay = salary (by attendance
            days) + her incentive share − deductions.
          </li>
        </ul>
        <p className="mt-3 text-xs text-stone-500">
          Real amounts come from your bills and the rules you save on each outlet. Change rules anytime before you
          finalize a month.
        </p>
      </div>
    </MfgCard>
  );
}

type BranchRow = { id: string; name: string; status?: string };

export function HrmIncentiveBranchList() {
  const q = useQuery({
    queryKey: ['mfg-retail-branches-active'],
    queryFn: () => manufacturingApi.retailBranches('ACTIVE'),
  });
  const branches = (q.data?.branches ?? []) as BranchRow[];

  if (q.isLoading) return <MfgLoadingPanel label="Loading outlets…" />;

  return (
    <MfgCard className="space-y-3">
      <h3 className="font-semibold">Outlet incentive setup</h3>
      <p className="text-sm text-stone-500">Open an outlet to set % / item rules, run calculation, and push to payroll.</p>
      <ul className="divide-y divide-stone-100">
        {branches.map((b) => (
          <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
            <span className="font-medium">{b.name}</span>
            <div className="flex gap-2">
              <Link
                href={`/manufacturing/branches/${b.id}/incentives`}
                className="rounded-lg bg-emerald-800 text-white text-xs font-semibold px-3 py-2 hover:bg-emerald-900"
              >
                Incentives & month-end
              </Link>
              <Link
                href={`/manufacturing/branches/${b.id}/admin`}
                className="rounded-lg border border-stone-200 text-xs font-semibold px-3 py-2 hover:bg-stone-50"
              >
                Outlet admin
              </Link>
            </div>
          </li>
        ))}
      </ul>
      {!branches.length ? (
        <p className="text-sm text-stone-500 py-4">No outlets yet. Create a branch under Trade → Branches.</p>
      ) : null}
    </MfgCard>
  );
}
