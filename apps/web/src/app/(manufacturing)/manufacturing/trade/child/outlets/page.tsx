'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Store, Users } from 'lucide-react';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { useTradeDepotDesk } from '@/features/manufacturing/trade-depot/use-trade-depot-desk';
import { MfgCard, MfgLoadingPanel, MfgPageHeader } from '@/components/manufacturing/manufacturing-ui';
import { MfgDeskKpiRow } from '@/components/manufacturing/mfg-desk-ui';
export default function ChildOutletsStockPage() {
  const { desk, loading: deskLoading } = useTradeDepotDesk();

  const overviewQ = useQuery({
    queryKey: ['mfg-child-branch-stock-overview'],
    queryFn: () => manufacturingApi.tradeDepotDeskBranchStockOverview(),
    enabled: Boolean(desk),
  });

  if (deskLoading && !desk) return <MfgLoadingPanel label="Loading…" />;

  const depot = overviewQ.data?.depot;
  const branches = overviewQ.data?.branches ?? [];
  const totals = overviewQ.data?.totals;

  return (
    <div className="space-y-6 pb-8">
      <MfgPageHeader
        title="Depot & outlet stock"
        subtitle="Child company godown + every retail outlet under this GST unit"
      />

      <MfgDeskKpiRow
        items={[
          {
            label: 'Depot SKUs',
            value: depot?.skuCount ?? '—',
            hint: depot?.code ?? desk?.warehouse.code,
          },
          {
            label: 'Depot units',
            value: depot?.totalQty != null ? Math.round(depot.totalQty) : '—',
          },
          {
            label: 'Outlets',
            value: totals?.outlets ?? branches.length,
          },
          {
            label: 'Outlets with stock',
            value: totals?.outletsWithStock ?? branches.filter((b) => b.totalQty > 0).length,
          },
        ]}
      />

      <MfgCard className="p-4">
        <h2 className="text-sm font-bold text-stone-900 mb-2 flex items-center gap-2">
          <Store size={16} /> Company depot
        </h2>
        <p className="text-sm text-stone-700">
          {depot?.name ?? desk?.warehouse.name}{' '}
          <span className="font-mono text-xs text-stone-500">({depot?.code ?? desk?.warehouse.code})</span>
        </p>
        <p className="text-xs text-stone-600 mt-1 tabular-nums">
          {depot?.skuCount ?? 0} SKUs · {Math.round(depot?.totalQty ?? 0)} units on hand
        </p>
        <Link
          href="/manufacturing/trade/child/stock"
          className="inline-block mt-3 text-sm font-semibold text-emerald-800 underline"
        >
          Open depot stock ledger
        </Link>
      </MfgCard>

      <MfgCard className="overflow-hidden p-0">
        <div className="border-b border-stone-100 px-4 py-3 text-sm font-semibold text-stone-900">
          Retail outlets
        </div>
        {overviewQ.isLoading ? (
          <p className="p-4 text-sm text-stone-600">Loading outlets…</p>
        ) : branches.length === 0 ? (
          <p className="p-6 text-sm text-stone-600">No outlets linked to this child company.</p>
        ) : (
          <ul className="divide-y divide-stone-100">
            {branches.map((b) => (
              <li key={b.branchId} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-stone-900">{b.name}</p>
                  <p className="text-xs text-stone-500 font-mono">{b.code}</p>
                  {!b.hasGodown ? (
                    <p className="text-xs text-amber-800 mt-1">No warehouse mapped — fix in branch setup</p>
                  ) : null}
                </div>
                <div className="text-right text-sm tabular-nums">
                  <p className="font-semibold text-stone-900">{Math.round(b.totalQty)} units</p>
                  <p className="text-xs text-stone-500">{b.skuCount} SKUs</p>
                </div>
                <div className="flex gap-2 w-full sm:w-auto">
                  <Link
                    href={`/manufacturing/branches/${b.branchId}/stock`}
                    className="text-xs font-semibold text-emerald-800 underline"
                  >
                    Stock detail
                  </Link>
                  <Link
                    href={`/manufacturing/branches/${b.branchId}/team`}
                    className="text-xs font-semibold text-stone-600 underline flex items-center gap-1"
                  >
                    <Users size={12} /> Attendance
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </MfgCard>
    </div>
  );
}
