'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, TrendingUp } from 'lucide-react';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { formatInr } from '@/lib/utils';
import {
  MfgCard,
  MfgLoadingPanel,
  MfgPageHeader,
  MfgResponsiveTable,
} from '@/components/manufacturing/manufacturing-ui';

const TYPE_LABEL: Record<string, string> = {
  DIRECT: 'Direct',
  CHANNEL_PARTNER: 'Partner',
  MOVING: 'Moving',
};

const PERF_LABEL: Record<string, string> = {
  ABOVE_AVG: 'Above avg',
  BELOW_AVG: 'Below avg',
  ON_PAR: 'On par',
};

export default function BranchAnalyticsPage() {
  const q = useQuery({
    queryKey: ['mfg-branch-analytics'],
    queryFn: () => manufacturingApi.branchAnalytics(),
  });

  if (q.isLoading) return <MfgLoadingPanel label="Loading analytics…" />;

  const trend = q.data?.monthlyTrend ?? [];
  const ranking = q.data?.branchRanking ?? [];
  const summary = q.data?.summary as Record<string, unknown> | undefined;
  const benchmarks = q.data?.benchmarks;
  const benchmarkBranches = (benchmarks?.branches ?? []) as Array<Record<string, unknown>>;
  const typeAverages = (benchmarks?.typeAverages ?? []) as Array<Record<string, unknown>>;
  const maxSales = Math.max(...trend.map((t) => t.sales), 1);

  return (
    <div className="space-y-6 pb-8">
      <div className="flex items-center gap-3">
        <Link href="/manufacturing/branches" className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200">
          <ArrowLeft size={18} />
        </Link>
        <MfgPageHeader
          title="Branch analytics"
          subtitle="6-month sales trend · branch ranking · growth"
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MfgCard padding="sm">
          <p className="text-2xs uppercase text-stone-500">6-month sales</p>
          <p className="text-2xl font-bold tabular-nums">{formatInr(Number(summary?.totalSales6m ?? 0))}</p>
        </MfgCard>
        <MfgCard padding="sm">
          <p className="text-2xs uppercase text-stone-500">This month</p>
          <p className="text-2xl font-bold tabular-nums">{formatInr(Number(summary?.currentMonthSales ?? 0))}</p>
          <p className="text-xs text-stone-500">
            {Number(summary?.monthOverMonthGrowthPct ?? 0) >= 0 ? '+' : ''}
            {Number(summary?.monthOverMonthGrowthPct ?? 0)}% vs last month
          </p>
        </MfgCard>
        <MfgCard padding="sm">
          <p className="text-2xs uppercase text-stone-500">Avg monthly</p>
          <p className="text-2xl font-bold tabular-nums">{formatInr(Number(summary?.avgMonthlySales ?? 0))}</p>
        </MfgCard>
        <MfgCard padding="sm">
          <p className="text-2xs uppercase text-emerald-700">Top branch (MTD)</p>
          <p className="text-lg font-bold truncate">{String((summary?.topBranch as { name?: string })?.name ?? '—')}</p>
          <p className="text-xs text-stone-500 tabular-nums">
            {formatInr(Number((summary?.topBranch as { monthSales?: number })?.monthSales ?? 0))}
          </p>
        </MfgCard>
      </div>

      <MfgCard className="p-4 space-y-4">
        <p className="font-semibold flex items-center gap-2">
          <TrendingUp size={16} /> Sales trend (6 months)
        </p>
        <div className="flex items-end gap-2 h-40">
          {trend.map((t) => (
            <div key={t.month} className="flex-1 flex flex-col items-center gap-1 min-w-0">
              <div
                className="w-full rounded-t bg-emerald-600/80 min-h-[4px]"
                style={{ height: `${Math.max(4, (t.sales / maxSales) * 100)}%` }}
                title={`${t.month}: ${formatInr(t.sales)}`}
              />
              <p className="text-2xs text-stone-500 truncate w-full text-center">{t.month.slice(5)}</p>
              <p className="text-2xs font-medium tabular-nums">{formatInr(t.sales)}</p>
            </div>
          ))}
        </div>
      </MfgCard>

      {typeAverages.length > 0 && (
        <MfgCard className="p-4 space-y-3">
          <p className="font-semibold">Benchmarks by branch type (MTD)</p>
          <div className="grid gap-2 sm:grid-cols-3 text-sm">
            {typeAverages.map((t) => (
              <div key={String(t.branchType)} className="rounded-lg border border-stone-200 px-3 py-2">
                <p className="text-2xs uppercase text-stone-500">{TYPE_LABEL[String(t.branchType)] ?? String(t.branchType)}</p>
                <p className="font-semibold tabular-nums">{formatInr(Number(t.avgMonthSales ?? 0))}</p>
                <p className="text-2xs text-stone-500">{Number(t.branchCount ?? 0)} branch(es)</p>
              </div>
            ))}
          </div>
        </MfgCard>
      )}

      <MfgCard className="overflow-hidden p-0">
        <p className="px-4 py-3 font-semibold border-b border-stone-100">Branch ranking vs type benchmark</p>
        <MfgResponsiveTable>
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-emerald-50 text-left text-xs uppercase text-emerald-800">
                <th className="px-4 py-3">Branch</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3 text-right">This month</th>
                <th className="px-4 py-3 text-right">Prior month</th>
                <th className="px-4 py-3 text-right">Growth</th>
                <th className="px-4 py-3 text-right">vs type avg</th>
                <th className="px-4 py-3">Tag</th>
              </tr>
            </thead>
            <tbody>
              {!benchmarkBranches.length && !ranking.length ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-stone-500">No branch sales in period</td>
                </tr>
              ) : (
                (benchmarkBranches.length ? benchmarkBranches : ranking).map((b) => (
                  <tr key={String(b.branchId)} className="border-t border-stone-100">
                    <td className="px-4 py-3">
                      <Link href={`/manufacturing/branches/${String(b.branchId)}`} className="font-medium text-emerald-800 hover:underline">
                        {String(b.name)}
                      </Link>
                      <p className="text-2xs text-stone-500">{String(b.code)}</p>
                    </td>
                    <td className="px-4 py-3 text-xs">{TYPE_LABEL[String(b.branchType)] ?? String(b.branchType)}</td>
                    <td className="px-4 py-3 text-right tabular-nums font-medium">{formatInr(Number(b.monthSales ?? 0))}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{formatInr(Number(b.priorMonthSales ?? 0))}</td>
                    <td className={`px-4 py-3 text-right tabular-nums font-medium ${Number(b.growthPct ?? 0) >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                      {Number(b.growthPct ?? 0) >= 0 ? '+' : ''}{Number(b.growthPct ?? 0)}%
                    </td>
                    <td className={`px-4 py-3 text-right tabular-nums text-xs ${Number(b.vsTypeAvgPct ?? 0) >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                      {b.vsTypeAvgPct != null ? `${Number(b.vsTypeAvgPct) >= 0 ? '+' : ''}${Number(b.vsTypeAvgPct)}%` : '—'}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {PERF_LABEL[String(b.performanceTag ?? '')] ?? '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </MfgResponsiveTable>
      </MfgCard>
    </div>
  );
}
