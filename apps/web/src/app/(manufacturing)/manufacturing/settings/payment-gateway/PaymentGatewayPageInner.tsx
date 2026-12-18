'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ApiError } from '@/lib/api/client';
import { fetchPgSettings, patchPgSettings } from './_lib/api';
import type { Env, PgSettings, Provider } from './_lib/types';
import { GatewayPicker } from './_components/GatewayPicker';
import { KeysCard } from './_components/KeysCard';
import { RazorpayKeysCard } from './_components/RazorpayKeysCard';
import { RazorpayTestQr } from './_components/RazorpayTestQr';
import { PaymentFlow } from './_components/PaymentFlow';
import { StatusStrip } from './_components/StatusStrip';
import { TestConsole } from './_components/TestConsole';
import { Segmented } from './_components/ui';

const PROVIDER_NAME: Record<Provider, string> = {
  razorpay: 'Razorpay',
  cashfree: 'Cashfree',
  manual: 'Manual UPI',
};

export function PaymentGatewayPageInner() {
  const [s, setS] = useState<PgSettings | null>(null);
  const [toast, setToast] = useState('');
  const flash = useCallback((t: string) => {
    setToast(t);
    setTimeout(() => setToast(''), 1800);
  }, []);

  const reload = useCallback(() => {
    void fetchPgSettings().then(setS);
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const sandboxSameAsProd = useMemo(() => {
    if (!s) return false;
    const a = s.sandbox.clientId.trim();
    const b = s.production.clientId.trim();
    return Boolean(a && b && a === b);
  }, [s]);

  const patch = async (
    partial: Partial<
      Pick<PgSettings, 'provider' | 'activeEnv' | 'oneAccountForAll' | 'paymentGatewayEnabled' | 'methods'>
    > & { oneRazorpayForAll?: boolean },
    msg?: string,
  ) => {
    setS((prev: PgSettings | null) => {
      if (!prev) return prev;
      const next = { ...prev, ...partial };
      if (partial.oneRazorpayForAll !== undefined && prev.razorpay) {
        next.razorpay = { ...prev.razorpay, oneAccountForAll: partial.oneRazorpayForAll };
      }
      return next;
    });
    try {
      await patchPgSettings(partial);
      if (msg) flash(msg);
      if (partial.oneRazorpayForAll !== undefined || partial.provider !== undefined) reload();
    } catch (e) {
      flash(e instanceof ApiError ? e.message : 'Save failed');
      reload();
    }
  };

  if (!s) {
    return <div className="p-8 text-sm text-slate-500">Loading payment settings…</div>;
  }

  const pickProvider = (v: Provider) =>
    void patch(
      { provider: v, paymentGatewayEnabled: v !== 'manual' },
      v === 'manual'
        ? 'Manual UPI selected'
        : `${PROVIDER_NAME[v]} selected — add keys below if they are not saved yet`,
    );

  return (
    <div
      data-mfg-desk
      className="mx-auto flex max-w-6xl flex-col gap-5 px-4 py-7 text-[14px] text-slate-900 dark:text-slate-100"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">Setup / Payment gateway</p>
          <h1 className="mt-0.5 text-2xl font-semibold tracking-tight">Payment gateway</h1>
          <p className="max-w-[62ch] text-slate-500">
            Select the gateway type first. Then add keys for that gateway only.
          </p>
        </div>
        {s.provider === 'cashfree' ? (
          <Segmented
            value={s.activeEnv}
            options={[
              { v: 'production', label: 'Live (Production)', h: 'ok' },
              { v: 'sandbox', label: 'Sandbox', h: 'warn' },
            ]}
            onChange={(v) =>
              void patch(
                { activeEnv: v as Env },
                v === 'production' ? 'Branches now take live payments' : 'Branches now use sandbox',
              )
            }
          />
        ) : null}
      </div>

      <GatewayPicker settings={s} onChange={pickProvider} />

      {s.provider === 'razorpay' ? (
        <>
          {s.razorpay ? (
            <RazorpayKeysCard
              razorpay={s.razorpay}
              onPatchOneAccount={(v) =>
                void patch(
                  { oneRazorpayForAll: v },
                  v
                    ? 'All branches use factory Razorpay keys'
                    : 'Child GST companies can have their own Razorpay keys',
                )
              }
              onFlash={(m) => {
                flash(m);
                if (/saved/i.test(m)) reload();
              }}
            />
          ) : null}
          {(s.razorpay?.configured || s.razorpay?.secretStored) ? (
            <RazorpayTestQr razorpayMode={s.razorpay?.mode ?? null} companies={s.companies} />
          ) : null}
          <PaymentFlow
            settings={s}
            onFlash={flash}
            onPatch={(methods, msg) => void patch({ methods }, msg)}
          />
        </>
      ) : null}

      {s.provider === 'cashfree' ? (
        <>
          <StatusStrip settings={s} sandboxSameAsProd={sandboxSameAsProd} />
          <PaymentFlow
            settings={s}
            onFlash={flash}
            onPatch={(methods, msg) => void patch({ methods }, msg)}
          />
          <div className="grid items-start gap-5 lg:grid-cols-[1.1fr_.9fr]">
            <KeysCard
              settings={s}
              sandboxSameAsProd={sandboxSameAsProd}
              onPatchOneAccount={(v) => void patch({ oneAccountForAll: v })}
              onSandboxIdChange={(id) => setS({ ...s, sandbox: { ...s.sandbox, clientId: id } })}
              onFlash={flash}
            />
            <TestConsole companies={s.companies} />
          </div>
        </>
      ) : null}

      {s.provider === 'manual' ? (
        <p className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-800/50">
          Branches collect with a UPI screenshot or transaction ID. Select Razorpay or Cashfree above to
          show a QR at the counter.
        </p>
      ) : null}

      {toast ? (
        <div className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white dark:bg-white dark:text-slate-900">
          {toast}
        </div>
      ) : null}
    </div>
  );
}
