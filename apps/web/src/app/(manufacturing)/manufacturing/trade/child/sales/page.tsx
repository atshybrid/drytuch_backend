'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { formatInr } from '@/lib/utils';
import { useTradeDepotDesk } from '@/features/manufacturing/trade-depot/use-trade-depot-desk';
import {
  MfgBtn,
  MfgCard,
  MfgLoadingPanel,
  MfgPageHeader,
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

export default function ChildCompanySalesReceivedPage() {
  const { desk, loading: deskLoading } = useTradeDepotDesk();
  const branchIds = useMemo(
    () => new Set((desk?.retailBranches ?? []).map((b) => b.id)),
    [desk?.retailBranches],
  );

  const reportQ = useQuery({
    queryKey: ['mfg-child-sales-received', desk?.legalEntity?.id],
    queryFn: () => manufacturingApi.retailBranchSalesReport({}),
    enabled: Boolean(desk),
  });

  const data = reportQ.data ?? { bills: [], byBranch: [], period: undefined };
  const bills = useMemo(() => {
    const rows = (data.bills ?? []) as Array<{
      id: string;
      billNo: string;
      billDate: string;
      customerName?: string | null;
      paymentMode: string;
      paymentLabel?: string;
      grandTotal: number;
      branch?: { id?: string; name?: string; code?: string } | null;
    }>;
    if (!branchIds.size) return rows;
    return rows.filter((b) => b.branch?.id && branchIds.has(b.branch.id));
  }, [data.bills, branchIds]);

  const byBranch = useMemo(() => {
    const rows = (data.byBranch ?? []) as Array<{
      branchId: string;
      billCount: number;
      grandTotal: number;
      branch?: { name?: string; code?: string } | null;
    }>;
    if (!branchIds.size) return rows;
    return rows.filter((b) => branchIds.has(b.branchId));
  }, [data.byBranch, branchIds]);

  const totalReceived = byBranch.reduce((s, b) => s + Number(b.grandTotal ?? 0), 0);

  if (deskLoading && !desk) return <MfgLoadingPanel label="Loading company…" />;
  if (reportQ.isLoading) return <MfgLoadingPanel label="Loading sales…" />;
  if (reportQ.isError) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
        Could not load outlet sales. Check API login and try again.
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-8">
      <MfgPageHeader
        title="Sales received"
        subtitle={
          desk?.legalEntity?.legalName
            ? `${desk.legalEntity.legalName} · outlet bills & collections`
            : 'Your retail outlets'
        }
        breadcrumb={[
          { label: 'Dashboard', href: '/manufacturing/trade/child' },
          { label: 'Sales received' },
        ]}
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
          <p className="text-2xs font-semibold uppercase text-stone-500">This month (all outlets)</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-stone-900">{formatInr(totalReceived)}</p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
          <p className="text-2xs font-semibold uppercase text-stone-500">Bills</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-stone-900">{bills.length}</p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
          <p className="text-2xs font-semibold uppercase text-stone-500">Outlets</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-stone-900">{desk?.retailBranches.length ?? 0}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Link href="/manufacturing/branches/reports/discounts">
          <MfgBtn variant="secondary" size="sm" type="button">Discount report</MfgBtn>
        </Link>
        <MfgBtn
          variant="secondary"
          size="sm"
          onClick={async () => {
            const exp = await manufacturingApi.exportBranchSalesCsv({
              from: data?.period?.from,
              to: data?.period?.to,
            });
            if (exp.csv) downloadCsv(exp.csv, exp.filename ?? 'sales.csv');
            else toast.error('Export failed');
          }}
        >
          <Download size={14} className="mr-1" /> Export CSV
        </MfgBtn>
      </div>

      {byBranch.length > 0 ? (
        <MfgCard className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-emerald-50 border-b text-left text-xs uppercase text-emerald-800">
                  <th className="px-4 py-3">Outlet</th>
                  <th className="px-4 py-3 text-right">Bills</th>
                  <th className="px-4 py-3 text-right">Received</th>
                </tr>
              </thead>
              <tbody>
                {byBranch.map((r) => (
                  <tr key={r.branchId} className="border-b border-stone-100">
                    <td className="px-4 py-3">{r.branch?.name ?? r.branchId}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{r.billCount}</td>
                    <td className="px-4 py-3 text-right tabular-nums font-semibold">
                      {formatInr(r.grandTotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </MfgCard>
      ) : null}

      <MfgCard className="overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-emerald-50 border-b text-left text-xs uppercase text-emerald-800">
                <th className="px-4 py-3">Bill</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Outlet</th>
                <th className="px-4 py-3">Payment</th>
                <th className="px-4 py-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {bills.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-stone-500">
                    No sales bills for your outlets this period.
                  </td>
                </tr>
              ) : (
                bills.slice(0, 50).map((b) => (
                  <tr key={b.id} className="border-b border-stone-100">
                    <td className="px-4 py-3 font-mono font-medium">{b.billNo}</td>
                    <td className="px-4 py-3">{b.billDate}</td>
                    <td className="px-4 py-3">{b.branch?.name ?? '—'}</td>
                    <td className="px-4 py-3">{b.paymentLabel ?? b.paymentMode}</td>
                    <td className="px-4 py-3 text-right tabular-nums font-semibold">
                      {formatInr(b.grandTotal)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </MfgCard>

      <Link href="/manufacturing/trade/child" className="text-sm font-semibold text-emerald-800 underline">
        ← Dashboard
      </Link>
    </div>
  );
}
