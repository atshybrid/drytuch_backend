'use client';

import type { PgSettings, Provider } from '../_lib/types';

const OPTIONS: Array<{
  v: Provider;
  name: string;
  tag?: string;
  body: string;
}> = [
  {
    v: 'razorpay',
    name: 'Razorpay',
    tag: 'Recommended',
    body: 'UPI QR on manager and biller. Customer scans with GPay / PhonePe.',
  },
  {
    v: 'cashfree',
    name: 'Cashfree',
    body: 'Payment link QR. Use this only if you already run Cashfree at the counter.',
  },
  {
    v: 'manual',
    name: 'Manual UPI',
    body: 'Staff enters the UPI reference. No QR, no auto-confirm.',
  },
];

export function GatewayPicker({
  settings,
  onChange,
}: {
  settings: PgSettings;
  onChange: (v: Provider) => void;
}) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
        Select payment gateway type
      </p>
      <h2 className="mt-1 text-[15.5px] font-semibold">How should branches collect UPI?</h2>
      <p className="mt-0.5 text-[13px] text-slate-500">
        Pick one. Keys for that gateway appear below. The other gateway is left unchanged.
      </p>
      <div className="mt-4 grid gap-3 md:grid-cols-3">
        {OPTIONS.map((o) => {
          const on = settings.provider === o.v;
          const ready =
            o.v === 'razorpay'
              ? Boolean(settings.razorpay?.configured)
              : o.v === 'cashfree'
                ? Boolean(settings.production.clientId)
                : true;
          return (
            <button
              key={o.v}
              type="button"
              onClick={() => onChange(o.v)}
              className={`flex flex-col items-start rounded-xl border-2 p-4 text-left transition ${
                on
                  ? 'border-emerald-700 bg-emerald-50/70 shadow-sm dark:border-emerald-500 dark:bg-emerald-950/40'
                  : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900'
              }`}
            >
              <span className="flex w-full items-center justify-between gap-2">
                <span className="text-[15px] font-semibold">{o.name}</span>
                {on ? (
                  <span className="rounded-full bg-emerald-700 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                    Selected
                  </span>
                ) : o.tag ? (
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {o.tag}
                  </span>
                ) : null}
              </span>
              <span className="mt-2 text-[13px] leading-snug text-slate-600 dark:text-slate-400">{o.body}</span>
              <span
                className={`mt-3 text-[11.5px] font-semibold ${ready ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}`}
              >
                {o.v === 'manual' ? 'Always available' : ready ? 'Keys saved' : 'Add keys after selecting'}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
