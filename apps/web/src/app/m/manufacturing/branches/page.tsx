'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Store } from 'lucide-react';
import { MobileShell } from '@/components/mobile/MobileShell';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { formatInr } from '@/lib/utils';
import { MfgPageLoader } from '@/components/manufacturing/manufacturing-ui';

const TYPE_LABEL: Record<string, string> = {
  DIRECT: 'Direct',
  CHANNEL_PARTNER: 'Partner',
  MOVING: 'Stall',
};

export default function MobileBranchesPage() {
  const configQ = useQuery({
    queryKey: ['mfg-branch-config'],
    queryFn: () => manufacturingApi.branchConfig(),
  });

  const branchesQ = useQuery({
    queryKey: ['mfg-retail-branches'],
    queryFn: () => manufacturingApi.retailBranches('ACTIVE'),
    enabled: configQ.data?.branchConfig?.enabled === true,
  });

  const branches = (branchesQ.data?.branches ?? []) as Array<{
    id: string;
    code: string;
    name: string;
    branchType: string;
    monthSales: number;
    stockSummary?: { totalQty: number };
  }>;

  if (configQ.isLoading) {
    return (
      <MobileShell title="Branches" subtitle="Retail outlets">
        <MfgPageLoader label="Loading…" />
      </MobileShell>
    );
  }

  if (!configQ.data?.branchConfig?.enabled) {
    return (
      <MobileShell title="Branches" subtitle="Not enabled" backHref="/m/manufacturing">
        <p className="text-sm text-stone-600 p-4">
          Retail branches module is not enabled. Ask admin to enable from desktop ERP.
        </p>
      </MobileShell>
    );
  }

  return (
    <MobileShell title="Branches" subtitle="Counter sales" backHref="/m/manufacturing/more">
      <div className="px-4 pt-4">
        <Link
          href="/m/manufacturing/branches/alerts"
          className="block rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-900 mb-2"
        >
          Health alerts →
        </Link>
        <p className="text-2xs text-stone-500 px-1 mb-2">
          Branch staff: assign on desktop → Branches → open branch → Branch team
        </p>
        <Link
          href="/m/manufacturing/branches/filing"
          className="block rounded-xl border border-stone-200 bg-stone-50 px-4 py-3 text-sm font-medium text-stone-800"
        >
          GST filing summary →
        </Link>
      </div>
      <div className="space-y-2 p-4">
        {branchesQ.isLoading ? (
          <MfgPageLoader label="Loading branches…" />
        ) : !branches.length ? (
          <p className="text-sm text-stone-500">No active branches.</p>
        ) : (
          branches.map((b) => (
            <div key={b.id} className="rounded-xl border border-stone-200 bg-white px-4 py-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-800">
                  <Store size={18} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-stone-900">{b.name}</p>
                  <p className="text-xs text-stone-500">
                    {TYPE_LABEL[b.branchType] ?? b.branchType} · {b.code} · {b.stockSummary?.totalQty ?? 0} units
                  </p>
                  <p className="text-sm font-medium tabular-nums mt-0.5">{formatInr(b.monthSales)} MTD</p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link
                  href={`/m/manufacturing/branches/${b.id}`}
                  className="flex-1 min-w-[120px] rounded-lg bg-emerald-700 py-2 text-center text-sm font-medium text-white"
                >
                  Open branch
                </Link>
                <Link
                  href={`/m/manufacturing/branches/${b.id}/audits`}
                  className="flex-1 min-w-[120px] rounded-lg border border-stone-300 py-2 text-center text-sm font-medium text-stone-800"
                >
                  Stock audit
                </Link>
                {b.branchType === 'MOVING' ? (
                  <Link
                    href={`/m/manufacturing/branches/${b.id}/day-close`}
                    className="flex-1 min-w-[120px] rounded-lg border border-amber-300 bg-amber-50 py-2 text-center text-sm font-medium text-amber-900"
                  >
                    Day close
                  </Link>
                ) : null}
              </div>
            </div>
          ))
        )}
      </div>
    </MobileShell>
  );
}
