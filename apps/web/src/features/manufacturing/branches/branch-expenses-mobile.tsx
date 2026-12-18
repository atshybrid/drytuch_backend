'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Banknote, Calendar, Download, Plus, Receipt, Search } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { formatInr } from '@/lib/utils';
import { cn } from '@/lib/utils';
import { MfgLoadingPanel } from '@/components/manufacturing/manufacturing-ui';
import {
  BranchExpenseFormMobile,
  expenseReceiptHref,
} from '@/features/manufacturing/branches/branch-expense-form-mobile';
import { BranchExpenseReceiptGallery } from '@/features/manufacturing/branches/branch-expense-receipt-gallery';
import { openBranchExpensesReportPdf } from '@/features/manufacturing/branches/branch-expenses-report-export.util';

export type BranchExpenseRow = {
  id: string;
  expenseNo: string;
  expenseDate: string;
  categoryLabel: string;
  amount: number;
  vendorName?: string | null;
  description?: string | null;
  paidVia?: string | null;
  approvalStatus?: string;
  receiptUrl?: string | null;
  receiptFileName?: string | null;
};

const STATUS_TABS = ['ALL', 'PENDING', 'APPROVED', 'REJECTED'] as const;
type StatusTab = (typeof STATUS_TABS)[number];

const STATUS_STYLE: Record<string, { bg: string; text: string; label: string }> = {
  PENDING_APPROVAL: { bg: 'bg-amber-100', text: 'text-amber-800', label: 'Pending' },
  APPROVED: { bg: 'bg-emerald-100', text: 'text-emerald-800', label: 'Approved' },
  REJECTED: { bg: 'bg-rose-100', text: 'text-rose-800', label: 'Rejected' },
};

function istToday() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

function istMonthStart() {
  const t = istToday();
  return `${t.slice(0, 7)}-01`;
}

function istLastMonth(): { from: string; to: string } {
  const fromThis = istMonthStart();
  const d = new Date(`${fromThis}T12:00:00+05:30`);
  d.setDate(d.getDate() - 1);
  const to = d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  return { from: `${to.slice(0, 7)}-01`, to };
}

