'use client';

import { FormEvent, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { salonApi } from '@/lib/api/salon';
import { ApiError } from '@/lib/api/client';
import { formatInr } from '@/lib/utils';
import { SalonCard, SalonPageHeader, SalonTouchInput } from '@/components/salon/salon-ui';

function monthRange() {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), 1).toLocaleDateString(
    'en-CA',
    { timeZone: 'Asia/Kolkata' },
  );
  const to = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  return { from, to };
}

export default function SalonAccountingPage() {
  const qc = useQueryClient();
  const { from: defaultFrom, to: defaultTo } = monthRange();
  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(defaultTo);
  const [caForm, setCaForm] = useState({
    firstName: '',
    lastName: 'CA',
    email: '',
    mobile: '',
    password: '',
    mpin: '',
  });

  const { data, isLoading } = useQuery({
    queryKey: ['salon-gst-summary', from, to],
    queryFn: () => salonApi.gstSummary(from, to),
  });

  const { data: caData } = useQuery({
    queryKey: ['salon-accountants'],
    queryFn: salonApi.accountants,
    retry: false,
  });

  const inviteCa = useMutation({
    mutationFn: () => salonApi.inviteAccountant(caForm),
    onSuccess: (res) => {
      toast.success((res as { message?: string })?.message || 'CA invited');
      setCaForm({
        firstName: '',
        lastName: 'CA',
        email: '',
        mobile: '',
        password: '',
        mpin: '',
      });
      qc.invalidateQueries({ queryKey: ['salon-accountants'] });
    },
    onError: (e) =>
      toast.error(e instanceof ApiError ? e.message : 'Invite failed'),
  });

  const summary = (data?.summary ?? {}) as Record<string, number>;
  const salon = (data?.salon ?? {}) as Record<string, string>;
  const sacBreakdown = (data?.sacBreakdown ?? []) as Array<Record<string, unknown>>;
  const invoices = (data?.invoices ?? []) as Array<Record<string, unknown>>;
  const payments = (data?.paymentBreakdown ?? {}) as Record<string, number>;

  const exportCsv = useMemo(() => {
    return () => {
      const rows = [
        ['Invoice', 'Date', 'Client', 'Taxable', 'CGST', 'SGST', 'IGST', 'Total', 'Payment'],
        ...invoices.map((i) => [
          String(i.invoiceNo),
          String(i.date).slice(0, 10),
          String(i.client),
          Number(i.taxable),
          Number(i.cgst),
          Number(i.sgst),
          Number(i.igst),
          Number(i.total),
          String(i.paymentMethod ?? ''),
        ]),
      ];
      const csv = rows.map((r) => r.join(',')).join('\n');
      const blob = new Blob([csv], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `glowspa-gst-${from}-${to}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    };
  }, [invoices, from, to]);

  function onInviteCa(e: FormEvent) {
    e.preventDefault();
    inviteCa.mutate();
  }

  return (
    <div className="space-y-6">
      <SalonPageHeader
        eyebrow="Accounting · GST"
        title="GST & accounts"
        subtitle="Outward supplies · CGST/SGST · SAC summary · GSTR-ready export · CA login"
      />

      <SalonCard className="grid gap-3 md:grid-cols-4">
        <label className="text-xs text-[#5C6B63]">
          From
          <SalonTouchInput type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="text-xs text-[#5C6B63]">
          To
          <SalonTouchInput type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <div className="md:col-span-2 flex flex-wrap items-end gap-2 text-sm text-[#5C6B63]">
          <p>
            GSTIN: <strong className="text-[#1A2420]">{salon.gstin ?? '—'}</strong>
          </p>
          <button
            type="button"
            onClick={exportCsv}
            className="ml-auto rounded-xl bg-[#1F4D3A] px-4 py-2 text-sm font-semibold text-[#F7F3EC]"
          >
            Export CSV (GSTR)
          </button>
        </div>
      </SalonCard>

      <SalonCard>
        <h2 className="mb-3 font-semibold text-[#1F4D3A]">Invite CA login</h2>
        <p className="mb-3 text-xs text-[#5C6B63]">
          Your CA signs in at /login and lands on this GST page only.
        </p>
        <form onSubmit={onInviteCa} className="grid gap-2 sm:grid-cols-2">
          {(
            [
              ['firstName', 'First name'],
              ['lastName', 'Last name'],
              ['email', 'Email'],
              ['mobile', 'Mobile'],
              ['password', 'Password'],
              ['mpin', 'MPIN'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="text-xs text-[#5C6B63]">
              {label}
              <SalonTouchInput
                required
                type={key === 'password' ? 'password' : key === 'email' ? 'email' : 'text'}
                value={caForm[key]}
                onChange={(e) =>
                  setCaForm((f) => ({ ...f, [key]: e.target.value }))
                }
              />
            </label>
          ))}
          <button
            type="submit"
            disabled={inviteCa.isPending}
            className="sm:col-span-2 rounded-xl bg-[#1F4D3A] px-4 py-2 text-sm font-semibold text-[#F7F3EC] disabled:opacity-60"
          >
            {inviteCa.isPending ? 'Creating…' : 'Create CA login'}
          </button>
        </form>
        {(caData?.users?.length ?? 0) > 0 && (
          <ul className="mt-4 space-y-1 text-sm text-[#5C6B63]">
            {caData!.users.map((u) => (
              <li key={u.id}>
                {u.firstName} {u.lastName} · {u.email}
                {u.mobile ? ` · ${u.mobile}` : ''}
              </li>
            ))}
          </ul>
        )}
      </SalonCard>

      {isLoading ? (
        <p className="text-sm text-[#5C6B63]">Loading GST summary…</p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ['Taxable sales', summary.taxable],
              ['Output tax', summary.outputTax],
              ['CGST', summary.cgst],
              ['SGST', summary.sgst],
              ['IGST', summary.igst],
              ['Discounts', summary.discount],
              ['Tips (non-GST)', summary.tips],
              ['Total collected', summary.total],
            ].map(([label, val]) => (
              <SalonCard key={String(label)}>
                <p className="text-xs uppercase text-[#5C6B63]">{label}</p>
                <p className="mt-1 font-[family-name:var(--font-display)] text-2xl text-[#1F4D3A]">
                  {formatInr(Number(val ?? 0))}
                </p>
              </SalonCard>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <SalonCard>
              <h2 className="mb-3 font-semibold text-[#1F4D3A]">SAC-wise (services)</h2>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-[#5C6B63]">
                    <th className="py-2">SAC</th>
                    <th>Qty</th>
                    <th>Taxable</th>
                    <th>Tax</th>
                  </tr>
                </thead>
                <tbody>
                  {sacBreakdown.map((s) => (
                    <tr key={String(s.sacCode)} className="border-b border-[#1F4D3A]/8">
                      <td className="py-2 font-mono">{String(s.sacCode)}</td>
                      <td>{Number(s.count)}</td>
                      <td>{formatInr(Number(s.taxable))}</td>
                      <td>{formatInr(Number(s.tax))}</td>
                    </tr>
                  ))}
                  {sacBreakdown.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-4 text-[#5C6B63]">
                        No paid invoices in period
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </SalonCard>

            <SalonCard>
              <h2 className="mb-3 font-semibold text-[#1F4D3A]">Payment mode</h2>
              <ul className="space-y-2">
                {Object.entries(payments).map(([mode, amt]) => (
                  <li key={mode} className="flex justify-between text-sm">
                    <span className="text-[#5C6B63]">{mode}</span>
                    <span className="font-semibold">{formatInr(amt)}</span>
                  </li>
                ))}
                {Object.keys(payments).length === 0 && (
                  <p className="text-sm text-[#5C6B63]">No collections yet</p>
                )}
              </ul>
              <p className="mt-4 text-xs text-[#5C6B63]">
                {Number(summary.invoiceCount ?? 0)} GST invoices · period {from} to {to}
              </p>
            </SalonCard>
          </div>

          <SalonCard>
            <h2 className="mb-3 font-semibold text-[#1F4D3A]">Invoice register</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-[#5C6B63]">
                    <th className="py-2">No</th>
                    <th>Date</th>
                    <th>Client</th>
                    <th>Taxable</th>
                    <th>CGST</th>
                    <th>SGST</th>
                    <th>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((i) => (
                    <tr key={String(i.id)} className="border-b border-[#1F4D3A]/8">
                      <td className="py-2 font-medium">{String(i.invoiceNo)}</td>
                      <td>{String(i.date).slice(0, 10)}</td>
                      <td>{String(i.client)}</td>
                      <td>{formatInr(Number(i.taxable))}</td>
                      <td>{formatInr(Number(i.cgst))}</td>
                      <td>{formatInr(Number(i.sgst))}</td>
                      <td className="font-semibold">{formatInr(Number(i.total))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SalonCard>
        </>
      )}
    </div>
  );
}
