'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bike } from 'lucide-react';
import { toast } from 'sonner';
import { adminApi } from '@/lib/api/admin';
import { ApiError } from '@/lib/api/client';
import { getApiUrl } from '@/lib/api/config';

type Cfg = {
  enabled?: boolean;
  provider?: 'BORZO' | 'DELHIVERY_LOCAL' | 'MANUAL';
  pincodePrefixes?: string[];
  pincodes?: string[];
  excludedPincodes?: string[];
  cutoffHour?: number;
  feeMode?: 'FLAT' | 'LIVE';
  fee?: number;
  freeAbove?: number | null;
  etaLabel?: string;
  pickup?: { name?: string; phone?: string; address?: string; note?: string } | null;
};

const list = (v: string) =>
  v
    .split(/[\s,]+/)
    .map((x) => x.trim())
    .filter(Boolean);

const input = 'w-full rounded-xl border border-forest/15 px-3 py-2 text-sm';
const label = 'mb-1 block text-xs font-semibold text-forest';

/** Hyderabad-style same-day delivery: prepaid only, Borzo rider or own rider. */
export function SameDaySettings() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['admin-settings'], queryFn: adminApi.settings });
  const s = (data?.settings ?? {}) as Record<string, unknown>;

  const [f, setF] = useState({
    enabled: false,
    provider: 'MANUAL' as 'BORZO' | 'DELHIVERY_LOCAL' | 'MANUAL',
    prefixes: '500',
    pincodes: '',
    excluded: '',
    cutoffHour: 15,
    feeMode: 'FLAT' as 'FLAT' | 'LIVE',
    fee: 149,
    freeAbove: '',
    etaLabel: 'Today by 9 PM',
    pickupName: '',
    pickupPhone: '',
    pickupAddress: '',
    pickupNote: '',
    borzoApiToken: '',
    borzoCallbackSecret: '',
    borzoSandbox: true,
    unpaidAutoCancelHours: 24,
  });

  useEffect(() => {
    if (!data) return;
    const c = (s.sameDayConfig ?? {}) as Cfg;
    setF({
      enabled: Boolean(c.enabled),
      provider: c.provider ?? 'MANUAL',
      prefixes: (c.pincodePrefixes ?? ['500']).join(', '),
      pincodes: (c.pincodes ?? []).join(', '),
      excluded: (c.excludedPincodes ?? []).join(', '),
      cutoffHour: c.cutoffHour ?? 15,
      feeMode: c.feeMode === 'LIVE' ? 'LIVE' : 'FLAT',
      fee: c.fee ?? 149,
      freeAbove: c.freeAbove ? String(c.freeAbove) : '',
      etaLabel: c.etaLabel ?? 'Today by 9 PM',
      pickupName: c.pickup?.name ?? '',
      pickupPhone: c.pickup?.phone ?? '',
      pickupAddress: c.pickup?.address ?? '',
      pickupNote: c.pickup?.note ?? '',
      borzoApiToken: String(s.borzoApiToken ?? ''),
      borzoCallbackSecret: String(s.borzoCallbackSecret ?? ''),
      borzoSandbox: s.borzoSandbox !== false,
      unpaidAutoCancelHours: Number(s.unpaidAutoCancelHours ?? 24),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const save = useMutation({
    mutationFn: () =>
      adminApi.updateSettings({
        sameDayConfig: {
          enabled: f.enabled,
          provider: f.provider,
          pincodePrefixes: list(f.prefixes),
          pincodes: list(f.pincodes),
          excludedPincodes: list(f.excluded),
          cutoffHour: Number(f.cutoffHour),
          feeMode: f.feeMode,
          fee: Number(f.fee),
          freeAbove: f.freeAbove ? Number(f.freeAbove) : null,
          etaLabel: f.etaLabel.trim(),
          pickup: {
            name: f.pickupName.trim() || undefined,
            phone: f.pickupPhone.trim() || undefined,
            address: f.pickupAddress.trim() || undefined,
            note: f.pickupNote.trim() || undefined,
          },
        },
        borzoApiToken: f.borzoApiToken,
        borzoCallbackSecret: f.borzoCallbackSecret,
        borzoSandbox: f.borzoSandbox,
        unpaidAutoCancelHours: Number(f.unpaidAutoCancelHours),
      }),
    onSuccess: () => {
      toast.success('Delivery settings saved');
      qc.invalidateQueries({ queryKey: ['admin-settings'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Save failed'),
  });

  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate();
  };
  const callbackUrl = `${getApiUrl()}/api/webhooks/borzo`;

  return (
    <form
      onSubmit={onSubmit}
      className="space-y-4 rounded-2xl border border-forest/15 bg-white p-6"
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-semibold text-forest">
            <Bike size={18} /> Same-day delivery
          </h2>
          <p className="text-xs text-muted">
            Local rider delivers today. Prepaid only — Cash on Delivery is never offered for
            same-day.
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input
            type="checkbox"
            checked={f.enabled}
            onChange={(e) => set('enabled', e.target.checked)}
          />
          On
        </label>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <span className={label}>Rider</span>
          <select
            value={f.provider}
            onChange={(e) =>
              set('provider', e.target.value as 'BORZO' | 'DELHIVERY_LOCAL' | 'MANUAL')
            }
            className={input}
          >
            <option value="MANUAL">Own rider (assign by hand)</option>
            <option value="DELHIVERY_LOCAL">Delhivery Local (book in Delhivery Direct app)</option>
            <option value="BORZO">Borzo (book from order screen)</option>
          </select>
        </div>
        <div>
          <span className={label}>Order cut-off (hour, IST, 24h)</span>
          <input
            type="number"
            min={0}
            max={23}
            value={f.cutoffHour}
            onChange={(e) => set('cutoffHour', Number(e.target.value))}
            className={input}
          />
        </div>
        <div>
          <span className={label}>Pincode starts with</span>
          <input
            value={f.prefixes}
            onChange={(e) => set('prefixes', e.target.value)}
            placeholder="500"
            className={input}
          />
        </div>
        <div>
          <span className={label}>Extra pincodes (exact)</span>
          <input
            value={f.pincodes}
            onChange={(e) => set('pincodes', e.target.value)}
            placeholder="502032, 501301"
            className={input}
          />
        </div>
        <div className="sm:col-span-2">
          <span className={label}>Excluded pincodes</span>
          <input
            value={f.excluded}
            onChange={(e) => set('excluded', e.target.value)}
            placeholder="Far areas you don't cover"
            className={input}
          />
        </div>
        <div>
          <span className={label}>Fee</span>
          <select
            value={f.feeMode}
            onChange={(e) => set('feeMode', e.target.value as 'FLAT' | 'LIVE')}
            className={input}
          >
            <option value="FLAT">Flat fee</option>
            <option value="LIVE">Live Borzo price (flat fee if quote fails)</option>
          </select>
        </div>
        <div>
          <span className={label}>Flat fee (₹)</span>
          <input
            type="number"
            min={0}
            value={f.fee}
            onChange={(e) => set('fee', Number(e.target.value))}
            className={input}
          />
        </div>
        <div>
          <span className={label}>Free same-day above (₹, optional)</span>
          <input
            type="number"
            min={0}
            value={f.freeAbove}
            onChange={(e) => set('freeAbove', e.target.value)}
            className={input}
          />
        </div>
        <div>
          <span className={label}>Delivery time shown to customer</span>
          <input
            value={f.etaLabel}
            onChange={(e) => set('etaLabel', e.target.value)}
            className={input}
          />
        </div>
      </div>

      <details className="rounded-xl border border-forest/10 p-3" open={f.provider === 'BORZO'}>
        <summary className="cursor-pointer text-sm font-semibold text-forest">
          Pickup &amp; Borzo account
        </summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div>
            <span className={label}>Pickup contact name</span>
            <input
              value={f.pickupName}
              onChange={(e) => set('pickupName', e.target.value)}
              placeholder="Store name"
              className={input}
            />
          </div>
          <div>
            <span className={label}>Pickup phone</span>
            <input
              value={f.pickupPhone}
              onChange={(e) => set('pickupPhone', e.target.value)}
              placeholder="Store support phone"
              className={input}
            />
          </div>
          <div className="sm:col-span-2">
            <span className={label}>Pickup address (full, for the rider)</span>
            <textarea
              value={f.pickupAddress}
              onChange={(e) => set('pickupAddress', e.target.value)}
              rows={2}
              className={input}
            />
          </div>
          <div className="sm:col-span-2">
            <span className={label}>Note for rider</span>
            <input
              value={f.pickupNote}
              onChange={(e) => set('pickupNote', e.target.value)}
              placeholder="Gate no. / call on arrival"
              className={input}
            />
          </div>
          <div>
            <span className={label}>Borzo API token</span>
            <input
              value={f.borzoApiToken}
              onChange={(e) => set('borzoApiToken', e.target.value)}
              autoComplete="off"
              className={input}
            />
          </div>
          <div>
            <span className={label}>Borzo callback secret</span>
            <input
              value={f.borzoCallbackSecret}
              onChange={(e) => set('borzoCallbackSecret', e.target.value)}
              autoComplete="off"
              className={input}
            />
          </div>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input
              type="checkbox"
              checked={f.borzoSandbox}
              onChange={(e) => set('borzoSandbox', e.target.checked)}
            />
            Test mode (Borzo sandbox — no real riders)
          </label>
          <p className="rounded-lg bg-meadow/40 px-3 py-2 text-xs text-forest sm:col-span-2">
            In Borzo → API settings, set the callback URL to{' '}
            <code className="break-all">{callbackUrl}</code>
          </p>
        </div>
      </details>

      <div className="grid gap-3 border-t border-forest/10 pt-4 sm:grid-cols-2">
        <div>
          <span className={label}>Cancel unpaid orders after (hours)</span>
          <input
            type="number"
            min={1}
            max={168}
            value={f.unpaidAutoCancelHours}
            onChange={(e) => set('unpaidAutoCancelHours', Number(e.target.value))}
            className={input}
          />
        </div>
        <p className="self-end text-xs text-muted">
          Checkouts not paid in this time are cancelled automatically (payment is re-checked with
          the gateway first).
        </p>
      </div>

      <button
        type="submit"
        disabled={save.isPending}
        className="w-full rounded-full bg-forest py-2.5 text-sm font-semibold text-white disabled:opacity-50"
      >
        {save.isPending ? 'Saving…' : 'Save delivery settings'}
      </button>
    </form>
  );
}
