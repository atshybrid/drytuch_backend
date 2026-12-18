'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Download, FileText, Printer } from 'lucide-react';
import { toast } from 'sonner';
import { pdfBranchPerformanceReport, printBranchPerformanceReport } from '@/features/manufacturing/branches/branch-print.util';
import { useState } from 'react';
import { manufacturingApi } from '@/lib/api/manufacturing';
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

function downloadCsv(csv: string, filename: string) {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function monthStart() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

const TYPE_LABEL: Record<string, string> = {
  DIRECT: 'Direct',
  CHANNEL_PARTNER: 'Partner',
  MOVING: 'Moving',
};

export default function BranchPerformanceReportPage() {
  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(today());

  const reportQ = useQuery({
    queryKey: ['mfg-branch-performance', from, to],
    queryFn: () => manufacturingApi.retailBranchPerformanceReport({ from, to }),
  });

  const data = reportQ.data;
  const summary = data?.summary as Record<string, number> | undefined;
  const branches = (data?.branches ?? []) as Array<Record<string, unknown>>;

  return (
    <div className="space-y-6 pb-8">
      <div className="flex items-center gap-3">
        <Link href="/manufacturing/branches" className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200">
          <ArrowLeft size={18} />
        </Link>
        <MfgPageHeader title="Branch performance" subtitle="Consolidated P&L across all active outlets" />
      </div>

      <div className="flex flex-wrap gap-3 items-end max-w-xl">
        <MfgField label="From">
          <MfgInput type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </MfgField>
        <MfgField label="To">
          <MfgInput type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </MfgField>
        <MfgBtn
          variant="secondary"
          onClick={async () => {
            const data = await manufacturingApi.exportBranchLeaderboardCsv({ from, to });
            if (data.csv) downloadCsv(data.csv, data.filename ?? 'branch-leaderboard.csv');
            else toast.error('Export failed');
          }}
        >
          <Download size={14} className="mr-1" /> Leaderboard CSV
        </MfgBtn>
        <MfgBtn
          variant="secondary"
          onClick={async () => {
            const data = await manufacturingApi.exportBranchPerformanceCsv({ from, to });
            if (data.csv) downloadCsv(data.csv, data.filename ?? 'branch-performance.csv');
            else toast.error('Export failed');
          }}
        >
          <Download size={14} className="mr-1" /> CSV
        </MfgBtn>
        <MfgBtn
          variant="secondary"
          onClick={() => {
            if (!data) return;
            const ok = printBranchPerformanceReport({
              period: { from, to },
              branches,
              summary: summary ?? {},
            });
            if (!ok) toast.error('Allow popups to print');
          }}
        >
          <Printer size={14} className="mr-1" /> Print
        </MfgBtn>
        <MfgBtn
          variant="secondary"
          onClick={() => {
            if (!data) return;
            const ok = pdfBranchPerformanceReport({
              period: { from, to },
              branches,
              summary: summary ?? {},
            });
            if (!ok) toast.error('Allow popups to save PDF');
          }}
        >
          <FileText size={14} className="mr-1" /> PDF
        </MfgBtn>
      </div>

      {reportQ.isLoading ? (
        <MfgLoadingPanel label="Loading performance…" />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-4">
            <MfgCard padding="sm">
              <p className="text-2xs uppercase text-stone-500">Branches</p>
              <p className="text-2xl font-bold">{summary?.branchCount ?? 0}</p>
            </MfgCard>
            <MfgCard padding="sm">
              <p className="text-2xs uppercase text-stone-500">Gross sales</p>
              <p className="text-2xl font-bold tabular-nums">{formatInr(summary?.grossSales ?? 0)}</p>
            </MfgCard>
            <MfgCard padding="sm">
              <p className="text-2xs uppercase text-stone-500">Gross profit</p>
              <p className="text-2xl font-bold tabular-nums">{formatInr(summary?.grossProfit ?? 0)}</p>
            </MfgCard>
            <MfgCard padding="sm">
              <p className="text-2xs uppercase text-emerald-700">Net profit</p>
              <p className="text-2xl font-bold tabular-nums">{formatInr(summary?.netProfit ?? 0)}</p>
            </MfgCard>
          </div>

          <MfgCard className="overflow-hidden p-0">
            <MfgResponsiveTable>
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-emerald-50 border-b text-left text-xs uppercase text-emerald-800">
                    <th className="px-4 py-3">Branch</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3 text-right">Bills</th>
                    <th className="px-4 py-3 text-right">Sales</th>
                    <th className="px-4 py-3 text-right">Gross profit</th>
                    <th className="px-4 py-3 text-right">Expenses</th>
                    <th className="px-4 py-3 text-right">Net</th>
                  </tr>
                </thead>
                <tbody>
                  {!branches.length ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-stone-500">No active branches</td>
                    </tr>
                  ) : (
                    branches.map((b) => (
                      <tr key={String(b.branchId)} className="border-b border-stone-100">
                        <td className="px-4 py-3">
                          <Link href={`/manufacturing/branches/${String(b.branchId)}/compliance`} className="font-medium text-emerald-900 hover:underline">
                            {String(b.name)}
                          </Link>
                          <p className="text-2xs text-stone-500 font-mono">{String(b.code)}</p>
                        </td>
                        <td className="px-4 py-3 text-stone-600">{TYPE_LABEL[String(b.branchType)] ?? String(b.branchType)}</td>
                        <td className="px-4 py-3 text-right tabular-nums">{Number(b.billCount ?? 0)}</td>
                        <td className="px-4 py-3 text-right tabular-nums">{formatInr(Number(b.grossSales ?? 0))}</td>
                        <td className="px-4 py-3 text-right tabular-nums">{formatInr(Number(b.grossProfit ?? 0))}</td>
                        <td className="px-4 py-3 text-right tabular-nums">{formatInr(Number(b.expenses ?? 0))}</td>
                        <td className="px-4 py-3 text-right tabular-nums font-medium">{formatInr(Number(b.netBranchProfit ?? 0))}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </MfgResponsiveTable>
          </MfgCard>

          <p className="text-2xs text-stone-500">{String(data?.note ?? '')}</p>
        </>
      )}
    </div>
  );
}
