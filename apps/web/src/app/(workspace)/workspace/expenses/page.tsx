'use client';

import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { workspaceApi } from '@/lib/api/workspace';
import { ApiError } from '@/lib/api/client';
import { formatInr } from '@/lib/utils';
import {
  WorkspaceBtn,
  WorkspaceCard,
  WorkspaceField,
  WorkspaceFormGrid,
  WorkspaceInput,
  WorkspacePageHeader,
} from '@/components/workspace/workspace-ui';

const CATEGORIES = [
  { value: 'SALARY', label: 'Salary' },
  { value: 'MAINTENANCE', label: 'Maintenance' },
  { value: 'LANDLORD_RENT', label: 'Landlord rent' },
  { value: 'UTILITIES', label: 'Utilities' },
  { value: 'ADMIN', label: 'Admin' },
  { value: 'OTHER', label: 'Other' },
];

export default function WorkspaceExpensesPage() {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    category: 'SALARY',
    description: '',
    taxableAmount: '',
    total: '',
    expenseDate: new Date().toISOString().slice(0, 10),
    paymentMethod: 'NEFT',
    vendorName: '',
  });

  const expensesQ = useQuery({
    queryKey: ['workspace-expenses'],
    queryFn: () => workspaceApi.listExpenses(),
  });

  const add = useMutation({
    mutationFn: () => {
      const taxable = Number(form.taxableAmount) || 0;
      const total = Number(form.total) || taxable;
      return workspaceApi.createExpense({
        category: form.category,
        description: form.description.trim(),
        taxableAmount: taxable,
        total,
        expenseDate: form.expenseDate,
        paymentMethod: form.paymentMethod,
        vendorName: form.vendorName || undefined,
      });
    },
    onSuccess: () => {
      toast.success('Expense recorded');
      setShowForm(false);
      qc.invalidateQueries({ queryKey: ['workspace-expenses'] });
      qc.invalidateQueries({ queryKey: ['workspace-financial-report'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const remove = useMutation({
    mutationFn: (id: string) => workspaceApi.deleteExpense(id),
    onSuccess: () => {
      toast.success('Removed');
      qc.invalidateQueries({ queryKey: ['workspace-expenses'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const items = (expensesQ.data?.expenses ?? []) as Array<Record<string, unknown>>;

  return (
    <div className="space-y-6">
      <WorkspacePageHeader
        eyebrow="Operating costs"
        title="Expenses"
        subtitle="Salary · maintenance · utilities · landlord rent — feeds P&amp;L &amp; GST ITC"
        action={
          <WorkspaceBtn onClick={() => setShowForm(true)}>
            <Plus size={16} /> Add expense
          </WorkspaceBtn>
        }
      />

      <WorkspaceCard className="border-amber-100 bg-amber-50/40 text-sm text-amber-950">
        Landlord company rent → use category <strong>Landlord rent</strong> or manage landlords under{' '}
        <a href="/workspace/landlords" className="font-semibold underline">Landlords</a>.
        Per-GST bank for invoices → Settings → <strong>Billing &amp; GST</strong>.
      </WorkspaceCard>

      <WorkspaceCard padding="none" className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-slate-50 text-left text-xs text-slate-500">
            <tr>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Description</th>
              <th className="px-4 py-3">Vendor</th>
              <th className="px-4 py-3">Total</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {items.map((e) => (
              <tr key={String(e.id)} className="border-t border-slate-100">
                <td className="px-4 py-2 text-xs">{String(e.expenseDate).slice(0, 10)}</td>
                <td className="px-4 py-2 font-medium">{String(e.category)}</td>
                <td className="px-4 py-2">{String(e.description)}</td>
                <td className="px-4 py-2 text-xs">{String(e.vendorName ?? '—')}</td>
                <td className="px-4 py-2">{formatInr(Number(e.total ?? 0))}</td>
                <td className="px-4 py-2">
                  <button
                    type="button"
                    className="text-red-500"
                    onClick={() => {
                      if (confirm('Delete expense?')) remove.mutate(String(e.id));
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {items.length === 0 && (
          <p className="px-4 py-8 text-center text-sm text-slate-500">No expenses yet</p>
        )}
      </WorkspaceCard>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            className="w-full max-w-md space-y-3 rounded-2xl bg-white p-6 shadow-xl"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              add.mutate();
            }}
          >
            <h2 className="font-bold">New expense</h2>
            <WorkspaceField label="Category">
              <select
                className="w-full rounded-xl border px-3 py-2 text-sm"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              >
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            </WorkspaceField>
            <WorkspaceField label="Description">
              <WorkspaceInput
                required
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </WorkspaceField>
            <WorkspaceFormGrid>
              <WorkspaceField label="Amount (₹)">
                <WorkspaceInput
                  type="number"
                  required
                  value={form.taxableAmount}
                  onChange={(e) =>
                    setForm({ ...form, taxableAmount: e.target.value, total: e.target.value })
                  }
                />
              </WorkspaceField>
              <WorkspaceField label="Date">
                <WorkspaceInput
                  type="date"
                  required
                  value={form.expenseDate}
                  onChange={(e) => setForm({ ...form, expenseDate: e.target.value })}
                />
              </WorkspaceField>
            </WorkspaceFormGrid>
            <div className="flex gap-2 pt-2">
              <WorkspaceBtn type="submit" className="flex-1" disabled={add.isPending}>Save</WorkspaceBtn>
              <WorkspaceBtn type="button" variant="secondary" onClick={() => setShowForm(false)}>
                Cancel
              </WorkspaceBtn>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
