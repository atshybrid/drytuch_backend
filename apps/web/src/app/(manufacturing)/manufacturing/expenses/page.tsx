'use client';

import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Plus, Search, Upload, X } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { getApiUrl } from '@/lib/api/config';
import { ApiError } from '@/lib/api/client';
import { formatInr } from '@/lib/utils';
import {
  getMfgPermissions,
  mfgCanAccessExpenses,
  mfgCanApproveExpenses,
  mfgCanFinance,
  mfgCanManageExpenseCategories,
  mfgCanManageExpenses,
  mfgCanViewFinanceSensitive,
} from '@/lib/mfg-permissions';
import { MfgRoleGate } from '@/components/manufacturing/mfg-role-gate';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import { approvalStatusLabel, monthRange } from '@/components/manufacturing/mfg-finance-utils';
import {
  MfgBtn,
  MfgCard,
  MfgField,
  MfgInput,
  MfgInlineError,
  MfgPageHeader,
  MfgSelect,
  MfgResponsiveTable,
  MfgStatusChip,
} from '@/components/manufacturing/manufacturing-ui';

type ExpenseRow = {
  id: string;
  expenseNo: string;
  expenseDate: string;
  categoryLabel: string;
  amount: number;
  vendorName?: string;
  paidVia?: string;
  employee?: { fullName: string; employeeCode: string };
  retailBranch?: { id: string; code: string; name: string } | null;
  receiptUrl?: string;
  approvalStatus: string;
};

