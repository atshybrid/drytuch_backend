'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, Tag } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { formatInr } from '@/lib/utils';
import { cn } from '@/lib/utils';
import {
  MfgBtn,
  MfgCard,
  MfgField,
  MfgInput,
  MfgLoadingPanel,
  MfgResponsiveTable,
  MfgSelect,
} from '@/components/manufacturing/manufacturing-ui';

function istToday() {
  const d = new Date();
  const ist = new Date(d.getTime() + 5.5 * 3600000);
  return ist.toISOString().slice(0, 10);
}

function monthStart() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

function downloadCsv(csv: string, filename: string) {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

type View = 'branch' | 'employee' | 'customer' | 'lines' | 'codes';

type DiscountReport = {
  period?: { from: string; to: string };
  summary?: { billCount: number; discountTotal: number; grossBeforeDiscount: number };
  byBranch?: Array<{
    key: string;
    label: string;
    billCount: number;
    discountTotal: number;
    grossBefore: number;
    avgDiscountPct: number;
    branch?: { name?: string; code?: string } | null;
  }>;
  byEmployee?: Array<{
    key: string;
    label: string;
    employeeId?: string | null;
    employeeCode?: string | null;
    billCount: number;
    discountTotal: number;
    avgDiscountPct: number;
  }>;
  byCustomer?: Array<{
    key: string;
    label: string;
    billCount: number;
    discountTotal: number;
    avgDiscountPct: number;
  }>;
  lines?: Array<{
    billNo: string;
    billDate: string;
    branch?: { name?: string } | null;
    soldByName?: string | null;
    customerName: string;
    discountCode?: string | null;
    discountPercent?: number | null;
    discountTotal: number;
    grossBeforeDiscount: number;
    netTotal: number;
  }>;
  codesIssued?: Array<{
    code: string;
    discountPercent: number;
    customerName?: string | null;
    customerMobile?: string | null;
    useCount: number;
    maxUses: number;
    createdAt: string;
    notes?: string | null;
  }>;
};

type BranchDiscountRow = NonNullable<DiscountReport['byBranch']>[number];
type EmployeeDiscountRow = NonNullable<DiscountReport['byEmployee']>[number];

const VIEWS: { id: View; label: string }[] = [
  { id: 'branch', label: 'By branch' },
  { id: 'employee', label: 'By employee' },
  { id: 'customer', label: 'By customer' },
  { id: 'lines', label: 'Bill list' },
  { id: 'codes', label: 'Codes issued' },
];

export function DiscountReportDesk({
  branchId: fixedBranchId,
  branchOptions,
  employeeOptions,
  title = 'Discount report',
  subtitle = 'Retail coupon / owner codes applied on branch POS bills',
}: {
  branchId?: string;
  branchOptions?: { id: string; name: string; code?: string }[];
  employeeOptions?: { id: string; fullName: string; employeeCode?: string }[];
  title?: string;
  subtitle?: string;
}) {
  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(istToday());
  const [branchId, setBranchId] = useState(fixedBranchId ?? '');
  const [employeeId, setEmployeeId] = useState('');
  const [view, setView] = useState<View>('branch');

  const effectiveBranch = fixedBranchId ?? (branchId || undefined);

  const reportQ = useQuery({
    queryKey: ['mfg-discount-report', from, to, effectiveBranch, employeeId],
    queryFn: () =>
      manufacturingApi.retailBranchDiscountReport({
        from,
        to,
        branchId: effectiveBranch,
        employeeId: employeeId || undefined,
      }),
  });

  const data = reportQ.data as DiscountReport | undefined;

  const aggRows = useMemo(() => {
    if (!data) return [];
    if (view === 'branch') return data.byBranch ?? [];
    if (view === 'employee') return data.byEmployee ?? [];
    if (view === 'customer') return data.byCustomer ?? [];
    return [];
  }, [data, view]);

  if (reportQ.isLoading && !data) return <MfgLoadingPanel label="Loading discount report…" />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-stone-900 flex items-center gap-2">
            <Tag className="h-5 w-5 text-amber-700" />
            {title}
          </h1>
          <p className="text-sm text-stone-500 mt-1">{subtitle}</p>
          {data?.period ? (
            <p className="text-xs text-stone-400 mt-0.5">
              Period {data.period.from} → {data.period.to}
            </p>
          ) : null}
        </div>
        <MfgBtn
          variant="secondary"
          onClick={async () => {
            try {
              const res = await manufacturingApi.exportRetailBranchDiscountCsv({
                from,
                to,
                branchId: effectiveBranch,
                employeeId: employeeId || undefined,
              });
              if (res.csv) downloadCsv(res.csv, res.filename ?? 'discounts.csv');
              else toast.error('Export failed');
            } catch {
              toast.error('Export failed');
            }
          }}
        >
          <Download className="h-4 w-4 mr-1" /> CSV
        </MfgBtn>
      </div>

      <MfgCard className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 items-end">
        <MfgField label="From">
          <MfgInput type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </MfgField>
        <MfgField label="To">
          <MfgInput type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </MfgField>
        {!fixedBranchId ? (
          <MfgField label="Branch">
            <MfgSelect value={branchId} onChange={(e) => setBranchId(e.target.value)}>
              <option value="">All branches</option>
              {(branchOptions ?? []).map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}{b.code ? ` (${b.code})` : ''}
                </option>
              ))}
            </MfgSelect>
          </MfgField>
        ) : null}
        <MfgField label="Employee">
          <MfgSelect value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
            <option value="">All staff</option>
            {(employeeOptions ?? []).map((e) => (
              <option key={e.id} value={e.id}>
                {e.fullName}{e.employeeCode ? ` · ${e.employeeCode}` : ''}
              </option>
            ))}
          </MfgSelect>
        </MfgField>
        <MfgBtn variant="ghost" onClick={() => reportQ.refetch()}>Refresh</MfgBtn>
      </MfgCard>

      <div className="grid gap-3 sm:grid-cols-3">
        <MfgCard padding="sm">
          <p className="text-2xs uppercase text-stone-500">Discounted bills</p>
          <p className="text-2xl font-bold tabular-nums">{data?.summary?.billCount ?? 0}</p>
        </MfgCard>
        <MfgCard padding="sm">
          <p className="text-2xs uppercase text-stone-500">Total discount given</p>
          <p className="text-2xl font-bold tabular-nums text-amber-900">
            {formatInr(data?.summary?.discountTotal ?? 0)}
          </p>
        </MfgCard>
        <MfgCard padding="sm">
          <p className="text-2xs uppercase text-stone-500">Sales before discount</p>
          <p className="text-2xl font-bold tabular-nums">{formatInr(data?.summary?.grossBeforeDiscount ?? 0)}</p>
        </MfgCard>
      </div>

      <div className="flex flex-wrap gap-2">
        {VIEWS.map((v) => (
          <button
            key={v.id}
            type="button"
            onClick={() => setView(v.id)}
            className={cn(
              'rounded-full px-3 py-1.5 text-sm font-semibold border transition',
              view === v.id
                ? 'bg-amber-800 text-white border-amber-800'
                : 'bg-white border-stone-200 text-stone-700 hover:bg-stone-50',
            )}
          >
            {v.label}
          </button>
        ))}
      </div>

      {(view === 'branch' || view === 'employee' || view === 'customer') && (
        <MfgCard className="overflow-hidden p-0">
          <MfgResponsiveTable>
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-amber-50 border-b text-left text-xs uppercase text-amber-950">
                  <th className="px-4 py-3">
                    {view === 'branch' ? 'Branch' : view === 'employee' ? 'Employee' : 'Customer'}
                  </th>
                  <th className="px-4 py-3 text-right">Bills</th>
                  <th className="px-4 py-3 text-right">Discount</th>
                  <th className="px-4 py-3 text-right">Avg %</th>
                </tr>
              </thead>
              <tbody>
                {aggRows.map((r) => (
                  <tr key={r.key} className="border-b border-stone-100">
                    <td className="px-4 py-3 font-medium">
                      {view === 'branch'
                        ? ((r as BranchDiscountRow).branch?.name ?? r.label)
                        : r.label}
                      {view === 'employee' && (r as EmployeeDiscountRow).employeeCode ? (
                        <span className="text-2xs text-stone-500 ml-1 font-mono">
                          {(r as EmployeeDiscountRow).employeeCode}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{r.billCount}</td>
                    <td className="px-4 py-3 text-right tabular-nums font-semibold text-amber-900">
                      {formatInr(r.discountTotal)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{r.avgDiscountPct}%</td>
                  </tr>
                ))}
                {!aggRows.length ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-stone-500">
                      No discounted retail bills in this period.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </MfgResponsiveTable>
        </MfgCard>
      )}

      {view === 'lines' && (
        <MfgCard className="overflow-hidden p-0">
          <MfgResponsiveTable>
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-amber-50 border-b text-left text-xs uppercase text-amber-950">
                  <th className="px-3 py-2">Bill</th>
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Branch</th>
                  <th className="px-3 py-2">Staff</th>
                  <th className="px-3 py-2">Customer</th>
                  <th className="px-3 py-2">Code</th>
                  <th className="px-3 py-2 text-right">Disc.</th>
                  <th className="px-3 py-2 text-right">Net</th>
                </tr>
              </thead>
              <tbody>
                {(data?.lines ?? []).map((l, i) => (
                  <tr key={i} className="border-b border-stone-100">
                    <td className="px-3 py-2 font-mono text-xs">{l.billNo}</td>
                    <td className="px-3 py-2">{l.billDate}</td>
                    <td className="px-3 py-2">{l.branch?.name ?? '—'}</td>
                    <td className="px-3 py-2">{l.soldByName ?? '—'}</td>
                    <td className="px-3 py-2">{l.customerName}</td>
                    <td className="px-3 py-2 font-mono text-xs">{l.discountCode ?? '—'}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-amber-900">
                      {formatInr(l.discountTotal)}
                      {l.discountPercent != null ? (
                        <span className="text-2xs text-stone-500 block">{l.discountPercent}%</span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums font-medium">{formatInr(l.netTotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </MfgResponsiveTable>
        </MfgCard>
      )}

      {view === 'codes' && (
        <MfgCard className="overflow-hidden p-0">
          <p className="px-4 py-2 text-xs text-stone-500 border-b bg-stone-50">
            Owner-generated codes created in this period (may be unused or partially used).
          </p>
          <MfgResponsiveTable>
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-stone-50 border-b text-left text-xs uppercase text-stone-600">
                  <th className="px-3 py-2">Code</th>
                  <th className="px-3 py-2">%</th>
                  <th className="px-3 py-2">Customer</th>
                  <th className="px-3 py-2">Uses</th>
                  <th className="px-3 py-2">Created</th>
                </tr>
              </thead>
              <tbody>
                {(data?.codesIssued ?? []).map((c) => (
                  <tr key={c.code + c.createdAt} className="border-b border-stone-100">
                    <td className="px-3 py-2 font-mono font-semibold">{c.code}</td>
                    <td className="px-3 py-2">{c.discountPercent}%</td>
                    <td className="px-3 py-2">
                      {c.customerName ?? c.customerMobile ?? '—'}
                    </td>
                    <td className="px-3 py-2 tabular-nums">{c.useCount}/{c.maxUses}</td>
                    <td className="px-3 py-2 text-xs">{c.createdAt.slice(0, 10)}</td>
                  </tr>
                ))}
                {!data?.codesIssued?.length ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-stone-500">No codes issued in period.</td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </MfgResponsiveTable>
        </MfgCard>
      )}
    </div>
  );
}
