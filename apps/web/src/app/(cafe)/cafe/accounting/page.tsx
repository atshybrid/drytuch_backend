'use client';

import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ApiError } from '@/lib/api/client';
import { cafeApi, hasCafePermission } from '@/lib/api/cafe';
import { formatInr } from '@/lib/utils';

function monthRange() {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), 1).toLocaleDateString('en-CA', {
    timeZone: 'Asia/Kolkata',
  });
  const to = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  return { from, to };
}

export default function CafeAccountingPage() {
  const qc = useQueryClient();
  const { from: defaultFrom, to: defaultTo } = monthRange();
  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(defaultTo);

  const gstQ = useQuery({
    queryKey: ['cafe-gst', from, to],
    queryFn: () => cafeApi.gstSummary(from, to),
    enabled: hasCafePermission('accounting.gstr1.read'),
  });

  const caQ = useQuery({
    queryKey: ['cafe-accountants'],
    queryFn: cafeApi.listAccountants,
    enabled: hasCafePermission('accounting.ca.manage'),
    retry: false,
  });

  const [caForm, setCaForm] = useState({
    firstName: '',
    lastName: 'CA',
    email: '',
    mobile: '',
    password: '',
    mpin: '',
  });

  const inviteCa = useMutation({
    mutationFn: () => cafeApi.inviteAccountant(caForm),
    onSuccess: (res) => {
      toast.success((res as { message?: string })?.message ?? 'CA invited');
      qc.invalidateQueries({ queryKey: ['cafe-accountants'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const data = gstQ.data as {
    summary?: { billCount: number; subtotal: number; tax: number; total: number; cgst: number; sgst: number };
    cafe?: { name?: string; gstin?: string };
    paymentBreakdown?: Record<string, number>;
    topItems?: Array<{ name: string; qty: number; revenue: number }>;
    bills?: Array<Record<string, unknown>>;
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Accounting & GST</h1>
        <p className="text-sm text-stone-500">
          {data?.cafe?.name ?? 'Office Cafe'}
          {data?.cafe?.gstin ? ` · GSTIN ${data.cafe.gstin}` : ''}
        </p>
      </div>

      {hasCafePermission('accounting.gstr1.read') && (
        <>
          <div className="flex flex-wrap gap-3">
            <label className="text-sm">
              From
              <input
                type="date"
                className="ml-2 rounded-lg border border-stone-200 px-2 py-1"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
              />
            </label>
            <label className="text-sm">
              To
              <input
                type="date"
                className="ml-2 rounded-lg border border-stone-200 px-2 py-1"
                value={to}
                onChange={(e) => setTo(e.target.value)}
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'Bills', value: String(data?.summary?.billCount ?? 0) },
              { label: 'Taxable', value: formatInr(data?.summary?.subtotal ?? 0) },
              { label: 'CGST + SGST', value: formatInr((data?.summary?.cgst ?? 0) + (data?.summary?.sgst ?? 0)) },
              { label: 'Total sales', value: formatInr(data?.summary?.total ?? 0) },
            ].map((s) => (
              <div key={s.label} className="rounded-2xl border border-amber-100 bg-white p-4 shadow-sm">
                <p className="text-xs uppercase text-stone-500">{s.label}</p>
                <p className="mt-1 text-xl font-bold">{gstQ.isLoading ? '…' : s.value}</p>
              </div>
            ))}
          </div>

          {data?.topItems && data.topItems.length > 0 && (
            <div className="rounded-2xl border border-amber-100 bg-white p-5 shadow-sm">
              <h2 className="mb-3 font-semibold">Top items</h2>
              <ul className="space-y-1 text-sm">
                {data.topItems.map((item) => (
                  <li key={item.name} className="flex justify-between">
                    <span>{item.name} × {item.qty}</span>
                    <span>{formatInr(item.revenue)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}

      {hasCafePermission('accounting.ca.manage') && (
        <div className="grid gap-4 lg:grid-cols-2">
          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              inviteCa.mutate();
            }}
            className="rounded-2xl border border-amber-100 bg-white p-5 shadow-sm"
          >
            <h2 className="mb-3 font-semibold">Invite CA / accountant</h2>
            <div className="grid gap-3 text-sm sm:grid-cols-2">
              {(['firstName', 'lastName', 'email', 'mobile', 'password', 'mpin'] as const).map((field) => (
                <label key={field} className="block capitalize">
                  {field}
                  <input
                    required={field !== 'lastName'}
                    type={field === 'email' ? 'email' : field === 'password' ? 'password' : 'text'}
                    className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2"
                    value={caForm[field]}
                    onChange={(e) => setCaForm({ ...caForm, [field]: e.target.value })}
                  />
                </label>
              ))}
            </div>
            <button type="submit" className="mt-4 rounded-xl bg-amber-700 px-4 py-2 text-sm font-semibold text-white">
              Send CA invite
            </button>
          </form>

          <div className="rounded-2xl border border-amber-100 bg-white p-5 shadow-sm">
            <h2 className="mb-3 font-semibold">Accountant logins</h2>
            <ul className="space-y-2 text-sm">
              {((caQ.data as { accountants?: Array<Record<string, unknown>> })?.accountants ?? []).map(
                (a) => (
                  <li key={String(a.id)} className="rounded-xl bg-stone-50 px-3 py-2">
                    {String(a.firstName)} {String(a.lastName)} · {String(a.mobile)}
                  </li>
                ),
              )}
              {caQ.isSuccess && !(caQ.data as { accountants?: unknown[] })?.accountants?.length && (
                <li className="text-stone-500">No CA users yet.</li>
              )}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
