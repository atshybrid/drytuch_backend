'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Download } from 'lucide-react';
import { toast } from 'sonner';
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

function currentMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export default function BranchTdsReportPage() {
  const [month, setMonth] = useState(currentMonth());

  const reportQ = useQuery({
    queryKey: ['mfg-branch-tds', month],
    queryFn: () => manufacturingApi.retailBranchTdsReport(month),
  });

  const data = reportQ.data;
  const summary = data?.summary as Record<string, number> | undefined;
  const partners = (data?.partners ?? []) as Array<Record<string, unknown>>;

  return (
    <div className="space-y-6 pb-8">
      <div className="flex items-center gap-3">
        <Link href="/manufacturing/branches" className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200">
          <ArrowLeft size={18} />
        </Link>
        <MfgPageHeader
          title="Channel partner TDS"
          subtitle="Section 194H — commission withholding across retail branches"
        />
      </div>

      <div className="flex flex-wrap gap-3 items-end max-w-md">
        <MfgField label="Month">
          <MfgInput
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
          />
        </MfgField>
        <MfgBtn
          variant="secondary"
          onClick={async () => {
            const data = await manufacturingApi.exportBranchTdsCsv(month);
            if (data.csv) downloadCsv(data.csv, data.filename ?? 'branch-tds.csv');
            else toast.error('Export failed');
          }}
        >
          <Download size={14} className="mr-1" /> CSV
        </MfgBtn>
      </div>

      {reportQ.isLoading ? (
        <MfgLoadingPanel label="Loading TDS report…" />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-4">
            <MfgCard padding="sm">
              <p className="text-2xs uppercase text-stone-500">Partners</p>
              <p className="text-2xl font-bold">{summary?.partnerCount ?? 0}</p>
            </MfgCard>
            <MfgCard padding="sm">
              <p className="text-2xs uppercase text-stone-500">Gross commission</p>
              <p className="text-2xl font-bold tabular-nums">{formatInr(summary?.totalCommission ?? 0)}</p>
            </MfgCard>
            <MfgCard padding="sm">
              <p className="text-2xs uppercase text-rose-700">TDS to deposit</p>
              <p className="text-2xl font-bold tabular-nums">{formatInr(summary?.totalTds ?? 0)}</p>
            </MfgCard>
            <MfgCard padding="sm">
              <p className="text-2xs uppercase text-emerald-700">Net payable</p>
              <p className="text-2xl font-bold tabular-nums">{formatInr(summary?.totalNet ?? 0)}</p>
            </MfgCard>
          </div>

          <MfgCard className="overflow-hidden p-0">
            <MfgResponsiveTable>
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-emerald-50 border-b text-left text-xs uppercase text-emerald-800">
                    <th className="px-4 py-3">Branch</th>
                    <th className="px-4 py-3">Partner</th>
                    <th className="px-4 py-3">PAN</th>
                    <th className="px-4 py-3 text-right">Commission</th>
                    <th className="px-4 py-3 text-right">TDS %</th>
                    <th className="px-4 py-3 text-right">TDS</th>
                    <th className="px-4 py-3 text-right">Net</th>
                  </tr>
                </thead>
                <tbody>
                  {!partners.length ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-stone-500">
                        No commission statements for this month
                      </td>
                    </tr>
                  ) : (
                    partners.map((p) => (
                      <tr key={String(p.branchId)} className="border-b border-stone-100">
                        <td className="px-4 py-3">
                          <Link href={`/manufacturing/branches/${String(p.branchId)}`} className="font-medium text-emerald-900 hover:underline">
                            {String(p.branchName)}
                          </Link>
                          <p className="text-2xs text-stone-500 font-mono">{String(p.branchCode)}</p>
                        </td>
                        <td className="px-4 py-3">{String(p.partnerName ?? '—')}</td>
                        <td className="px-4 py-3 font-mono text-xs">{String(p.partnerPan ?? '—')}</td>
                        <td className="px-4 py-3 text-right tabular-nums">{formatInr(Number(p.commissionAmount ?? 0))}</td>
                        <td className="px-4 py-3 text-right tabular-nums">{Number(p.tdsRatePct ?? 0)}%</td>
                        <td className="px-4 py-3 text-right tabular-nums">{formatInr(Number(p.tdsAmount ?? 0))}</td>
                        <td className="px-4 py-3 text-right tabular-nums font-medium">{formatInr(Number(p.netPayable ?? 0))}</td>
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
