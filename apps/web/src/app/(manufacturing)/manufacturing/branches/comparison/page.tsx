'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, BarChart3 } from 'lucide-react';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { formatInr } from '@/lib/utils';
import {
  MfgCard,
  MfgField,
  MfgInput,
  MfgLoadingPanel,
  MfgPageHeader,
  MfgResponsiveTable,
} from '@/components/manufacturing/manufacturing-ui';

const TYPE_LABEL: Record<string, string> = {
  DIRECT: 'Direct',
  CHANNEL_PARTNER: 'Partner',
  MOVING: 'Moving',
};

function monthStart() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

export default function BranchComparisonPage() {
  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(today());

  const q = useQuery({
    queryKey: ['mfg-branch-comparison', from, to],
    queryFn: () => manufacturingApi.branchComparison({ from, to }),
  });

  if (q.isLoading) return <MfgLoadingPanel label="Loading comparison…" />;

  const branches = (q.data?.branches ?? []) as Array<Record<string, unknown>>;
  const summary = q.data?.summary;

  return (
    <div className="space-y-6 pb-8">
      <div className="flex items-center gap-3">
        <Link href="/manufacturing/branches" className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200">
          <ArrowLeft size={18} />
        </Link>
        <MfgPageHeader
          title="Branch comparison"
          subtitle="Outlet sales ranking · share · vs network average"
        />
      </div>

      <MfgCard className="p-4 flex flex-wrap gap-3 items-end">
        <MfgField label="From">
          <MfgInput type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </MfgField>
        <MfgField label="To">
          <MfgInput type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </MfgField>
      </MfgCard>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MfgCard padding="sm">
          <p className="text-2xs uppercase text-stone-500 font-semibold">Total sales</p>
          <p className="text-xl font-bold tabular-nums">{formatInr(summary?.totalSales ?? 0)}</p>
        </MfgCard>
        <MfgCard padding="sm">
          <p className="text-2xs uppercase text-stone-500 font-semibold">Network avg / branch</p>
          <p className="text-xl font-bold tabular-nums">{formatInr(summary?.networkAvgSales ?? 0)}</p>
        </MfgCard>
        <MfgCard padding="sm">
          <p className="text-2xs uppercase text-stone-500 font-semibold">Top branch</p>
          <p className="text-xl font-bold tabular-nums">{formatInr(summary?.topBranchSales ?? 0)}</p>
        </MfgCard>
        <MfgCard padding="sm">
          <p className="text-2xs uppercase text-stone-500 font-semibold">Bills</p>
          <p className="text-xl font-bold">{summary?.totalBills ?? 0}</p>
        </MfgCard>
      </div>

      <MfgCard className="overflow-hidden">
        <div className="px-4 py-3 border-b border-stone-100 flex items-center gap-2 font-semibold text-sm">
          <BarChart3 size={16} /> Branch ranking
        </div>
        <MfgResponsiveTable>
          <thead>
            <tr className="text-left text-2xs uppercase text-stone-500 border-b border-stone-100">
              <th className="px-4 py-2">#</th>
              <th className="px-4 py-2">Branch</th>
              <th className="px-4 py-2">Type</th>
              <th className="px-4 py-2 text-right">Sales</th>
              <th className="px-4 py-2 text-right">Share</th>
              <th className="px-4 py-2 text-right">vs avg</th>
              <th className="px-4 py-2 text-right">vs top</th>
              <th className="px-4 py-2 text-right">Bills</th>
            </tr>
          </thead>
          <tbody>
            {branches.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-stone-500">No sales in period</td>
              </tr>
            ) : (
              branches.map((b) => (
                <tr key={String(b.branchId)} className="border-b border-stone-50 text-sm">
                  <td className="px-4 py-2 text-stone-500">{String(b.rank)}</td>
                  <td className="px-4 py-2 font-medium">{String(b.name)}</td>
                  <td className="px-4 py-2 text-stone-600">{TYPE_LABEL[String(b.branchType)] ?? String(b.branchType)}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{formatInr(Number(b.sales ?? 0))}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{Number(b.sharePct ?? 0)}%</td>
                  <td className={`px-4 py-2 text-right tabular-nums ${Number(b.vsNetworkAvgPct) >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {Number(b.vsNetworkAvgPct ?? 0) > 0 ? '+' : ''}{Number(b.vsNetworkAvgPct ?? 0)}%
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums">{Number(b.vsTopBranchPct ?? 0)}%</td>
                  <td className="px-4 py-2 text-right">{Number(b.billCount ?? 0)}</td>
                </tr>
              ))
            )}
          </tbody>
        </MfgResponsiveTable>
      </MfgCard>

      {q.data?.note ? <p className="text-xs text-stone-500">{q.data.note}</p> : null}
    </div>
  );
}
