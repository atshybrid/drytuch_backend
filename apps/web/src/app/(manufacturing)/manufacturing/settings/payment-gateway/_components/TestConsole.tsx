'use client';

import { useEffect, useMemo, useState } from 'react';
import { fetchPgTestStatus, runPgTest } from '../_lib/api';
import type { PgSettings, TestResultRow } from '../_lib/types';
import { Card, Pill, pgBtnClass, pgBtnPriClass, pgInputClass, pgSelectClass } from './ui';

export function TestConsole({ companies }: { companies: PgSettings['companies'] }) {
  const [amount, setAmount] = useState('1');
  const [company, setCompany] = useState('factory');
  const [keyset, setKeyset] = useState<'sandbox' | 'live'>('sandbox');
  const [rows, setRows] = useState<TestResultRow[]>([]);
  const [paid, setPaid] = useState(false);
  const [running, setRunning] = useState(false);

  const linkResult = useMemo(
    () => rows.find((r): r is Extract<TestResultRow, { payLink?: string }> => 'payLink' in r && !!r.payLink),
    [rows],
  );

  const run = async (paths: Array<'payment_link' | 'dynamic_qr' | 'webhook' | 'manual_upi'>) => {
    if (keyset === 'live') {
      const n = Number(amount) || 0;
      if (n > 10) {
        alert('Live test is capped at ₹10');
        return;
      }
      if (!window.confirm(`Live keys — real charge up to ₹${n}. Continue?`)) return;
    }
    setRunning(true);
    setPaid(false);
    setRows([]);
    for (const p of paths) {
      setRows((r) => [...r, { title: p, running: true }]);
      const t0 = performance.now();
      try {
        const res = await runPgTest({
          path: p,
          amount: Number(amount) || 1,
          company,
          keyset,
          confirmLive: keyset === 'live',
        });
        const ms = Math.round(performance.now() - t0);
        setRows((r) => [...r.slice(0, -1), { ...res, ms }]);
      } catch (e) {
        const ms = Math.round(performance.now() - t0);
        setRows((r) => [
          ...r.slice(0, -1),
          {
            title: p,
            detail: e instanceof Error ? e.message : 'Failed',
            ok: false,
            ms,
          },
        ]);
      }
    }
    setRunning(false);
  };

  useEffect(() => {
    if (!linkResult || paid || !('detail' in linkResult)) return;
    const id = setInterval(() => {
      void fetchPgTestStatus(linkResult.detail).then((r) => {
        if (r.paid) setPaid(true);
      });
    }, 3000);
    return () => clearInterval(id);
  }, [linkResult, paid]);

  return (
    <Card
      title="Test console"
      hint="Runs the same APIs as branch POS. Live keys are never charged unless you pick Live."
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
        <select
          className={pgSelectClass}
          value={keyset}
          onChange={(e) => setKeyset(e.target.value as 'sandbox' | 'live')}
        >
          <option value="sandbox">Sandbox keys</option>
          <option value="live">Live keys (real ₹)</option>
        </select>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={running}
          className={pgBtnPriClass}
          onClick={() => void run(['payment_link', 'dynamic_qr', 'webhook', 'manual_upi'])}
        >
          Run all paths
        </button>
        <button type="button" disabled={running} className={pgBtnClass} onClick={() => void run(['payment_link'])}>
          Payment link
        </button>
        <button type="button" disabled={running} className={pgBtnClass} onClick={() => void run(['dynamic_qr'])}>
          Dynamic QR
        </button>
      </div>

      {rows.length > 0 ? (
        <ul className="mt-4 divide-y divide-slate-200 rounded-xl bg-slate-50 text-[13px] dark:divide-slate-800 dark:bg-slate-800/60">
          {rows.map((r, i) => (
            <li key={i} className="grid grid-cols-[20px_1fr_auto] items-start gap-2 px-3 py-2.5">
              {'running' in r ? (
                <span className="mt-0.5 h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-300 border-t-emerald-600 motion-reduce:animate-none" />
              ) : (
                <span className={r.ok ? 'font-bold text-emerald-600' : 'font-bold text-amber-600'}>
                  {r.ok ? '✓' : '!'}
                </span>
              )}
              <div className="min-w-0">
                <p className="font-semibold">{r.title}</p>
                <p className="break-all font-mono text-xs text-slate-500">
                  {'running' in r ? 'Running…' : r.detail}
                </p>
              </div>
              <span className="font-mono text-xs text-slate-500">{'ms' in r ? `${r.ms} ms` : ''}</span>
            </li>
          ))}
        </ul>
      ) : null}

      {linkResult && 'qr' in linkResult && linkResult.qr ? (
        <div className="mt-4 flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={linkResult.qr} alt="Payment QR" className="h-32 w-32 rounded-lg bg-white p-1.5" />
          <div className="min-w-0 flex-1 text-[13px]">
            <Pill h={keyset === 'live' ? 'bad' : 'warn'}>
              {keyset === 'live' ? 'LIVE · real money' : 'Sandbox · scan with any UPI app'}
            </Pill>
            <p className="mt-1 break-all font-mono text-xs">{linkResult.detail}</p>
            <p className="text-base font-semibold">₹{amount}</p>
            <p className={paid ? 'text-emerald-600' : 'text-slate-500'}>
              {paid ? '✓ Paid · webhook received, bill confirmed' : 'Waiting for webhook…'}
            </p>
            {linkResult.payLink ? (
              <a
                href={linkResult.payLink}
                target="_blank"
                rel="noreferrer"
                className="text-sm font-semibold text-emerald-700 dark:text-emerald-400"
              >
                Open pay link
              </a>
            ) : null}
          </div>
        </div>
      ) : null}
    </Card>
  );
}