export default function ExpensesPage() {
  const searchParams = useSearchParams();
  const qc = useQueryClient();
  const perms = getMfgPermissions();
  const canAccess = mfgCanAccessExpenses(perms);
  const canManage = mfgCanManageExpenses(perms);
  const canApprove = mfgCanApproveExpenses(perms);
  const canViewFinance = mfgCanFinance(perms);
  const canViewSensitive = mfgCanViewFinanceSensitive(perms);
  const canAddCategory = mfgCanManageExpenseCategories(perms);
  const { from, to } = monthRange();
  const todayIst = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

  const initialBranchId = searchParams.get('branchId') ?? '';
  const [period, setPeriod] = useState({ from, to, retailBranchId: initialBranchId });
  const [listSearch, setListSearch] = useState('');
  const debouncedListSearch = useDebouncedValue(listSearch, 300);
  const [newCat, setNewCat] = useState('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptMeta, setReceiptMeta] = useState<{ url: string; fileName: string } | null>(null);
  const [form, setForm] = useState({
    categoryId: '',
    amount: '',
    vendorName: '',
    description: '',
    paidVia: 'CASH',
    employeeId: '',
    retailBranchId: '',
    expenseDate: todayIst,
    gstAmount: '',
    tdsAmount: '',
  });

  const catQ = useQuery({
    queryKey: ['mfg-expense-categories'],
    queryFn: () => manufacturingApi.expenseCategories(),
  });
  const categories = catQ.data?.categories ?? [];

  const branchConfigQ = useQuery({
    queryKey: ['mfg-branch-config'],
    queryFn: () => manufacturingApi.branchConfig(),
  });
  const branchesEnabled = branchConfigQ.data?.branchConfig?.enabled === true;

  const branchesQ = useQuery({
    queryKey: ['mfg-retail-branches'],
    queryFn: () => manufacturingApi.retailBranches('ACTIVE'),
    enabled: branchesEnabled,
  });
  const retailBranches = (branchesQ.data?.branches ?? []) as Array<{
    id: string;
    code: string;
    name: string;
  }>;

  const empQ = useQuery({
    queryKey: ['mfg-employees'],
    queryFn: () => manufacturingApi.employees(true),
  });
  const employees = (empQ.data?.employees ?? []) as Array<{
    id: string;
    fullName: string;
    employeeCode: string;
  }>;

  const expQ = useQuery({
    queryKey: ['mfg-expenses', period, debouncedListSearch],
    queryFn: () =>
      manufacturingApi.expenses({
        from: period.from,
        to: period.to,
        retailBranchId: period.retailBranchId || undefined,
        search: debouncedListSearch.trim() || undefined,
      }),
  });

  useEffect(() => {
    if (categories.length && !form.categoryId) {
      setForm((f) => ({ ...f, categoryId: categories[0].id }));
    }
  }, [categories, form.categoryId]);

  useEffect(() => {
    if (!initialBranchId) return;
    setPeriod((p) => ({ ...p, retailBranchId: initialBranchId }));
    setForm((f) => ({ ...f, retailBranchId: initialBranchId }));
  }, [initialBranchId]);

  const expenses = (expQ.data?.expenses ?? []) as ExpenseRow[];
  const summary = expQ.data?.summary ?? {};
  const pendingCount = expQ.data?.pendingCount ?? 0;

  const topCategories = useMemo(() => {
    return Object.entries(summary).filter(([k]) => k !== 'total').slice(0, 4);
  }, [summary]);

  const addCategory = useMutation({
    mutationFn: () => manufacturingApi.createExpenseCategory(newCat),
    onSuccess: () => {
      toast.success('Category added');
      setNewCat('');
      qc.invalidateQueries({ queryKey: ['mfg-expense-categories'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const save = useMutation({
    mutationFn: async () => {
      let receipt = receiptMeta;
      if (receiptFile && !receipt) {
        receipt = await manufacturingApi.uploadExpenseReceipt(receiptFile);
      }
      return manufacturingApi.createExpense({
        categoryId: form.categoryId,
        expenseDate: form.expenseDate,
        amount: Number(form.amount),
        gstAmount: form.gstAmount ? Number(form.gstAmount) : undefined,
        tdsAmount: form.tdsAmount ? Number(form.tdsAmount) : undefined,
        vendorName: form.vendorName || undefined,
        description: form.description || undefined,
        paidVia: form.paidVia,
        employeeId: form.employeeId || undefined,
        retailBranchId: form.retailBranchId || undefined,
        receiptUrl: receipt?.url,
        receiptFileName: receipt?.fileName,
      });
    },
    onSuccess: (res) => {
      toast.success(
        (res as { message?: string }).message ??
          (canApprove ? 'Expense recorded' : 'Submitted for approval'),
      );
      setForm((f) => ({
        ...f,
        amount: '',
        vendorName: '',
        description: '',
        gstAmount: '',
        tdsAmount: '',
      }));
      setReceiptFile(null);
      setReceiptMeta(null);
      qc.invalidateQueries({ queryKey: ['mfg-expenses'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const approve = useMutation({
    mutationFn: (id: string) => manufacturingApi.approveExpense(id),
    onSuccess: () => {
      toast.success('Approved');
      qc.invalidateQueries({ queryKey: ['mfg-expenses'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const reject = useMutation({
    mutationFn: (id: string) => manufacturingApi.rejectExpense(id, 'Rejected'),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['mfg-expenses'] }),
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const tagBranch = useMutation({
    mutationFn: ({ id, retailBranchId }: { id: string; retailBranchId: string }) =>
      manufacturingApi.updateExpense(id, { retailBranchId }),
    onSuccess: () => {
      toast.success('Branch updated');
      qc.invalidateQueries({ queryKey: ['mfg-expenses'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  return (
    <MfgRoleGate allowed={canAccess}>
    <div className="space-y-6">
      <MfgPageHeader
        eyebrow={canViewFinance ? 'Accounts' : 'Operations'}
        title="Expenses"
        subtitle={
          canApprove
            ? 'Power · wages · rent · transport — record & approve with receipt'
            : 'Submit operational bills — accounts team will review & approve'
        }
        breadcrumb={[
          { label: 'Dashboard', href: '/manufacturing' },
          ...(canViewFinance ? [{ label: 'Accounts', href: '/manufacturing/accounts' }] : []),
          { label: 'Expenses' },
        ]}
      />

      {pendingCount > 0 && (
        <MfgCard padding="sm" className="border-amber-200 bg-amber-50/80">
          <p className="text-sm font-medium text-amber-900">
            {canApprove
              ? `${pendingCount} expense${pendingCount > 1 ? 's' : ''} waiting for your approval`
              : `${pendingCount} of your expense${pendingCount > 1 ? 's' : ''} pending accounts approval`}
          </p>
        </MfgCard>
      )}

      <MfgCard padding="sm" className="flex flex-wrap gap-3 items-end">
        <MfgField label="From">
          <MfgInput
            type="date"
            value={period.from}
            onChange={(e) => setPeriod({ ...period, from: e.target.value })}
          />
        </MfgField>
        <MfgField label="To">
          <MfgInput
            type="date"
            value={period.to}
            onChange={(e) => setPeriod({ ...period, to: e.target.value })}
          />
        </MfgField>
        {branchesEnabled && retailBranches.length > 0 && (
          <MfgField label="Retail branch">
            <MfgSelect
              value={period.retailBranchId}
              onChange={(e) => setPeriod({ ...period, retailBranchId: e.target.value })}
            >
              <option value="">All branches</option>
              {retailBranches.map((b) => (
                <option key={b.id} value={b.id}>{b.name} ({b.code})</option>
              ))}
            </MfgSelect>
          </MfgField>
        )}
        <MfgField label="Search" className="min-w-[12rem] flex-1">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
            <MfgInput
              className="pl-9"
              placeholder="Expense no, vendor, category, employee…"
              value={listSearch}
              onChange={(e) => setListSearch(e.target.value)}
            />
          </div>
        </MfgField>
      </MfgCard>

      {catQ.isError ? (
        <MfgInlineError
          message="Could not load categories — run treasury migration"
          onRetry={() => catQ.refetch()}
        />
      ) : null}

      {canViewSensitive && (
        <div className="grid gap-3 grid-cols-2 sm:grid-cols-4">
          {topCategories.map(([c, v]) => (
            <MfgCard key={c} padding="sm">
              <p className="text-2xs uppercase text-stone-500">{c.replace(/_/g, ' ')}</p>
              <p className="font-bold text-emerald-900">{formatInr(Number(v))}</p>
            </MfgCard>
          ))}
          <MfgCard padding="sm" className="border-emerald-200">
            <p className="text-2xs uppercase text-stone-500">Total approved</p>
            <p className="font-bold text-emerald-900">{formatInr(Number(summary.total ?? 0))}</p>
          </MfgCard>
        </div>
      )}

      {canManage && (
        <MfgCard className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold text-stone-900">
              {canApprove ? 'Record expense' : 'Submit expense'}
            </h3>
            {canAddCategory && (
              <div className="flex gap-2 items-center">
                <MfgInput
                  value={newCat}
                  onChange={(e) => setNewCat(e.target.value)}
                  placeholder="New category"
                  className="w-36"
                />
                <MfgBtn
                  variant="secondary"
                  size="sm"
                  onClick={() => addCategory.mutate()}
                  disabled={!newCat.trim() || addCategory.isPending}
                >
                  Add category
                </MfgBtn>
              </div>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <MfgField label="Category *">
              <MfgSelect
                value={form.categoryId}
                onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                disabled={catQ.isLoading || !categories.length}
              >
                {categories.length === 0 ? (
                  <option value="">Loading categories…</option>
                ) : (
                  categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))
                )}
              </MfgSelect>
            </MfgField>
            <MfgField label="Amount (₹) *">
              <MfgInput
                type="number"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
              />
            </MfgField>
            <MfgField label="Date">
              <MfgInput type="date" value={todayIst} readOnly disabled className="bg-stone-50" />
            </MfgField>
            <MfgField label="Vendor / payee">
              <MfgInput
                value={form.vendorName}
                onChange={(e) => setForm({ ...form, vendorName: e.target.value })}
                placeholder="APEPDCL, worker…"
              />
            </MfgField>
            <MfgField label="Employee (optional)">
              <MfgSelect
                value={form.employeeId}
                onChange={(e) => setForm({ ...form, employeeId: e.target.value })}
              >
                <option value="">— None —</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.fullName} ({e.employeeCode})
                  </option>
                ))}
              </MfgSelect>
            </MfgField>
            {branchesEnabled && retailBranches.length > 0 && (
              <MfgField label="Retail branch (optional)">
                <MfgSelect
                  value={form.retailBranchId}
                  onChange={(e) => setForm({ ...form, retailBranchId: e.target.value })}
                >
                  <option value="">— Head office / not branch —</option>
                  {retailBranches.map((b) => (
                    <option key={b.id} value={b.id}>{b.name} ({b.code})</option>
                  ))}
                </MfgSelect>
              </MfgField>
            )}
            <MfgField label="Paid via">
              <MfgSelect
                value={form.paidVia}
                onChange={(e) => setForm({ ...form, paidVia: e.target.value })}
              >
                <option value="CASH">Cash</option>
                <option value="UPI">UPI</option>
                <option value="BANK">Bank</option>
              </MfgSelect>
            </MfgField>
            {canViewSensitive && (
              <>
                <MfgField label="Input GST (₹)">
                  <MfgInput
                    type="number"
                    value={form.gstAmount}
                    onChange={(e) => setForm({ ...form, gstAmount: e.target.value })}
                  />
                </MfgField>
                <MfgField label="TDS (₹)">
                  <MfgInput
                    type="number"
                    value={form.tdsAmount}
                    onChange={(e) => setForm({ ...form, tdsAmount: e.target.value })}
                  />
                </MfgField>
              </>
            )}
            <div className="sm:col-span-2">
              <MfgField label="Description">
                <MfgInput
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </MfgField>
            </div>
            <MfgField label="Receipt (optional)">
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-stone-300 px-3 py-2 text-xs text-stone-600 hover:bg-stone-50">
                <Upload size={14} />
                {receiptFile?.name ?? receiptMeta?.fileName ?? 'PDF or photo'}
                <input
                  type="file"
                  accept="image/*,.pdf"
                  className="hidden"
                  onChange={(e) => {
                    setReceiptFile(e.target.files?.[0] ?? null);
                    setReceiptMeta(null);
                  }}
                />
              </label>
            </MfgField>
          </div>

          <MfgBtn
            onClick={() => save.mutate()}
            disabled={!form.amount || !form.categoryId || save.isPending}
          >
            <Plus size={16} />
            {canApprove ? 'Record expense' : 'Submit for approval'}
          </MfgBtn>
        </MfgCard>
      )}

      {expQ.isError ? (
        <MfgInlineError
          message={expQ.error instanceof ApiError ? expQ.error.message : 'Failed to load expenses'}
          onRetry={() => expQ.refetch()}
        />
      ) : (
        <MfgCard padding="sm">
          <MfgResponsiveTable className="border-0 shadow-none">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-2xs uppercase text-stone-500 border-b">
                <th className="py-2 pr-3">No</th>
                <th className="py-2 pr-3">Date</th>
                <th className="py-2 pr-3">Category</th>
                <th className="py-2 pr-3">Amount</th>
                <th className="py-2 pr-3">Vendor</th>
                {branchesEnabled ? <th className="py-2 pr-3">Branch</th> : null}
                <th className="py-2 pr-3">Employee</th>
                <th className="py-2 pr-3">Paid via</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 pr-3">Receipt</th>
                {canApprove ? <th className="py-2">Action</th> : null}
              </tr>
            </thead>
            <tbody>
              {expenses.length === 0 ? (
                <tr>
                  <td colSpan={(canApprove ? 10 : 9) + (branchesEnabled ? 1 : 0)} className="py-8 text-center text-stone-500 text-sm">
                    No expenses in this period
                  </td>
                </tr>
              ) : (
                expenses.map((e) => (
                  <tr key={e.id} className="border-b border-stone-100">
                    <td className="py-2.5 pr-3 font-mono text-xs">{e.expenseNo}</td>
                    <td className="py-2.5 pr-3 text-xs">
                      {new Date(e.expenseDate).toLocaleDateString('en-IN')}
                    </td>
                    <td className="py-2.5 pr-3 text-xs">{e.categoryLabel}</td>
                    <td className="py-2.5 pr-3 font-semibold">{formatInr(e.amount)}</td>
                    <td className="py-2.5 pr-3 text-xs">{e.vendorName ?? '—'}</td>
                    {branchesEnabled ? (
                      <td className="py-2.5 pr-3 text-xs">
                        {canManage ? (
                          <MfgSelect
                            className="text-xs py-1 min-w-[8rem]"
                            value={e.retailBranch?.id ?? ''}
                            onChange={(ev) =>
                              tagBranch.mutate({ id: e.id, retailBranchId: ev.target.value })
                            }
                          >
                            <option value="">— None —</option>
                            {retailBranches.map((b) => (
                              <option key={b.id} value={b.id}>{b.name}</option>
                            ))}
                          </MfgSelect>
                        ) : (
                          e.retailBranch?.name ?? '—'
                        )}
                      </td>
                    ) : null}
                    <td className="py-2.5 pr-3 text-xs">{e.employee?.fullName ?? '—'}</td>
                    <td className="py-2.5 pr-3 text-xs">{e.paidVia ?? '—'}</td>
                    <td className="py-2.5 pr-3">
                      <MfgStatusChip status={approvalStatusLabel(e.approvalStatus)} />
                    </td>
                    <td className="py-2.5 pr-3 text-xs">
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
                    {canApprove && e.approvalStatus === 'PENDING_APPROVAL' ? (
                      <td className="py-2.5">
                        <div className="flex gap-1">
                          <button
                            type="button"
                            onClick={() => approve.mutate(e.id)}
                            className="rounded bg-emerald-700 p-1 text-white"
                          >
                            <Check size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => reject.mutate(e.id)}
                            className="rounded bg-stone-200 p-1"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      </td>
                    ) : canApprove ? (
                      <td className="py-2.5" />
                    ) : null}
                  </tr>
                ))
              )}
            </tbody>
          </table>
          </MfgResponsiveTable>
        </MfgCard>
      )}
    </div>
    </MfgRoleGate>
  );
}
