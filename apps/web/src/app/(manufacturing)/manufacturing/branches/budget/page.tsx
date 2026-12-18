'use client';

import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { ArrowLeft, Target } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { formatInr } from '@/lib/utils';
import {
  MfgBtn,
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

function currentMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function tagClass(tag: string) {
  if (tag === 'AHEAD') return 'text-emerald-700 bg-emerald-50';
  if (tag === 'BEHIND') return 'text-rose-700 bg-rose-50';
  return 'text-stone-600 bg-stone-50';
}

function varianceClass(pct: number) {
  if (pct >= 5) return 'text-emerald-700';
  if (pct <= -10) return 'text-rose-700';
  return 'text-stone-700';
}

type BranchEdit = { sales: string; profit: string };

export default function BranchBudgetPage() {
  const qc = useQueryClient();
  const [month, setMonth] = useState(currentMonth());
  const [salesBudget, setSalesBudget] = useState('');
  const [profitBudget, setProfitBudget] = useState('');
  const [branchEdits, setBranchEdits] = useState<Record<string, BranchEdit>>({});

  const configQ = useQuery({
    queryKey: ['mfg-branch-config'],
    queryFn: () => manufacturingApi.branchConfig(),
  });

  const reportQ = useQuery({
    queryKey: ['mfg-branch-budget', month],
    queryFn: () => manufacturingApi.branchBudgetVsActual(month),
    enabled: configQ.data?.branchConfig?.enabled === true,
  });

  useEffect(() => {
    const cfg = configQ.data?.branchConfig;
    if (!cfg) return;
    setSalesBudget(String(cfg.monthlyNetworkSalesBudget ?? 0));
    setProfitBudget(String(cfg.monthlyNetworkProfitBudget ?? 0));
  }, [configQ.data?.branchConfig]);

  const saveBudgetM = useMutation({
    mutationFn: () =>
      manufacturingApi.updateBranchConfig({
        monthlyNetworkSalesBudget: Number(salesBudget) || 0,
        monthlyNetworkProfitBudget: Number(profitBudget) || 0,
      }),
    onSuccess: () => {
      toast.success('Network budget targets saved');
      qc.invalidateQueries({ queryKey: ['mfg-branch-config'] });
      qc.invalidateQueries({ queryKey: ['mfg-branch-budget'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const saveBranchBudgetsM = useMutation({
    mutationFn: () =>
      manufacturingApi.updateBranchBudgets({
        budgets: Object.entries(branchEdits).map(([branchId, row]) => ({
          branchId,
          monthlySalesBudget: Number(row.sales) || 0,
          monthlyProfitBudget: Number(row.profit) || 0,
        })),
      }),
    onSuccess: () => {
      toast.success('Per-branch budgets saved');
      qc.invalidateQueries({ queryKey: ['mfg-branch-config'] });
      qc.invalidateQueries({ queryKey: ['mfg-branch-budget'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  useEffect(() => {
    const cfg = configQ.data?.branchConfig;
    const rows = (reportQ.data?.branches ?? []) as Array<Record<string, unknown>>;
    if (!cfg || !rows.length) return;
    const custom = cfg.branchBudgets ?? {};
    const next: Record<string, BranchEdit> = {};
    for (const b of rows) {
      const id = String(b.branchId);
      const entry = custom[id];
      next[id] = {
        sales: entry?.monthlySalesBudget != null ? String(entry.monthlySalesBudget) : '',
        profit: entry?.monthlyProfitBudget != null ? String(entry.monthlyProfitBudget) : '',
      };
    }
    setBranchEdits(next);
  }, [configQ.data?.branchConfig, reportQ.data?.branches]);

  if (configQ.isLoading) return <MfgLoadingPanel label="Loading…" />;
  if (!configQ.data?.branchConfig?.enabled) {
    return (
      <div className="space-y-4">
        <Link href="/manufacturing/branches" className="text-sm text-emerald-800 underline">← Branches</Link>
        <p className="text-stone-600">Retail branches module is not enabled.</p>
      </div>
    );
  }

  if (reportQ.isLoading) return <MfgLoadingPanel label="Loading budget report…" />;

  const network = reportQ.data?.network ?? {};
  const branches = (reportQ.data?.branches ?? []) as Array<Record<string, unknown>>;
  const budgetConfigured = network.budgetConfigured === true;

  return (
    <div className="space-y-6 pb-8">
      <div className="flex items-center gap-3">
        <Link href="/manufacturing/branches" className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200">
          <ArrowLeft size={18} />
        </Link>
        <MfgPageHeader
          title="Budget vs actual"
          subtitle="Network defaults or per-branch custom targets"
        />
      </div>

      <MfgCard className="p-4 space-y-4">
        <p className="font-semibold text-sm flex items-center gap-2">
          <Target size={16} /> Network targets
        </p>
        <div className="flex flex-wrap gap-3 items-end">
          <MfgField label="Monthly sales budget (₹)">
            <MfgInput
              type="number"
              min={0}
              value={salesBudget}
              onChange={(e) => setSalesBudget(e.target.value)}
              className="w-40"
            />
          </MfgField>
          <MfgField label="Monthly profit budget (₹)">
            <MfgInput
              type="number"
              min={0}
              value={profitBudget}
              onChange={(e) => setProfitBudget(e.target.value)}
              className="w-40"
            />
          </MfgField>
          <MfgBtn size="sm" onClick={() => saveBudgetM.mutate()} disabled={saveBudgetM.isPending}>
            Save targets
          </MfgBtn>
        </div>
        <p className="text-2xs text-stone-500">
          Branches without custom targets use an even split of the network budget.
        </p>
        {Number(network.customBudgetBranches ?? 0) > 0 ? (
          <p className="text-2xs text-emerald-800">
            {Number(network.customBudgetBranches)} custom · {Number(network.splitBudgetBranches ?? 0)} using network split
          </p>
        ) : null}
      </MfgCard>

      <MfgCard className="p-4 flex flex-wrap gap-3 items-end">
        <MfgField label="Report month">
          <MfgInput type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
        </MfgField>
      </MfgCard>

      {!budgetConfigured ? (
        <MfgCard padding="sm" className="border-amber-200 bg-amber-50/50 text-sm text-amber-900">
          Set network sales or profit budget above to see variance vs actual.
        </MfgCard>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <MfgCard padding="sm">
            <p className="text-2xs uppercase text-stone-500 font-semibold">Sales budget</p>
            <p className="text-xl font-bold tabular-nums">{formatInr(Number(network.salesBudget ?? 0))}</p>
          </MfgCard>
          <MfgCard padding="sm">
            <p className="text-2xs uppercase text-stone-500 font-semibold">Sales actual</p>
            <p className="text-xl font-bold tabular-nums">{formatInr(Number(network.salesActual ?? 0))}</p>
            <p className={`text-sm tabular-nums ${varianceClass(Number(network.salesVariancePct ?? 0))}`}>
              {Number(network.salesVariancePct ?? 0) > 0 ? '+' : ''}{Number(network.salesVariancePct ?? 0)}%
            </p>
          </MfgCard>
          <MfgCard padding="sm">
            <p className="text-2xs uppercase text-stone-500 font-semibold">Profit budget</p>
            <p className="text-xl font-bold tabular-nums">{formatInr(Number(network.profitBudget ?? 0))}</p>
          </MfgCard>
          <MfgCard padding="sm">
            <p className="text-2xs uppercase text-stone-500 font-semibold">Profit actual</p>
            <p className="text-xl font-bold tabular-nums">{formatInr(Number(network.profitActual ?? 0))}</p>
            <p className={`text-sm tabular-nums ${varianceClass(Number(network.profitVariancePct ?? 0))}`}>
              {Number(network.profitVariancePct ?? 0) > 0 ? '+' : ''}{Number(network.profitVariancePct ?? 0)}%
            </p>
          </MfgCard>
        </div>
      )}

      <MfgCard className="overflow-hidden">
        <div className="px-4 py-3 border-b border-stone-100 flex flex-wrap items-center gap-3">
          <span className="font-semibold text-sm">Per-branch targets &amp; variance</span>
          {branches.length > 0 ? (
            <MfgBtn
              size="sm"
              variant="secondary"
              className="ml-auto"
              onClick={() => saveBranchBudgetsM.mutate()}
              disabled={saveBranchBudgetsM.isPending}
            >
              Save branch budgets
            </MfgBtn>
          ) : null}
        </div>
        <MfgResponsiveTable>
          <thead>
            <tr className="text-left text-2xs uppercase text-stone-500 border-b border-stone-100">
              <th className="px-4 py-2">Branch</th>
              <th className="px-4 py-2">Type</th>
              <th className="px-4 py-2">Source</th>
              <th className="px-4 py-2 text-right">Custom sales</th>
              <th className="px-4 py-2 text-right">Custom profit</th>
              <th className="px-4 py-2 text-right">Sales budget</th>
              <th className="px-4 py-2 text-right">Sales actual</th>
              <th className="px-4 py-2 text-right">Sales var</th>
              <th className="px-4 py-2 text-right">Profit budget</th>
              <th className="px-4 py-2 text-right">Profit actual</th>
              <th className="px-4 py-2 text-right">Profit var</th>
              <th className="px-4 py-2">Tag</th>
            </tr>
          </thead>
          <tbody>
            {branches.length === 0 ? (
              <tr>
                <td colSpan={12} className="px-4 py-8 text-center text-stone-500">No branch data for this month</td>
              </tr>
            ) : (
              branches.map((b) => {
                const id = String(b.branchId);
                const edit = branchEdits[id] ?? { sales: '', profit: '' };
                return (
                <tr key={id} className="border-b border-stone-50 text-sm">
                  <td className="px-4 py-2 font-medium">
                    <Link href={`/manufacturing/branches/${id}`} className="text-emerald-800 hover:underline">
                      {String(b.name)}
                    </Link>
                  </td>
                  <td className="px-4 py-2 text-stone-600">{TYPE_LABEL[String(b.branchType)] ?? String(b.branchType)}</td>
                  <td className="px-4 py-2 text-2xs uppercase text-stone-500">{String(b.budgetSource ?? 'split')}</td>
                  <td className="px-4 py-2 text-right">
                    <MfgInput
                      type="number"
                      min={0}
                      value={edit.sales}
                      onChange={(e) =>
                        setBranchEdits((prev) => ({
                          ...prev,
                          [id]: { ...edit, sales: e.target.value },
                        }))
                      }
                      className="w-24 ml-auto text-right"
                      placeholder="—"
                    />
                  </td>
                  <td className="px-4 py-2 text-right">
                    <MfgInput
                      type="number"
                      min={0}
                      value={edit.profit}
                      onChange={(e) =>
                        setBranchEdits((prev) => ({
                          ...prev,
                          [id]: { ...edit, profit: e.target.value },
                        }))
                      }
                      className="w-24 ml-auto text-right"
                      placeholder="—"
                    />
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums">{formatInr(Number(b.salesBudget ?? 0))}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{formatInr(Number(b.salesActual ?? 0))}</td>
                  <td className={`px-4 py-2 text-right tabular-nums ${varianceClass(Number(b.salesVariancePct ?? 0))}`}>
                    {Number(b.salesVariancePct ?? 0) > 0 ? '+' : ''}{Number(b.salesVariancePct ?? 0)}%
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums">{formatInr(Number(b.profitBudget ?? 0))}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{formatInr(Number(b.profitActual ?? 0))}</td>
                  <td className={`px-4 py-2 text-right tabular-nums ${varianceClass(Number(b.profitVariancePct ?? 0))}`}>
                    {Number(b.profitVariancePct ?? 0) > 0 ? '+' : ''}{Number(b.profitVariancePct ?? 0)}%
                  </td>
                  <td className="px-4 py-2">
                    <span className={`text-2xs font-semibold px-2 py-0.5 rounded ${tagClass(String(b.performanceTag ?? ''))}`}>
                      {String(b.performanceTag ?? '—')}
                    </span>
                  </td>
                </tr>
              );
              })
            )}
          </tbody>
        </MfgResponsiveTable>
      </MfgCard>

      {reportQ.data?.note ? (
        <p className="text-2xs text-stone-500">{reportQ.data.note}</p>
      ) : null}
    </div>
  );
}
