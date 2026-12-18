'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Plus, X } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { formatInr } from '@/lib/utils';
import {
  getMfgPermissions,
  mfgCanAccessIncome,
  mfgCanApproveExpenses,
} from '@/lib/mfg-permissions';
import { MfgRoleGate } from '@/components/manufacturing/mfg-role-gate';
import { approvalStatusLabel, monthRange } from '@/components/manufacturing/mfg-finance-utils';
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

type IncomeRow = {
  id: string;
  incomeNo: string;
  incomeDate: string;
  categoryLabel: string;
  amount: number;
  payerName?: string;
  approvalStatus: string;
};

const INCOME_CATS = ['SALES_MISC', 'SCRAP', 'INTEREST', 'SUBSIDY', 'RENTAL', 'OTHER'];

export default function IncomePage() {
  const qc = useQueryClient();
  const perms = getMfgPermissions();
  const canAccess = mfgCanAccessIncome(perms);
  const canManage = mfgCanApproveExpenses(perms);
  const canApprove = mfgCanApproveExpenses(perms);
  const { from, to } = monthRange();
  const todayIst = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

  const [period, setPeriod] = useState({ from, to });
  const [form, setForm] = useState({
    category: 'OTHER',
    amount: '',
    payerName: '',
    description: '',
    receivedVia: 'CASH',
    incomeDate: todayIst,
  });

  const incQ = useQuery({
    queryKey: ['mfg-incomes', period],
    queryFn: () => manufacturingApi.incomes(period),
  });
  const incomes = (incQ.data?.incomes ?? []) as IncomeRow[];

  const save = useMutation({
    mutationFn: () =>
      manufacturingApi.createIncome({
        category: form.category,
        incomeDate: form.incomeDate,
        amount: Number(form.amount),
        receivedVia: form.receivedVia,
        payerName: form.payerName || undefined,
        description: form.description || undefined,
      }),
    onSuccess: () => {
      toast.success(canApprove ? 'Income recorded' : 'Submitted for approval');
      setForm({ category: 'OTHER', amount: '', payerName: '', description: '', receivedVia: 'CASH', incomeDate: todayIst });
      qc.invalidateQueries({ queryKey: ['mfg-incomes'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const approve = useMutation({
    mutationFn: (id: string) => manufacturingApi.approveIncome(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['mfg-incomes'] }),
  });

  const reject = useMutation({
    mutationFn: (id: string) => manufacturingApi.rejectIncome(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['mfg-incomes'] }),
  });

  return (
    <MfgRoleGate allowed={canAccess}>
    <div className="space-y-6">
      <MfgPageHeader
        eyebrow="Accounts"
        title="Other income"
        subtitle="Scrap sales, subsidies, interest — not from regular supply bills"
        breadcrumb={[
          { label: 'Dashboard', href: '/manufacturing' },
          { label: 'Accounts', href: '/manufacturing/accounts' },
          { label: 'Income' },
        ]}
      />

      <MfgCard padding="sm" className="flex flex-wrap gap-3 items-end">
        <MfgField label="From">
          <MfgInput type="date" value={period.from} onChange={(e) => setPeriod({ ...period, from: e.target.value })} />
        </MfgField>
        <MfgField label="To">
          <MfgInput type="date" value={period.to} onChange={(e) => setPeriod({ ...period, to: e.target.value })} />
        </MfgField>
      </MfgCard>

      {canManage && (
        <MfgCard className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <MfgField label="Category">
            <MfgSelect value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              {INCOME_CATS.map((c) => (
                <option key={c} value={c}>{c.replace(/_/g, ' ')}</option>
              ))}
            </MfgSelect>
          </MfgField>
          <MfgField label="Amount (₹)">
            <MfgInput type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
          </MfgField>
          <MfgField label="Date">
            <MfgInput type="date" value={todayIst} readOnly disabled className="bg-stone-50" />
          </MfgField>
          <MfgField label="Received from">
            <MfgInput value={form.payerName} onChange={(e) => setForm({ ...form, payerName: e.target.value })} />
          </MfgField>
          <MfgField label="Received via">
            <MfgSelect value={form.receivedVia} onChange={(e) => setForm({ ...form, receivedVia: e.target.value })}>
              <option value="CASH">Cash</option>
              <option value="UPI">UPI</option>
              <option value="BANK">Bank</option>
            </MfgSelect>
          </MfgField>
          <div className="sm:col-span-2">
            <MfgField label="Description">
              <MfgInput value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </MfgField>
          </div>
          <MfgBtn onClick={() => save.mutate()} disabled={!form.amount || save.isPending}>
            <Plus size={16} /> Record income
          </MfgBtn>
        </MfgCard>
      )}

      <MfgCard padding="sm">
        <MfgResponsiveTable className="border-0 shadow-none">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-2xs uppercase text-stone-500 border-b">
              <th className="py-2 pr-3">No</th>
              <th className="py-2 pr-3">Date</th>
              <th className="py-2 pr-3">Category</th>
              <th className="py-2 pr-3">Amount</th>
              <th className="py-2 pr-3">From</th>
              <th className="py-2 pr-3">Status</th>
              {canApprove ? <th className="py-2">Action</th> : null}
            </tr>
          </thead>
          <tbody>
            {incomes.map((i) => (
              <tr key={i.id} className="border-b border-stone-100">
                <td className="py-2.5 pr-3 font-mono text-xs">{i.incomeNo}</td>
                <td className="py-2.5 pr-3 text-xs">{new Date(i.incomeDate).toLocaleDateString('en-IN')}</td>
                <td className="py-2.5 pr-3 text-xs">{i.categoryLabel}</td>
                <td className="py-2.5 pr-3 font-semibold text-emerald-800">{formatInr(i.amount)}</td>
                <td className="py-2.5 pr-3 text-xs">{i.payerName ?? '—'}</td>
                <td className="py-2.5 pr-3">
                  <MfgStatusChip status={approvalStatusLabel(i.approvalStatus)} />
                </td>
                {canApprove && i.approvalStatus === 'PENDING_APPROVAL' ? (
                  <td className="py-2.5">
                    <div className="flex gap-1">
                      <button type="button" onClick={() => approve.mutate(i.id)} className="rounded bg-emerald-700 p-1 text-white">
                        <Check size={14} />
                      </button>
                      <button type="button" onClick={() => reject.mutate(i.id)} className="rounded bg-stone-200 p-1">
                        <X size={14} />
                      </button>
                    </div>
                  </td>
                ) : canApprove ? <td /> : null}
              </tr>
            ))}
          </tbody>
        </table>
        </MfgResponsiveTable>
      </MfgCard>
    </div>
    </MfgRoleGate>
  );
}
