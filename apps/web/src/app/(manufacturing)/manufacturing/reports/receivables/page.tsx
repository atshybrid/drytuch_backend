'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Calendar, Download, IndianRupee, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { cn, formatInr } from '@/lib/utils';
import {
  MfgBtn,
  MfgCard,
  MfgField,
  MfgInput,
  MfgPageHeader,
  MfgSelect,
  MfgResponsiveTable,
  MfgStatusChip,
} from '@/components/manufacturing/manufacturing-ui';

type ReceivableRow = {
  billId: string;
  billNo: string;
  billDate?: string;
  dueDate?: string | null;
  daysLeft?: number | null;
  daysUntilDue?: number | null;
  isOverdue?: boolean;
  customerName?: string;
  partnerId?: string | null;
  state?: string | null;
  district?: string | null;
  pincode?: string | null;
  routeCode?: string | null;
  routeName?: string | null;
  grandTotal: number;
  amountPaid: number;
  balanceDue: number;
  paymentStatus?: string;
  status?: string;
};

type BucketId = '' | 'today' | 'tomorrow' | 'week' | 'overdue';

const BUCKETS: { id: BucketId; label: string }[] = [
  { id: '', label: 'All' },
  { id: 'today', label: 'Due today' },
  { id: 'tomorrow', label: 'Due tomorrow' },
  { id: 'week', label: 'This week' },
  { id: 'overdue', label: 'Overdue' },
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

function formatDate(d?: string | null) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function daysLeftLabel(days: number | null | undefined, isOverdue?: boolean) {
  if (days == null) return '—';
  if (days < 0 || isOverdue) return `${Math.abs(days)}d overdue`;
  if (days === 0) return 'Due today';
  if (days === 1) return '1 day left';
  return `${days} days left`;
}

export default function DueReceivablesReportPage() {
  const [dueFrom, setDueFrom] = useState('');
  const [dueTo, setDueTo] = useState('');
  const [bucket, setBucket] = useState<BucketId>('');
  const [state, setState] = useState('');
  const [district, setDistrict] = useState('');
  const [pincode, setPincode] = useState('');
  const [routeCode, setRouteCode] = useState('');
  const [partnerId, setPartnerId] = useState('');
  const [exporting, setExporting] = useState(false);

  const queryParams = useMemo(
    () => ({
      dueFrom: dueFrom || undefined,
      dueTo: dueTo || undefined,
      bucket: bucket || undefined,
      state: state || undefined,
      district: district || undefined,
      pincode: pincode || undefined,
      routeCode: routeCode || undefined,
      partnerId: partnerId || undefined,
    }),
    [dueFrom, dueTo, bucket, state, district, pincode, routeCode, partnerId],
  );

  const reportQ = useQuery({
    queryKey: ['mfg-receivables-report', queryParams],
    queryFn: () => manufacturingApi.dueReceivablesReport(queryParams),
  });

  const rows = (reportQ.data?.rows ?? []) as ReceivableRow[];
  const summary = (reportQ.data?.summary ?? {}) as Record<string, unknown>;
  const filterOptions = (reportQ.data?.filterOptions ?? {}) as {
    states?: string[];
    districts?: string[];
    pincodes?: string[];
    routes?: Array<{ code: string; name?: string | null }>;
    partners?: Array<{ id: string; name?: string | null; code?: string | null }>;
  };

  const dueToday = (summary.dueToday ?? {}) as { bills?: number; amount?: number };
  const dueTomorrow = (summary.dueTomorrow ?? {}) as { bills?: number; amount?: number };
  const overdue = (summary.overdue ?? {}) as { bills?: number; amount?: number };
  const next7Days = (summary.next7Days ?? {}) as { bills?: number; amount?: number };

  const kpiCards = [
    {
      label: 'Due today',
      bills: dueToday.bills ?? 0,
      amount: dueToday.amount ?? 0,
      icon: Calendar,
      accent: 'amber',
      bucket: 'today' as BucketId,
    },
    {
      label: 'Due tomorrow',
      bills: dueTomorrow.bills ?? 0,
      amount: dueTomorrow.amount ?? 0,
      icon: Calendar,
      accent: 'stone',
      bucket: 'tomorrow' as BucketId,
    },
    {
      label: 'This week',
      bills: next7Days.bills ?? 0,
      amount: next7Days.amount ?? 0,
      icon: Wallet,
      accent: 'emerald',
      bucket: 'week' as BucketId,
    },
    {
      label: 'Overdue',
      bills: overdue.bills ?? 0,
      amount: overdue.amount ?? 0,
      icon: AlertTriangle,
      accent: 'red',
      bucket: 'overdue' as BucketId,
    },
  ];

  const exportCsv = async () => {
    setExporting(true);
    try {
      const data = await manufacturingApi.exportDueReceivablesCsv(queryParams);
      if (data.csv) {
        downloadCsv(data.csv, data.filename ?? 'due-receivables.csv');
        toast.success('Receivables exported');
      }
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Export failed');
    } finally {
      setExporting(false);
    }
  };

  const clearFilters = () => {
    setDueFrom('');
    setDueTo('');
    setBucket('');
    setState('');
    setDistrict('');
    setPincode('');
    setRouteCode('');
    setPartnerId('');
  };

  return (
    <div className="space-y-4">
      <MfgPageHeader
        eyebrow="Finance"
        title="Due receivables"
        subtitle="Aging · territory filters · CSV export"
        breadcrumb={[
          { label: 'Reports', href: '/manufacturing/reports' },
          { label: 'Receivables' },
        ]}
        action={
          <div className="flex flex-wrap gap-2">
            <MfgBtn size="sm" variant="secondary" onClick={exportCsv} disabled={exporting || !rows.length}>
              <Download size={14} /> Export CSV
            </MfgBtn>
            <Link href="/manufacturing/ledger">
              <MfgBtn size="sm" variant="secondary">Partner ledger</MfgBtn>
            </Link>
          </div>
        }
      />

      <MfgCard padding="sm" className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">
          <MfgField label="Due from">
            <MfgInput type="date" value={dueFrom} onChange={(e) => setDueFrom(e.target.value)} />
          </MfgField>
          <MfgField label="Due to">
            <MfgInput type="date" value={dueTo} onChange={(e) => setDueTo(e.target.value)} />
          </MfgField>
          <MfgField label="Aging bucket">
            <MfgSelect value={bucket} onChange={(e) => setBucket(e.target.value as BucketId)}>
              {BUCKETS.map((b) => (
                <option key={b.id || 'all'} value={b.id}>{b.label}</option>
              ))}
            </MfgSelect>
          </MfgField>
          <MfgField label="State">
            <MfgSelect value={state} onChange={(e) => setState(e.target.value)}>
              <option value="">All states</option>
              {(filterOptions.states ?? []).map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </MfgSelect>
          </MfgField>
          <MfgField label="District">
            <MfgSelect value={district} onChange={(e) => setDistrict(e.target.value)}>
              <option value="">All districts</option>
              {(filterOptions.districts ?? []).map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </MfgSelect>
          </MfgField>
          <MfgField label="Pincode">
            <MfgInput
              value={pincode}
              onChange={(e) => setPincode(e.target.value)}
              placeholder="Starts with…"
            />
          </MfgField>
          <MfgField label="Route">
            <MfgSelect value={routeCode} onChange={(e) => setRouteCode(e.target.value)}>
              <option value="">All routes</option>
              {(filterOptions.routes ?? []).map((r) => (
                <option key={r.code} value={r.code}>
                  {r.code}{r.name ? ` — ${r.name}` : ''}
                </option>
              ))}
            </MfgSelect>
          </MfgField>
          <MfgField label="Partner">
            <MfgSelect value={partnerId} onChange={(e) => setPartnerId(e.target.value)}>
              <option value="">All partners</option>
              {(filterOptions.partners ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code ? `${p.code} — ` : ''}{p.name ?? 'Partner'}
                </option>
              ))}
            </MfgSelect>
          </MfgField>
          <div className="flex items-end">
            <MfgBtn size="sm" variant="secondary" className="w-full" onClick={clearFilters}>
              Clear filters
            </MfgBtn>
          </div>
        </div>

        <div className="grid gap-2 grid-cols-2 lg:grid-cols-4 border-t border-stone-100 pt-4">
          {kpiCards.map((k) => {
            const Icon = k.icon;
            const active = bucket === k.bucket;
            return (
              <button
                key={k.label}
                type="button"
                onClick={() => setBucket(active ? '' : k.bucket)}
                className={cn(
                  'rounded-xl border p-3 text-left transition-colors',
                  k.accent === 'amber' && 'border-amber-200 bg-amber-50/50',
                  k.accent === 'emerald' && 'border-emerald-200 bg-emerald-50/50',
                  k.accent === 'red' && 'border-red-200 bg-red-50/40',
                  k.accent === 'stone' && 'border-stone-200 bg-stone-50/50',
                  active && 'ring-2 ring-emerald-600 ring-offset-1',
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-2xs font-medium text-stone-500">{k.label}</p>
                    <p className="text-lg font-bold tabular-nums text-stone-900 mt-0.5">
                      {formatInr(k.amount)}
                    </p>
                    <p className="text-2xs text-stone-400">{k.bills} bill(s)</p>
                  </div>
                  <Icon size={18} className="text-stone-400 shrink-0" aria-hidden />
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-stone-200 bg-stone-50/60 px-3 py-2 text-sm">
          <IndianRupee size={16} className="text-emerald-700 shrink-0" aria-hidden />
          <span className="text-stone-600">
            <strong className="text-stone-900 tabular-nums">{rows.length}</strong> open bill(s)
          </span>
          <span className="text-stone-400">·</span>
          <span className="font-semibold tabular-nums text-emerald-900">
            {formatInr(Number(summary.totalDue ?? 0))} total due
          </span>
        </div>
      </MfgCard>

      <MfgCard padding="sm" className="space-y-3">
        <div>
          <p className="text-sm font-semibold text-stone-900">Open receivables</p>
          <p className="text-xs text-stone-500">Sorted by due date · click bucket cards to filter</p>
        </div>

        {reportQ.isLoading ? (
          <p className="text-sm text-stone-500 py-8 text-center">Loading report…</p>
        ) : rows.length === 0 ? (
          <p className="text-sm text-stone-500 py-8 text-center">No receivables match these filters.</p>
        ) : (
          <MfgResponsiveTable>
            <table className="w-full min-w-[980px] text-sm border-collapse">
              <thead className="sticky top-0 z-10 bg-stone-50/95 backdrop-blur-sm text-xs font-semibold uppercase tracking-wide text-stone-500">
                <tr>
                  <th className="py-2.5 px-3 text-left">Bill</th>
                  <th className="py-2.5 px-3 text-left">Customer</th>
                  <th className="py-2.5 px-3 text-left">State</th>
                  <th className="py-2.5 px-3 text-left">District</th>
                  <th className="py-2.5 px-3 text-left">Route</th>
                  <th className="py-2.5 px-3 text-left">Due date</th>
                  <th className="py-2.5 px-3 text-left">Days left</th>
                  <th className="py-2.5 px-3 text-right">Total</th>
                  <th className="py-2.5 px-3 text-right">Paid</th>
                  <th className="py-2.5 px-3 text-right">Balance</th>
                  <th className="py-2.5 px-3 text-left">Payment</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const days = r.daysLeft ?? r.daysUntilDue;
                  return (
                    <tr
                      key={r.billId}
                      className={cn(
                        'border-t border-stone-100 hover:bg-stone-50/60 transition-colors',
                        r.isOverdue && 'bg-red-50/30',
                      )}
                    >
                      <td className="py-2.5 px-3">
                        <span className="font-mono text-xs font-bold text-emerald-900">{r.billNo}</span>
                        {r.partnerId ? (
                          <Link
                            href={`/manufacturing/ledger?partner=${encodeURIComponent(r.partnerId)}`}
                            className="block text-2xs text-stone-400 underline mt-0.5"
                          >
                            Ledger
                          </Link>
                        ) : null}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-stone-800 max-w-[140px] truncate" title={r.customerName ?? ''}>
                        {r.customerName ?? '—'}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-stone-600">{r.state ?? '—'}</td>
                      <td className="py-2.5 px-3 text-xs text-stone-600">{r.district ?? '—'}</td>
                      <td className="py-2.5 px-3 text-xs font-mono text-stone-600">
                        {r.routeCode ?? '—'}
                      </td>
                      <td className="py-2.5 px-3 text-xs whitespace-nowrap text-stone-600">
                        {formatDate(r.dueDate)}
                      </td>
                      <td className="py-2.5 px-3 text-xs">
                        <span
                          className={cn(
                            'font-medium',
                            r.isOverdue ? 'text-red-700' : days === 0 ? 'text-amber-800' : 'text-stone-700',
                          )}
                        >
                          {daysLeftLabel(days, r.isOverdue)}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums">{formatInr(r.grandTotal)}</td>
                      <td className="py-2.5 px-3 text-right tabular-nums text-stone-600">
                        {formatInr(r.amountPaid)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold tabular-nums text-amber-900">
                        {formatInr(r.balanceDue)}
                      </td>
                      <td className="py-2.5 px-3">
                        <MfgStatusChip status={r.paymentStatus ?? r.status ?? 'OPEN'} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-stone-200 bg-stone-50 font-semibold text-xs">
                  <td colSpan={7} className="py-2.5 px-3 text-stone-500">
                    Totals ({rows.length} rows)
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums">
                    {formatInr(rows.reduce((s, r) => s + r.grandTotal, 0))}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums">
                    {formatInr(rows.reduce((s, r) => s + r.amountPaid, 0))}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-emerald-900">
                    {formatInr(rows.reduce((s, r) => s + r.balanceDue, 0))}
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </MfgResponsiveTable>
        )}
      </MfgCard>
    </div>
  );
}
