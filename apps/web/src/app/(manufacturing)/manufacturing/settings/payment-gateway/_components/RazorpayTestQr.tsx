'use client';

import { useEffect, useState } from 'react';
import { ApiError } from '@/lib/api/client';
import { fetchPgRazorpayTestStatus, runPgRazorpayTestQr } from '../_lib/api';
import type { PgSettings } from '../_lib/types';
import { Card, Pill, pgBtnPriClass, pgInputClass, pgSelectClass } from './ui';

type Session = {
  orderId: string;
  amountInr: number;
  qrId?: string | null;
  paymentLinkId?: string | null;
  qrCollectMode?: 'upi_qr' | 'payment_link';
  qrImageUrl?: string | null;
  hint?: string;
  mode?: 'live' | 'test';
};

export function RazorpayTestQr({
  razorpayMode,
  companies,
}: {
  razorpayMode: 'live' | 'test' | null;
  companies: PgSettings['companies'];
}) {
  const [amount, setAmount] = useState('1');
  const [company, setCompany] = useState('factory');
  const [session, setSession] = useState<Session | null>(null);
  const [paid, setPaid] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const isLive = razorpayMode === 'live';

  const generate = async () => {
    const n = Math.round((Number(amount) || 1) * 100) / 100;
    if (n < 1) {
      setError('Amount must be at least ₹1');
      return;
    }
    if (isLive) {
      if (n > 10) {
        setError('Live test is capped at ₹10');
        return;
      }
      if (!window.confirm(`Live Razorpay keys — real charge ₹${n}. Continue?`)) return;
    }
    setBusy(true);
    setError('');
    setPaid(false);
    setSession(null);
    try {
      const res = await runPgRazorpayTestQr({
        amountInr: n,
        companyId: company === 'factory' ? undefined : company,
        confirmLive: isLive,
      });
      setSession(res);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : e instanceof Error ? e.message : 'Could not create QR');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!session?.orderId || paid) return;
    const id = setInterval(() => {
      void fetchPgRazorpayTestStatus(session.orderId, {
        qrId: session.qrId ?? undefined,
        paymentLinkId: session.paymentLinkId ?? undefined,
      }).then((r) => {
        if (r.paid) setPaid(true);
      });
    }, 3000);
    return () => clearInterval(id);
  }, [session, paid]);

  return (
    <Card
      title="Test QR · ₹1 payment"
      hint="Creates a real Razorpay UPI QR (same as branch counter). Scan with your phone to pay the test amount."
    >
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex w-28 items-center rounded-lg border border-slate-200 dark:border-slate-700">
          <span className="px-2.5 text-slate-500">₹</span>
          <input
            className={`${pgInputClass} !pl-0`}
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </div>
        <select className={pgSelectClass} value={company} onChange={(e) => setCompany(e.target.value)}>
          <option value="factory">Factory keys</option>
          {companies.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <button type="button" disabled={busy} className={pgBtnPriClass} onClick={() => void generate()}>
          {busy ? 'Creating…' : 'Generate test QR'}
        </button>
      </div>

      {isLive ? (
        <p className="mt-2 text-[12.5px] text-amber-800 dark:text-amber-300">
          Live keys — money is real. Default ₹1 test; max ₹10 on live.
        </p>
      ) : null}

      {error ? <p className="mt-3 text-sm text-red-600">{error}</p> : null}

      {session ? (
        <div className="mt-4 flex flex-wrap items-start gap-4 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
          {session.qrImageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={session.qrImageUrl}
              alt="Razorpay test UPI QR"
              className="mx-auto h-[min(320px,70vw)] w-[min(320px,70vw)] rounded-lg bg-white p-1 object-contain"
            />
          ) : (
            <p className="text-sm text-slate-500">No QR image returned — check Razorpay keys.</p>
          )}
          <div className="min-w-0 flex-1 text-[13px]">
            <Pill h={isLive ? 'bad' : 'warn'}>
              {isLive ? 'LIVE · real money' : 'Test mode keys'}
            </Pill>
            {session.qrCollectMode === 'upi_qr' ? (
              <Pill h="ok">UPI QR · opens GPay / PhonePe</Pill>
            ) : (
              <Pill h="warn">Payment link QR · may open browser</Pill>
            )}
            <p className="mt-2 text-base font-semibold tabular-nums">₹{session.amountInr}</p>
            <p className="mt-1 text-slate-600 dark:text-slate-400">{session.hint}</p>
            <p className="mt-2 break-all font-mono text-[11px] text-slate-500">Order {session.orderId}</p>
            <p className={paid ? 'mt-2 font-semibold text-emerald-700' : 'mt-2 text-slate-500'}>
              {paid ? '✓ Paid — Razorpay confirmed this test payment' : 'Waiting for payment… (auto-refreshes)'}
            </p>
          </div>
        </div>
      ) : null}
    </Card>
  );

}
