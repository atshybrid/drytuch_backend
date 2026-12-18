'use client';

import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '@/lib/api/client';
import { cafeApi } from '@/lib/api/cafe';
import { formatInr } from '@/lib/utils';

export default function CafeCustomersPage() {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: '', mobile: '', companyName: '', creditLimit: 5000 });

  const customersQ = useQuery({ queryKey: ['cafe-customers'], queryFn: cafeApi.customers });
  const customers = (customersQ.data?.customers ?? []) as Array<{
    id: string;
    name: string;
    mobile: string;
    companyName?: string;
    creditLimit: number;
    creditUsed: number;
  }>;

  const create = useMutation({
    mutationFn: () => cafeApi.createCustomer(form),
    onSuccess: () => {
      toast.success('Customer saved');
      setShowForm(false);
      setForm({ name: '', mobile: '', companyName: '', creditLimit: 5000 });
      qc.invalidateQueries({ queryKey: ['cafe-customers'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Save failed'),
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    create.mutate();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-amber-950">Credit customers</h1>
          <p className="text-sm text-stone-500">Office staff & corporate billing accounts</p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="flex items-center gap-2 rounded-xl bg-amber-700 px-4 py-2 text-sm font-semibold text-white"
        >
          <Plus size={16} /> Add customer
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={onSubmit}
          className="grid gap-3 rounded-2xl border border-amber-100 bg-white p-4 shadow-sm sm:grid-cols-2"
        >
          <label className="block">
            <span className="text-xs font-medium text-stone-600">Name</span>
            <input
              required
              className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-stone-600">Mobile</span>
            <input
              required
              className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              value={form.mobile}
              onChange={(e) => setForm((f) => ({ ...f, mobile: e.target.value }))}
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-stone-600">Company</span>
            <input
              className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              value={form.companyName}
              onChange={(e) => setForm((f) => ({ ...f, companyName: e.target.value }))}
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-stone-600">Credit limit (₹)</span>
            <input
              type="number"
              min={0}
              className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              value={form.creditLimit}
              onChange={(e) => setForm((f) => ({ ...f, creditLimit: Number(e.target.value) }))}
            />
          </label>
          <button
            type="submit"
            disabled={create.isPending}
            className="sm:col-span-2 rounded-xl bg-amber-700 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {create.isPending ? 'Saving…' : 'Save customer'}
          </button>
        </form>
      )}

      <div className="overflow-hidden rounded-2xl border border-amber-100 bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-amber-50 text-left text-xs uppercase text-stone-500">
            <tr>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Company</th>
              <th className="px-4 py-3">Credit</th>
            </tr>
          </thead>
          <tbody>
            {customers.length === 0 ? (
              <tr>
                <td colSpan={3} className="px-4 py-8 text-center text-stone-400">
                  No credit customers yet
                </td>
              </tr>
            ) : (
              customers.map((c) => (
                <tr key={c.id} className="border-t border-stone-100">
                  <td className="px-4 py-3">
                    <p className="font-medium">{c.name}</p>
                    <p className="text-xs text-stone-500">{c.mobile}</p>
                  </td>
                  <td className="px-4 py-3 text-stone-600">{c.companyName ?? '—'}</td>
                  <td className="px-4 py-3">
                    <span className="font-medium">{formatInr(Number(c.creditUsed))}</span>
                    <span className="text-stone-400"> / {formatInr(Number(c.creditLimit))}</span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
