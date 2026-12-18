'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Award, CheckCircle2 } from 'lucide-react';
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

function currentMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

const GRADE_STYLE: Record<string, string> = {
  A: 'bg-emerald-100 text-emerald-800',
  B: 'bg-sky-100 text-sky-800',
  C: 'bg-amber-100 text-amber-900',
  D: 'bg-rose-100 text-rose-800',
};

export default function BranchPartnerScorecardsPage() {
  const [month, setMonth] = useState(currentMonth());
  const qc = useQueryClient();

  const finalizeM = useMutation({
    mutationFn: () => manufacturingApi.finalizePartnerCommissions(month),
    onSuccess: (data) => {
      toast.success(data.message ?? `Finalized ${data.finalized?.length ?? 0} commission(s)`);
      qc.invalidateQueries({ queryKey: ['mfg-partner-scorecards', month] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Finalize failed'),
  });

  const q = useQuery({
    queryKey: ['mfg-partner-scorecards', month],
    queryFn: () => manufacturingApi.branchPartnerScorecards(month),
  });

  if (q.isLoading) return <MfgLoadingPanel label="Loading partner scorecards…" />;

  const partners = (q.data?.partners ?? []) as Array<Record<string, unknown>>;
  const summary = q.data?.summary;

  return (
    <div className="space-y-6 pb-8">
      <div className="flex items-center gap-3">
        <Link href="/manufacturing/branches" className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200">
          <ArrowLeft size={18} />
        </Link>
        <MfgPageHeader
          title="Partner scorecards"
          subtitle="Channel partner branches — sales, commission & compliance"
        />
      </div>

      <MfgCard className="p-4 flex flex-wrap gap-3 items-end">
        <MfgField label="Month">
          <MfgInput type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
        </MfgField>
        <MfgBtn
          variant="secondary"
          disabled={finalizeM.isPending || !partners.length}
          onClick={() => finalizeM.mutate()}
        >
          <CheckCircle2 size={14} className="mr-1" /> Finalize all commissions
        </MfgBtn>
      </MfgCard>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MfgCard padding="sm">
          <p className="text-2xs uppercase text-stone-500 font-semibold">Partners</p>
          <p className="text-2xl font-bold">{summary?.partnerCount ?? 0}</p>
        </MfgCard>
        <MfgCard padding="sm">
          <p className="text-2xs uppercase text-stone-500 font-semibold">Total sales</p>
          <p className="text-xl font-bold tabular-nums">{formatInr(summary?.totalSales ?? 0)}</p>
        </MfgCard>
        <MfgCard padding="sm">
          <p className="text-2xs uppercase text-stone-500 font-semibold">Commission</p>
          <p className="text-xl font-bold tabular-nums">{formatInr(summary?.totalCommission ?? 0)}</p>
        </MfgCard>
        <MfgCard padding="sm">
          <p className="text-2xs uppercase text-stone-500 font-semibold">Avg score</p>
          <p className="text-2xl font-bold">{summary?.avgScore ?? 0}</p>
        </MfgCard>
      </div>

      <MfgCard className="overflow-hidden">
        <div className="px-4 py-3 border-b border-stone-100 flex items-center gap-2 font-semibold text-sm">
          <Award size={16} /> Leaderboard
        </div>
        <MfgResponsiveTable>
          <thead>
            <tr className="text-left text-2xs uppercase text-stone-500 border-b border-stone-100">
              <th className="px-4 py-2">#</th>
              <th className="px-4 py-2">Branch</th>
              <th className="px-4 py-2">Partner</th>
              <th className="px-4 py-2 text-right">Sales</th>
              <th className="px-4 py-2 text-right">Commission</th>
              <th className="px-4 py-2 text-center">Grade</th>
              <th className="px-4 py-2 text-right">Score</th>
            </tr>
          </thead>
          <tbody>
            {partners.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-stone-500">No channel partner branches</td>
              </tr>
            ) : (
              partners.map((p) => (
                <tr key={String(p.branchId)} className="border-b border-stone-50 text-sm">
                  <td className="px-4 py-2">{String(p.rank)}</td>
                  <td className="px-4 py-2">
                    <Link href={`/manufacturing/branches/${String(p.branchId)}`} className="text-emerald-800 underline font-medium">
                      {String(p.name)}
                    </Link>
                  </td>
                  <td className="px-4 py-2 text-stone-600">{String(p.partnerName ?? '—')}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{formatInr(Number(p.monthSales ?? 0))}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{formatInr(Number(p.commissionAmount ?? 0))}</td>
                  <td className="px-4 py-2 text-center">
                    <span className={`text-xs font-bold px-2 py-0.5 rounded ${GRADE_STYLE[String(p.grade)] ?? ''}`}>
                      {String(p.grade)}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-right">{Number(p.score ?? 0)}</td>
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
