'use client';

import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Check, Download, Plus, Search, Upload, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import {
  getMfgPermissions,
  mfgCanAccessExpenses,
  mfgCanApproveExpenses,
  mfgCanManageExpenses,
} from '@/lib/mfg-permissions';
import { BranchExpensesMobile } from '@/features/manufacturing/branches/branch-expenses-mobile';
import {
  BranchExpenseReceiptGallery,
} from '@/features/manufacturing/branches/branch-expense-receipt-gallery';
import {
  openBranchExpensesReportPdf,
  type BranchExpenseExportRow,
} from '@/features/manufacturing/branches/branch-expenses-report-export.util';
import { premisesFromProfile } from '@/features/manufacturing/branches/branch-premises';
import { useMobileViewport } from '@/lib/use-mobile-viewport';
import { formatInr } from '@/lib/utils';
import { getApiUrl } from '@/lib/api/config';
import {
  MfgBtn,
  MfgCard,
  MfgField,
  MfgInput,
  MfgLoadingPanel,
  MfgPageHeader,
  MfgResponsiveTable,
  MfgSelect,
  MfgStatusChip,
} from '@/components/manufacturing/manufacturing-ui';

function monthStart() {
  const t = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  return `${t.slice(0, 7)}-01`;
}

function today() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

type ExpenseRow = {
  id: string;
  expenseNo: string;
  expenseDate: string;
  categoryLabel: string;
  amount: number;
  vendorName?: string | null;
  description?: string | null;
  approvalStatus?: string;
  receiptUrl?: string | null;
  receiptFileName?: string | null;
  paidVia?: string | null;
  employee?: { fullName: string; employeeCode: string };
};

function pickCategoryId(
  categories: Array<{ id: string; label?: string; name?: string }>,
  kind: 'rent' | 'advance',
) {
  const hay = kind === 'rent' ? /rent|lease/i : /rent|advance|deposit|security/i;
  return categories.find((c) => hay.test(String(c.label ?? c.name ?? '')))?.id ?? categories[0]?.id;
}