export function BranchExpensesMobile({
  branchId,
  canManage,
}: {
  branchId: string;
  canManage: boolean;
}) {
  const [from, setFrom] = useState(istMonthStart());
  const [to, setTo] = useState(istToday());
  const [tab, setTab] = useState<StatusTab>('ALL');
  const [showForm, setShowForm] = useState(false);
  const [listSearch, setListSearch] = useState('');

  const expQ = useQuery({
    queryKey: ['mfg-branch-expenses', branchId, from, to],
    queryFn: () => manufacturingApi.branchExpenses(branchId, { from, to }),
  });

  const branchQ = useQuery({
    queryKey: ['mfg-retail-branch', branchId],
    queryFn: () => manufacturingApi.getRetailBranch(branchId),
  });
  const branch = branchQ.data?.branch as { name?: string; code?: string } | undefined;

  const summary = expQ.data?.summary;
  const approved = (expQ.data?.expenses ?? []) as BranchExpenseRow[];
  const pending = (expQ.data?.pendingExpenses ?? []) as BranchExpenseRow[];
  const rejected = ((expQ.data as { rejectedExpenses?: BranchExpenseRow[] })?.rejectedExpenses ?? []) as BranchExpenseRow[];

  const all = useMemo(() => {
    const merged = [...pending, ...approved, ...rejected];
    return merged.sort((a, b) => b.expenseDate.localeCompare(a.expenseDate));
  }, [pending, approved, rejected]);

  const filtered = useMemo(() => {
    let rows =
      tab === 'ALL'
        ? all
        : tab === 'PENDING'
          ? pending
          : tab === 'APPROVED'
            ? approved
            : rejected;
    const q = listSearch.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((e) => {
      const hay = [
        e.expenseNo,
        e.vendorName,
        e.description,
        e.categoryLabel,
        e.paidVia,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [tab, all, pending, approved, rejected, listSearch]);

  const exportRows = useMemo(
    () =>
      all.map((e) => ({
        id: e.id,
        expenseNo: e.expenseNo,
        expenseDate: e.expenseDate,
        categoryLabel: e.categoryLabel,
        amount: e.amount,
        vendorName: e.vendorName,
        description: e.description,
        paidVia: e.paidVia,
        approvalStatus: e.approvalStatus,
        receiptUrl: e.receiptUrl,
        receiptFileName: e.receiptFileName,
      })),
    [all],
  );

  const downloadReportPdf = () => {
    const ok = openBranchExpensesReportPdf({
      branchName: String(branch?.name ?? 'Branch'),
      branchCode: String(branch?.code ?? ''),
      from,
      to,
      summary: {
        approvedTotal: summary?.approvedTotal,
        pendingTotal: summary?.pendingTotal,
        approvedCount: summary?.approvedCount,
        pendingCount: summary?.pendingCount,
      },
      rows: exportRows,
    });
    if (!ok) toast.error('Allow pop-ups to download PDF');
    else toast.success('Print → Save as PDF');
  };

  if (expQ.isLoading) return <MfgLoadingPanel label="Loading expenses…" />;

  return (
    <>
      <div className="flex flex-col gap-4 pb-24">
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-stone-200">
            <p className="text-2xs font-bold uppercase tracking-wide text-stone-500">Approved</p>
            <p className="text-2xl font-bold tabular-nums text-emerald-900 mt-1">
              {formatInr(summary?.approvedTotal ?? 0)}
            </p>
            <p className="text-2xs text-stone-500">{summary?.approvedCount ?? 0} entries</p>
          </div>
          <div className="rounded-2xl bg-amber-50 p-4 shadow-sm ring-1 ring-amber-200">
            <p className="text-2xs font-bold uppercase tracking-wide text-amber-700">Pending</p>
            <p className="text-2xl font-bold tabular-nums text-amber-900 mt-1">
              {formatInr(summary?.pendingTotal ?? 0)}
            </p>
            <p className="text-2xs text-amber-700/80">{summary?.pendingCount ?? 0} awaiting HQ</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { label: 'This month', apply: () => ({ from: istMonthStart(), to: istToday() }) },
              { label: 'Last month', apply: () => istLastMonth() },
            ] as const
          ).map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => {
                const r = p.apply();
                setFrom(r.from);
                setTo(r.to);
              }}
              className="rounded-full bg-white px-3 py-1.5 text-xs font-bold text-stone-700 ring-1 ring-stone-200"
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex gap-2">
          <label className="flex-1">
            <span className="text-2xs text-stone-500">From</span>
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="mt-0.5 w-full rounded-xl border-0 bg-white px-3 py-2 text-sm shadow-sm ring-1 ring-stone-200"
            />
          </label>
          <label className="flex-1">
            <span className="text-2xs text-stone-500">To</span>
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="mt-0.5 w-full rounded-xl border-0 bg-white px-3 py-2 text-sm shadow-sm ring-1 ring-stone-200"
            />
          </label>
        </div>

        <button
          type="button"
          onClick={downloadReportPdf}
          disabled={!exportRows.length}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 py-3 text-sm font-bold text-white disabled:opacity-50"
        >
          <Download size={18} />
          Download expense report (PDF)
        </button>

        <div className="relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
          <input
            type="search"
            value={listSearch}
            onChange={(e) => setListSearch(e.target.value)}
            placeholder="Search expense, vendor, category…"
            className="w-full rounded-xl border-0 bg-white py-2.5 pl-9 pr-3 text-sm shadow-sm ring-1 ring-stone-200"
          />
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-0.5">
          {STATUS_TABS.map((s) => {
            const count =
              s === 'ALL'
                ? all.length
                : s === 'PENDING'
                  ? pending.length
                  : s === 'APPROVED'
                    ? approved.length
                    : rejected.length;
            return (
              <button
                key={s}
                type="button"
                onClick={() => setTab(s)}
                className={cn(
                  'shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold uppercase tracking-wide',
                  tab === s ? 'bg-emerald-800 text-white' : 'bg-white text-stone-600 ring-1 ring-stone-200',
                )}
              >
                {s} {count > 0 ? `(${count})` : ''}
              </button>
            );
          })}
        </div>

        {!filtered.length ? (
          <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-10 text-center">
            <Receipt size={32} className="mx-auto text-stone-400 mb-2" />
            <p className="text-sm text-stone-600">No expenses in this period ({from} → {to})</p>
            <p className="text-xs text-stone-500 mt-2">Month start often shows ₹0 — tap Last month or change From date.</p>
            {canManage && (
              <p className="text-xs text-stone-500 mt-1">Tap + to add rent, fuel, petty cash…</p>
            )}
          </div>
        ) : (
          <ul className="space-y-2.5">
            {filtered.map((e) => {
              const status = STATUS_STYLE[e.approvalStatus ?? 'PENDING_APPROVAL'] ?? STATUS_STYLE.PENDING_APPROVAL;
              const receiptHref = expenseReceiptHref(e.receiptUrl);
              const isImage = e.receiptUrl?.match(/\.(jpe?g|png|webp|gif)$/i);
              return (
                <li key={e.id} className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-stone-100">
                  <div className="flex items-start gap-3">
                    {receiptHref && isImage ? (
                      <a
                        href={receiptHref}
                        target="_blank"
                        rel="noreferrer"
                        className="shrink-0 h-14 w-14 rounded-xl overflow-hidden ring-1 ring-stone-200"
                      >
                        <img src={receiptHref} alt="" className="h-full w-full object-cover" />
                      </a>
                    ) : (
                      <div className="shrink-0 flex h-14 w-14 items-center justify-center rounded-xl bg-stone-100 text-stone-400">
                        {receiptHref ? <ImageIcon size={22} /> : <Banknote size={22} />}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xl font-bold tabular-nums text-stone-900">{formatInr(e.amount)}</p>
                          <p className="text-sm font-medium text-stone-700 truncate">{e.categoryLabel}</p>
                        </div>
                        <span className={cn('shrink-0 rounded-full px-2.5 py-0.5 text-2xs font-bold uppercase', status.bg, status.text)}>
                          {status.label}
                        </span>
                      </div>
                      <p className="text-xs text-stone-500 mt-1 truncate">
                        {e.vendorName || e.description || '—'}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-2xs text-stone-500">
                        <span className="flex items-center gap-1">
                          <Calendar size={12} />
                          {new Date(e.expenseDate).toLocaleDateString('en-IN')}
                        </span>
                        <span className="font-mono">{e.expenseNo}</span>
                        {e.paidVia ? <span>{e.paidVia}</span> : null}
                        {receiptHref && !isImage ? (
                          <a href={receiptHref} target="_blank" rel="noreferrer" className="text-emerald-700 font-semibold underline">
                            View bill
                          </a>
                        ) : receiptHref ? (
                          <a href={receiptHref} target="_blank" rel="noreferrer" className="text-emerald-700 font-semibold underline">
                            Open photo
                          </a>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="mt-6">
        <BranchExpenseReceiptGallery rows={exportRows} />
      </div>

      {canManage && (
        <button
          type="button"
          onClick={() => setShowForm(true)}
          className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))] right-4 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-700 text-white shadow-lg shadow-emerald-900/30 active:scale-95"
          aria-label="Add expense"
        >
          <Plus size={26} strokeWidth={2.5} />
        </button>
      )}

      {showForm && (
        <BranchExpenseFormMobile
          branchId={branchId}
          onClose={() => setShowForm(false)}
          onSaved={() => expQ.refetch()}
        />
      )}
    </>
  );
}
