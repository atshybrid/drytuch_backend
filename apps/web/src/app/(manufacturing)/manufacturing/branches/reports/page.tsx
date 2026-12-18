'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Download } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { cn, formatInr } from '@/lib/utils';
import {
  MfgBtn,
  MfgCard,
  MfgField,
  MfgInput,
  MfgLoadingPanel,
  MfgPageHeader,
  MfgResponsiveTable,
  MfgSelect,
} from '@/components/manufacturing/manufacturing-ui';
import {
  RetailBillPayCell,
  RetailBranchTag,
  type RetailBillPaymentRow,
} from '@/components/manufacturing/retail-upi-payment-ui';
import {
  billMatchesPayFilter,
  formatRetailPaymentRef,
  primaryRetailUpiPayment,
  type RetailPayFilter,
} from '@/features/manufacturing/sales/retail-upi-payment-channel';

const PAY_FILTERS: Array<{ id: RetailPayFilter; label: string }> = [
  { id: 'all', label: 'All payments' },
  { id: 'razorpay', label: 'Razorpay' },
  { id: 'manual_photo', label: 'Manual · photo' },
  { id: 'manual_ref', label: 'Manual · ref' },
  { id: 'cashfree', label: 'Cashfree QR' },
  { id: 'cash', label: 'Cash' },
  { id: 'card', label: 'Card' },
  { id: 'upi_other', label: 'UPI (other)' },
];