export default function BranchExpensesPage() {
  const { id } = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const prefill = searchParams.get('prefill');
  const qc = useQueryClient();
  const perms = getMfgPermissions();
  const canAccess = mfgCanAccessExpenses(perms);
  const canManage = mfgCanManageExpenses(perms);
  const canApprove = mfgCanApproveExpenses(perms);
  const mobileLayout = useMobileViewport();
  const todayIst = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(today());
  const [listSearch, setListSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptMeta, setReceiptMeta] = useState<{ url: string; fileName: string } | null>(null);
  const [form, setForm] = useState({
    categoryId: '',
    amount: '',
    vendorName: '',
    description: '',
    paidVia: 'CASH',
    employeeId: '',
    expenseDate: todayIst,
  });

  const branchQ = useQuery({
    queryKey: ['mfg-retail-branch', id],
    queryFn: () => manufacturingApi.getRetailBranch(id),
  });

  const catQ = useQuery({
    queryKey: ['mfg-expense-categories'],
    queryFn: () => manufacturingApi.expenseCategories(),
    enabled: canAccess,
  });
  const categories = catQ.data?.categories ?? [];

  const empQ = useQuery({
    queryKey: ['mfg-employees'],
    queryFn: () => manufacturingApi.employees(true),
    enabled: canAccess,
  });
  const employees = (empQ.data?.employees ?? []) as Array<{ id: string; fullName: string; employeeCode: string }>;

  const expQ = useQuery({
    queryKey: ['mfg-branch-expenses', id, from, to],
    queryFn: () => manufacturingApi.branchExpenses(id, { from, to }),
    enabled: canAccess,
  });

  useEffect(() => {
    if (categories.length && !form.categoryId) {
      setForm((f) => ({ ...f, categoryId: categories[0].id }));
    }
  }, [categories, form.categoryId]);

  const prefillDone = useRef(false);

  useEffect(() => {
    if (prefillDone.current || !prefill || !categories.length) return;
    const branchProfile = (branchQ.data?.branch as Record<string, unknown> | undefined)?.branchProfile as
      | Record<string, unknown>
      | undefined;
    if (!branchProfile) return;
    const premises = premisesFromProfile(branchProfile);
    const owner =
      premises?.houseOwner?.name?.trim() || premises?.landOwner?.name?.trim() || '';
    const branchName = String((branchQ.data?.branch as Record<string, unknown> | undefined)?.name ?? 'branch');
    if (prefill === 'rent' && premises?.monthlyRentInr != null && premises.monthlyRentInr > 0) {
      prefillDone.current = true;
      setShowForm(true);
      setForm((f) => ({
        ...f,
        categoryId: pickCategoryId(categories, 'rent') ?? f.categoryId,
        amount: String(Math.round(premises.monthlyRentInr!)),
        vendorName: owner,
        description: `Monthly rent — ${branchName}`,
        paidVia: 'BANK',
      }));
      toast.message('Rent pre-filled from Place & rent settings');
    }
    if (prefill === 'advance' && premises?.rentAdvanceInr != null && premises.rentAdvanceInr > 0) {
      prefillDone.current = true;
      setShowForm(true);
      setForm((f) => ({
        ...f,
        categoryId: pickCategoryId(categories, 'advance') ?? f.categoryId,
        amount: String(Math.round(premises.rentAdvanceInr!)),
        vendorName: owner,
        description: `Rent advance / deposit — ${branchName}`,
        paidVia: 'BANK',
      }));
      toast.message('Advance pre-filled from Place & rent settings');
    }
  }, [prefill, categories, branchQ.data?.branch]);

  const saveM = useMutation({
    mutationFn: async () => {
      let receipt = receiptMeta;
      if (receiptFile && !receipt) {
        receipt = await manufacturingApi.uploadExpenseReceipt(receiptFile);
      }
      return manufacturingApi.createExpense({
        categoryId: form.categoryId,
        expenseDate: form.expenseDate,
        amount: Number(form.amount),
        vendorName: form.vendorName || undefined,
        description: form.description || undefined,
        paidVia: form.paidVia,
        employeeId: form.employeeId || undefined,
        retailBranchId: id,
        receiptUrl: receipt?.url,
        receiptFileName: receipt?.fileName,
      });
    },
    onSuccess: (res) => {
      toast.success((res as { message?: string }).message ?? 'Expense saved');
      setForm((f) => ({ ...f, amount: '', vendorName: '', description: '' }));
      setReceiptFile(null);
      setReceiptMeta(null);
      setShowForm(false);
      qc.invalidateQueries({ queryKey: ['mfg-branch-expenses', id] });
      qc.invalidateQueries({ queryKey: ['mfg-branch-pl', id] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const approveM = useMutation({
    mutationFn: (expenseId: string) => manufacturingApi.approveExpense(expenseId),
    onSuccess: () => {
      toast.success('Approved');
      qc.invalidateQueries({ queryKey: ['mfg-branch-expenses', id] });
      qc.invalidateQueries({ queryKey: ['mfg-branch-pl', id] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const rejectM = useMutation({
    mutationFn: (expenseId: string) => manufacturingApi.rejectExpense(expenseId, 'Rejected'),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['mfg-branch-expenses', id] }),
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const branch = branchQ.data?.branch as Record<string, unknown> | undefined;
  const summary = expQ.data?.summary;
  const approved = (expQ.data?.expenses ?? []) as ExpenseRow[];
  const pending = (expQ.data?.pendingExpenses ?? []) as ExpenseRow[];
  const rejected = ((expQ.data as { rejectedExpenses?: ExpenseRow[] })?.rejectedExpenses ?? []) as ExpenseRow[];

  const toExportRow = (e: ExpenseRow): BranchExpenseExportRow => ({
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
  });

  const allForExport = useMemo(
    () => [...pending, ...approved, ...rejected].map(toExportRow),
    [pending, approved, rejected],
  );

  const downloadReportPdf = () => {
    const ok = openBranchExpensesReportPdf({
      branchName: String(branch?.name ?? 'Branch'),
      branchCode: String(branch?.code ?? ''),
      from,
      to,
      summary: {
        approvedTotal: summary?.approvedTotal ?? summary?.total,
        pendingTotal: summary?.pendingTotal,
        approvedCount: summary?.approvedCount ?? summary?.count,
        pendingCount: summary?.pendingCount,
      },
      rows: allForExport,
    });
    if (!ok) toast.error('Allow pop-ups to open the expense report');
    else toast.success('Report opened — use Print → Save as PDF');
  };

  const expenseMatchesSearch = (e: ExpenseRow, q: string) => {
    const hay = [e.expenseNo, e.vendorName, e.description, e.categoryLabel, e.employee?.fullName]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return hay.includes(q);
  };
  const approvedFiltered = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    if (!q) return approved;
    return approved.filter((e) => expenseMatchesSearch(e, q));
  }, [approved, listSearch]);
  const pendingFiltered = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    if (!q) return pending;
    return pending.filter((e) => expenseMatchesSearch(e, q));
  }, [pending, listSearch]);

  if (branchQ.isLoading) return <MfgLoadingPanel label="Loading branch…" />;
  if (mobileLayout && canAccess) {
    return <BranchExpensesMobile branchId={id} canManage={canManage} />;
  }
  if (!canAccess) {
    return (
      <div className="p-6 text-stone-600">
        You do not have permission to view branch expenses.
        <Link href={`/manufacturing/branches/${id}`} className="text-emerald-800 underline ml-2">← Back</Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-wrap items-center gap-3">
        <Link href={`/manufacturing/branches/${id}`} className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200">
          <ArrowLeft size={18} />
        </Link>
        <MfgPageHeader
          title="Branch expenses"
          subtitle={String(branch?.name ?? 'Branch')}
          action={
            canManage ? (
              <MfgBtn onClick={() => setShowForm((v) => !v)}>
                <Plus size={16} className="mr-1" />
                {showForm ? 'Hide form' : 'Add expense'}
              </MfgBtn>
            ) : undefined
          }
        />
      </div>

      <MfgCard className="p-4 flex flex-wrap gap-3 items-end">
        <MfgField label="From">
          <MfgInput type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </MfgField>
        <MfgField label="To">
          <MfgInput type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </MfgField>
        <MfgField label="Search" className="min-w-[12rem] flex-1">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
            <MfgInput
              className="pl-9"
              placeholder="Expense no, vendor, category…"
              value={listSearch}
              onChange={(e) => setListSearch(e.target.value)}
            />
          </div>
        </MfgField>
        <Link href={`/manufacturing/branches/${id}/compliance`} className="text-sm text-emerald-800 underline self-center">
          P&L & compliance →
        </Link>
        <MfgBtn variant="secondary" onClick={downloadReportPdf} disabled={!allForExport.length}>
          <Download size={14} className="mr-1" />
          Expense report PDF
        </MfgBtn>
      </MfgCard>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MfgCard padding="sm">
          <p className="text-2xs uppercase text-stone-500 font-semibold">Approved</p>
          <p className="text-xl font-bold tabular-nums">{formatInr(summary?.approvedTotal ?? summary?.total ?? 0)}</p>
          <p className="text-2xs text-stone-500">{summary?.approvedCount ?? summary?.count ?? 0} entries</p>
        </MfgCard>
        <MfgCard padding="sm">
          <p className="text-2xs uppercase text-amber-700 font-semibold">Pending approval</p>
          <p className="text-xl font-bold tabular-nums">{formatInr(summary?.pendingTotal ?? 0)}</p>
          <p className="text-2xs text-stone-500">{summary?.pendingCount ?? 0} entries</p>
        </MfgCard>
      </div>

      {showForm && canManage && (
        <MfgCard className="p-4 space-y-4">
          <p className="font-semibold text-sm">New expense for {String(branch?.name)}</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <MfgField label="Category *">
              <MfgSelect value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })}>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </MfgSelect>
            </MfgField>
            <MfgField label="Amount (₹) *">
              <MfgInput type="number" min={0} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
            </MfgField>
            <MfgField label="Date">
              <MfgInput type="date" value={form.expenseDate} onChange={(e) => setForm({ ...form, expenseDate: e.target.value })} />
            </MfgField>
            <MfgField label="Vendor / payee">
              <MfgInput value={form.vendorName} onChange={(e) => setForm({ ...form, vendorName: e.target.value })} placeholder="Rent, electricity…" />
            </MfgField>
            <MfgField label="Paid via">
              <MfgSelect value={form.paidVia} onChange={(e) => setForm({ ...form, paidVia: e.target.value })}>
                <option value="CASH">Cash</option>
                <option value="UPI">UPI</option>
                <option value="BANK">Bank</option>
              </MfgSelect>
            </MfgField>
            <MfgField label="Employee (optional)">
              <MfgSelect value={form.employeeId} onChange={(e) => setForm({ ...form, employeeId: e.target.value })}>
                <option value="">— None —</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>{e.fullName} ({e.employeeCode})</option>
                ))}
              </MfgSelect>
            </MfgField>
            <div className="sm:col-span-2">
              <MfgField label="Description">
                <MfgInput value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </MfgField>
            </div>
            <MfgField label="Receipt">
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-stone-300 px-3 py-2 text-xs text-stone-600">
                <Upload size={14} />
                {receiptFile?.name ?? receiptMeta?.fileName ?? 'PDF or photo'}
                <input
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  className="hidden"
                  onChange={(e) => {
                    setReceiptFile(e.target.files?.[0] ?? null);
                    setReceiptMeta(null);
                  }}
                />
              </label>
            </MfgField>
          </div>
          <MfgBtn disabled={!form.categoryId || !form.amount || saveM.isPending} onClick={() => saveM.mutate()}>
            Save expense
          </MfgBtn>
        </MfgCard>
      )}

      {pendingFiltered.length > 0 && (
        <MfgCard className="overflow-hidden">
          <div className="px-4 py-3 border-b border-amber-100 bg-amber-50/50 font-semibold text-sm text-amber-900">
            Pending approval ({pendingFiltered.length})
          </div>
          <ExpenseTable
            rows={pendingFiltered}
            canApprove={canApprove}
            onApprove={(expenseId) => approveM.mutate(expenseId)}
            onReject={(expenseId) => rejectM.mutate(expenseId)}
            showStatus
          />
        </MfgCard>
      )}

      <MfgCard className="overflow-hidden">
        <div className="px-4 py-3 border-b border-stone-100 font-semibold text-sm">
          Approved expenses ({approvedFiltered.length})
        </div>
        {expQ.isLoading ? (
          <p className="p-4 text-sm text-stone-500">Loading…</p>
        ) : !approvedFiltered.length ? (
          <p className="p-4 text-sm text-stone-500">No approved expenses in this period.</p>
        ) : (
          <ExpenseTable rows={approvedFiltered} canApprove={false} showStatus={false} />
        )}
      </MfgCard>

      <BranchExpenseReceiptGallery rows={allForExport} />
    </div>
  );
}

function ExpenseTable({
  rows,
  canApprove,
  onApprove,
  onReject,
  showStatus,
}: {
  rows: ExpenseRow[];
  canApprove: boolean;
  onApprove?: (id: string) => void;
  onReject?: (id: string) => void;
  showStatus: boolean;
}) {
  return (
    <MfgResponsiveTable>
      <table className="w-full text-sm">
        <thead>
          <tr className="bg-stone-50 text-left text-xs uppercase text-stone-600">
            <th className="px-3 py-2">No</th>
            <th className="px-3 py-2">Date</th>
            <th className="px-3 py-2">Category</th>
            <th className="px-3 py-2">Vendor</th>
            <th className="px-3 py-2 text-right">Amount</th>
            <th className="px-3 py-2">Receipt</th>
            {showStatus ? <th className="px-3 py-2">Status</th> : null}
            {canApprove ? <th className="px-3 py-2 text-right">Actions</th> : null}
          </tr>
        </thead>
        <tbody>
          {rows.map((e) => (
            <tr key={e.id} className="border-t border-stone-100">
              <td className="px-3 py-2 font-mono text-xs">{e.expenseNo}</td>
              <td className="px-3 py-2">{e.expenseDate}</td>
              <td className="px-3 py-2">{e.categoryLabel}</td>
              <td className="px-3 py-2">{e.vendorName ?? e.description ?? '—'}</td>
              <td className="px-3 py-2 text-right tabular-nums">{formatInr(e.amount)}</td>
              <td className="px-3 py-2 text-xs">
                {e.receiptUrl ? (
                  <a
                    href={`${getApiUrl()}${e.receiptUrl}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-emerald-700 underline"
                  >
                    View
                  </a>
                ) : (
                  '—'
                )}
              </td>
              {showStatus ? (
                <td className="px-3 py-2"><MfgStatusChip status={e.approvalStatus ?? 'PENDING'} /></td>
              ) : null}
              {canApprove ? (
                <td className="px-3 py-2 text-right">
                  <div className="flex justify-end gap-1">
                    <MfgBtn size="sm" variant="secondary" onClick={() => onApprove?.(e.id)}><Check size={14} /></MfgBtn>
                    <MfgBtn size="sm" variant="ghost" onClick={() => onReject?.(e.id)}><X size={14} /></MfgBtn>
                  </div>
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </MfgResponsiveTable>
  );
}
