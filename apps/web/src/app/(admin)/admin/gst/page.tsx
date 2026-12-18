'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { toast } from 'sonner';
import { adminApi, getAdminToken } from '@/lib/api/admin';
import { getApiUrl } from '@/lib/api/config';
import { ApiError } from '@/lib/api/client';
import { cn, formatInr } from '@/lib/utils';

const ymd = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

function lastMonthRange() {
  const now = new Date();
  return {
    from: ymd(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
    to: ymd(new Date(now.getFullYear(), now.getMonth(), 0)),
  };
}

function monthRange() {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), 1).toLocaleDateString('en-CA', {
    timeZone: 'Asia/Kolkata',
  });
  const to = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  return { from, to };
}

export default function AdminGstPage() {
  const { from: defaultFrom, to: defaultTo } = monthRange();
  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(defaultTo);

  const { data, isLoading, error } = useQuery({
    queryKey: ['admin-gstr1', from, to],
    queryFn: () => adminApi.gstr1(from, to),
  });

  const summary = data?.summary;
  const store = data?.store;
  const invoices = data?.invoices ?? [];

  const downloadCsv = useMemo(
    () => async () => {
      const token = getAdminToken();
      if (!token) {
        toast.error('Please log in again');
        return;
      }
      try {
        const res = await fetch(`${getApiUrl()}${adminApi.gstr1CsvUrl(from, to)}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) {
          const msg = await res.text();
          throw new Error(msg || `Download failed (${res.status})`);
        }
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `gstr1-${from}-${to}.csv`;
        a.click();
        URL.revokeObjectURL(url);
        toast.success('GSTR-1 CSV downloaded');
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'Download failed');
      }
    },
    [from, to],
  );

  const last = lastMonthRange();
  const preset =
    from === defaultFrom && to === defaultTo
      ? 'this'
      : from === last.from && to === last.to
        ? 'last'
        : 'custom';
  const [showCustom, setShowCustom] = useState(false);
  const monthName = (d: string) =>
    new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { month: 'long' });

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div>
        <h1
          className="text-[1.75rem] font-bold leading-tight text-[var(--nc-ink)]"
          style={{ fontFamily: 'var(--font-archivo)' }}
        >
          GST
        </h1>
        <p className="text-sm text-muted">
          GSTIN <strong className="text-[var(--nc-ink)]">{store?.gstin ?? 'not set'}</strong>
          {store?.placeOfSupplyState ? ` · ${store.placeOfSupplyState}` : ''} · send the file to
          your CA for GSTR-1
        </p>
      </div>

      <div className="adm-chips flex flex-wrap gap-2" role="tablist" aria-label="Period">
        {(
          [
            ['this', `This month (${monthName(defaultFrom)})`],
            ['last', `Last month (${monthName(last.from)})`],
            ['custom', 'Pick dates'],
          ] as const
        ).map(([id, label]) => {
          const on =
            id === 'custom' ? preset === 'custom' || showCustom : preset === id && !showCustom;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => {
                if (id === 'custom') return setShowCustom(true);
                setShowCustom(false);
                const r = id === 'this' ? { from: defaultFrom, to: defaultTo } : last;
                setFrom(r.from);
                setTo(r.to);
              }}
              className={cn(
                'shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-semibold',
                on
                  ? 'border-[var(--nc-ochre)] bg-[var(--nc-ochre)] text-[var(--nc-ink)]'
                  : 'border-[var(--nc-line)] bg-[var(--nc-panel)]',
              )}
            >
              {label}
            </button>
          );
        })}
      </div>

      {showCustom || preset === 'custom' ? (
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm">
            <span className="mb-1 block font-medium">From</span>
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="w-full rounded-xl border border-[var(--nc-line)] bg-[var(--nc-panel)] px-3 py-2.5 text-sm"
            />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium">To</span>
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="w-full rounded-xl border border-[var(--nc-line)] bg-[var(--nc-panel)] px-3 py-2.5 text-sm"
            />
          </label>
        </div>
      ) : null}

      {data?.note ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {data.note} Add your GSTIN and GST % in{' '}
          <a href="/admin/settings#s=gst" className="font-semibold underline">
            Settings → GST
          </a>
          .
        </p>
      ) : null}

      {isLoading ? (
        <p className="text-sm text-muted">Loading GST summary…</p>
      ) : error ? (
        <p className="text-sm text-danger">
          {error instanceof ApiError ? error.message : 'Could not load GST summary'}
        </p>
      ) : (
        <>
          <div className="rounded-2xl bg-[var(--nc-ink)] p-4 text-[var(--nc-paper)]">
            <p className="text-sm opacity-75">GST collected</p>
            <p
              className="text-[2rem] font-bold leading-tight tabular-nums"
              style={{ fontFamily: 'var(--font-archivo)' }}
            >
              {formatInr(Number(summary?.outputTax ?? 0))}
            </p>
            <p className="mt-1 text-sm opacity-80">
              on {formatInr(Number(summary?.taxable ?? 0))} sales · {summary?.invoiceCount ?? 0}{' '}
              invoice
              {(summary?.invoiceCount ?? 0) === 1 ? '' : 's'}
            </p>
            <div className="mt-3 grid grid-cols-3 gap-2 border-t border-white/15 pt-3 text-sm">
              {(
                [
                  ['CGST', summary?.cgst],
                  ['SGST', summary?.sgst],
                  ['IGST', summary?.igst],
                ] as const
              ).map(([label, v]) => (
                <div key={label}>
                  <p className="text-xs opacity-70">{label}</p>
                  <p className="font-semibold tabular-nums">{formatInr(Number(v ?? 0))}</p>
                </div>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => void downloadCsv()}
            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-forest px-4 py-3 text-sm font-semibold text-sand min-[981px]:w-auto"
          >
            <Download size={16} />
            Download GSTR-1 file (CSV)
          </button>

          <ul className="adm-group min-[981px]:hidden">
            {invoices.length === 0 ? (
              <li className="px-4 py-8 text-center text-sm text-muted">
                No paid orders in these dates.
              </li>
            ) : null}
            {invoices.map((i) => (
              <li key={String(i.id)} className="adm-row">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{String(i.customerName)}</span>
                  <span className="block truncate text-[0.72rem] text-[var(--nc-ink-soft)]">
                    {String(i.invoiceNo)} ·{' '}
                    {new Date(String(i.date)).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                    })}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block font-semibold tabular-nums">
                    {formatInr(Number(i.total))}
                  </span>
                  <span className="block text-[0.72rem] tabular-nums text-[var(--nc-ink-soft)]">
                    GST {formatInr(Number(i.cgst) + Number(i.sgst) + Number(i.igst))}
                  </span>
                </span>
              </li>
            ))}
          </ul>

          <div className="hidden overflow-x-auto rounded-2xl border border-forest/10 bg-white/70 min-[981px]:block">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-forest/10 text-muted">
                  <th className="px-4 py-3">Invoice</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Taxable</th>
                  <th className="px-4 py-3">Tax</th>
                  <th className="px-4 py-3">Total</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((i) => (
                  <tr key={String(i.id)} className="border-b border-forest/5">
                    <td className="px-4 py-2.5 font-mono text-xs">{String(i.invoiceNo)}</td>
                    <td className="px-4 py-2.5">{String(i.date).slice(0, 10)}</td>
                    <td className="px-4 py-2.5">{String(i.customerName)}</td>
                    <td className="px-4 py-2.5">{formatInr(Number(i.taxable))}</td>
                    <td className="px-4 py-2.5">
                      {formatInr(Number(i.cgst) + Number(i.sgst) + Number(i.igst))}
                    </td>
                    <td className="px-4 py-2.5 font-medium">{formatInr(Number(i.total))}</td>
                  </tr>
                ))}
                {invoices.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-muted">
                      No paid orders in these dates
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