function downloadCsv(csv: string, filename: string) {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function BranchSalesReportPage() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const branchId = searchParams.get('branchId') ?? '';
  const fromParam = searchParams.get('from') ?? '';
  const toParam = searchParams.get('to') ?? '';
  const [payFilter, setPayFilter] = useState<RetailPayFilter>('all');

  const branchesQ = useQuery({
    queryKey: ['mfg-retail-branches', 'ACTIVE'],
    queryFn: () => manufacturingApi.retailBranches('ACTIVE'),
  });

  const reportQ = useQuery({
    queryKey: ['mfg-branch-sales-report', branchId, fromParam, toParam],
    queryFn: () =>
      manufacturingApi.retailBranchSalesReport({
        branchId: branchId || undefined,
        from: fromParam || undefined,
        to: toParam || undefined,
      }),
  });

  const patchSearch = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v?.trim()) p.set(k, v.trim());
      else p.delete(k);
    }
    router.replace(`${pathname}?${p.toString()}`);
  };

  const data = reportQ.data;
  const billsAll = (data?.bills ?? []) as Array<{
    id: string;
    billNo: string;
    billDate: string;
    customerName?: string | null;
    paymentMode: string;
    paymentLabel?: string;
    payments?: RetailBillPaymentRow[];
    grandTotal: number;
    branch?: { name?: string; code?: string } | null;
  }>;
  const byBranch = (data?.byBranch ?? []) as Array<{
    branchId: string;
    billCount: number;
    grandTotal: number;
    branch?: { name?: string; code?: string } | null;
  }>;

  const bills = useMemo(
    () => billsAll.filter((b) => billMatchesPayFilter(b, payFilter)),
    [billsAll, payFilter],
  );

  const filteredTotals = useMemo(
    () => ({
      count: bills.length,
      total: bills.reduce((s, b) => s + Number(b.grandTotal ?? 0), 0),
    }),
    [bills],
  );

  const selectedBranch = useMemo(() => {
    const list = (branchesQ.data?.branches ?? []) as Array<{ id: string; name: string; code: string }>;
    return list.find((b) => b.id === branchId);
  }, [branchesQ.data?.branches, branchId]);

  const showBranchColumn = !branchId;

  if (reportQ.isLoading) return <MfgLoadingPanel label="Loading report…" />;

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/manufacturing/branches" className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200">
          <ArrowLeft size={18} />
        </Link>
        <MfgPageHeader
          title="Branch sales report"
          subtitle={
            data?.period
              ? `${data.period.from} → ${data.period.to}${
                  selectedBranch ? ` · ${selectedBranch.name} (${selectedBranch.code})` : ''
                }`
              : 'Current month'
          }
        />
        <Link href="/manufacturing/branches/reports/discounts" className="ml-auto mr-2">
          <MfgBtn variant="secondary" type="button">Discount report</MfgBtn>
        </Link>
        <Link href="/manufacturing/branches/reports/compliance" className="mr-2">
          <MfgBtn variant="secondary" type="button">Odometer & hygiene</MfgBtn>
        </Link>
        <MfgBtn
          variant="secondary"
          onClick={async () => {
            const exported = await manufacturingApi.exportBranchSalesCsv({
              branchId: branchId || undefined,
              from: reportQ.data?.period?.from ?? fromParam,
              to: reportQ.data?.period?.to ?? toParam,
            });
            if (exported.csv) downloadCsv(exported.csv, exported.filename ?? 'branch-sales.csv');
            else toast.error('Export failed');
          }}
        >
          <Download size={14} className="mr-1" /> CSV
        </MfgBtn>
      </div>

      <MfgCard padding="sm" className="flex flex-wrap gap-4 items-end">
        <MfgField label="Branch">
          <MfgSelect
            value={branchId}
            onChange={(e) => patchSearch({ branchId: e.target.value })}
          >
            <option value="">All branches</option>
            {(branchesQ.data?.branches ?? []).map((b: { id: string; name: string; code: string }) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.code})
              </option>
            ))}
          </MfgSelect>
        </MfgField>
        <MfgField label="Payment type">
          <MfgSelect
            value={payFilter}
            onChange={(e) => setPayFilter(e.target.value as RetailPayFilter)}
          >
            {PAY_FILTERS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </MfgSelect>
        </MfgField>
        <MfgField label="From">
          <MfgInput
            type="date"
            value={fromParam || data?.period?.from || ''}
            onChange={(e) => patchSearch({ from: e.target.value })}
          />
        </MfgField>
        <MfgField label="To">
          <MfgInput
            type="date"
            value={toParam || data?.period?.to || ''}
            onChange={(e) => patchSearch({ to: e.target.value })}
          />
        </MfgField>
        {selectedBranch ? (
          <div className="pb-1">
            <RetailBranchTag name={selectedBranch.name} code={selectedBranch.code} />
          </div>
        ) : null}
      </MfgCard>

      <div className="grid gap-3 sm:grid-cols-3">
        <MfgCard padding="sm">
          <p className="text-2xs uppercase text-stone-500">Bills</p>
          <p className="text-2xl font-bold">
            {payFilter === 'all' ? (data?.summary?.billCount ?? 0) : filteredTotals.count}
          </p>
          {payFilter !== 'all' ? (
            <p className="text-2xs text-stone-500">Filtered of {data?.summary?.billCount ?? billsAll.length}</p>
          ) : null}
        </MfgCard>
        <MfgCard padding="sm">
          <p className="text-2xs uppercase text-stone-500">Gross sales</p>
          <p className="text-2xl font-bold tabular-nums">
            {formatInr(
              payFilter === 'all' ? (data?.summary?.grandTotal ?? 0) : filteredTotals.total,
            )}
          </p>
        </MfgCard>
        <MfgCard padding="sm">
          <p className="text-2xs uppercase text-stone-500">GST collected</p>
          <p className="text-2xl font-bold tabular-nums">{formatInr(data?.summary?.taxAmount ?? 0)}</p>
        </MfgCard>
      </div>

      {!branchId && byBranch.length ? (
        <MfgCard className="overflow-hidden p-0">
          <MfgResponsiveTable>
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-emerald-50 border-b text-left text-xs uppercase text-emerald-800">
                  <th className="px-4 py-3">Branch</th>
                  <th className="px-4 py-3 text-right">Bills</th>
                  <th className="px-4 py-3 text-right">Sales</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {byBranch.map((r) => (
                  <tr key={r.branchId} className="border-b border-stone-100">
                    <td className="px-4 py-3">
                      <RetailBranchTag name={r.branch?.name} code={r.branch?.code} />
                    </td>
                    <td className="px-4 py-3 text-right">{r.billCount}</td>
                    <td className="px-4 py-3 text-right tabular-nums font-medium">{formatInr(r.grandTotal)}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        className="text-xs font-semibold text-emerald-800 underline"
                        onClick={() => patchSearch({ branchId: r.branchId })}
                      >
                        Filter
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </MfgResponsiveTable>
        </MfgCard>
      ) : null}

      <MfgCard className="overflow-hidden p-0">
        <MfgResponsiveTable>
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-emerald-50 border-b text-left text-xs uppercase text-emerald-800">
                <th className="px-4 py-3">Bill</th>
                <th className="px-4 py-3">Date</th>
                {showBranchColumn ? <th className="px-4 py-3">Branch</th> : null}
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Pay</th>
                <th className="px-4 py-3">UTR / ref</th>
                <th className="px-4 py-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {bills.length === 0 ? (
                <tr>
                  <td
                    colSpan={showBranchColumn ? 7 : 6}
                    className="px-4 py-10 text-center text-stone-500 text-sm"
                  >
                    No bills match this filter.
                  </td>
                </tr>
              ) : (
                bills.map((b) => {
                  const upi = primaryRetailUpiPayment(b.payments);
                  const ref = formatRetailPaymentRef(upi);
                  return (
                    <tr key={b.id} className="border-b border-stone-100">
                      <td className="px-4 py-3 font-mono font-medium">{b.billNo}</td>
                      <td className="px-4 py-3">{b.billDate}</td>
                      {showBranchColumn ? (
                        <td className="px-4 py-3 align-top">
                          <RetailBranchTag name={b.branch?.name} code={b.branch?.code} />
                        </td>
                      ) : null}
                      <td className="px-4 py-3">{b.customerName ?? '—'}</td>
                      <td className="px-4 py-3 align-top">
                        <RetailBillPayCell
                          paymentLabel={b.paymentLabel}
                          paymentMode={b.paymentMode}
                          payments={b.payments}
                        />
                      </td>
                      <td className="px-4 py-3 align-top font-mono text-xs text-stone-700">
                        {ref ? (
                          <span className="break-all" title="Razorpay / UPI reference">
                            {ref}
                          </span>
                        ) : (
                          <span className="text-stone-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">{formatInr(b.grandTotal)}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </MfgResponsiveTable>
      </MfgCard>

      <div className="flex flex-wrap gap-2">
        {PAY_FILTERS.filter((f) => f.id !== 'all').map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setPayFilter(f.id)}
            className={cn(
              'rounded-full px-3 py-1.5 text-xs font-semibold border transition-colors',
              payFilter === f.id
                ? 'bg-emerald-800 text-white border-emerald-800'
                : 'bg-white text-stone-600 border-stone-200 hover:border-emerald-300',
            )}
          >
            {f.label}
          </button>
        ))}
      </div>
    </div>
  );
}
