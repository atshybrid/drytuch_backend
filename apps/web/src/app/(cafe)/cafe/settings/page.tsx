'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ApiError } from '@/lib/api/client';
import { cafeApi } from '@/lib/api/cafe';
import {
  buildEscPosTestSlip,
  sendEscPosViaLanBridge,
  shouldUseLanPrintBridge,
} from '@/lib/lan-thermal-print';
import { PrinterSetupGuide } from '@/components/cafe/printer-setup-guide';
import {
  VENUE_SCALE_LABELS,
  VENUE_TYPE_LABELS,
  venueFeatureVisibility,
  type CafeVenueScale,
  type CafeVenueType,
} from '@/lib/cafe-venue-profile';

type SettingsForm = {
  cafeName: string;
  venueType: CafeVenueType;
  venueScale: CafeVenueScale;
  applyVenueProfile: boolean;
  gstin: string;
  fssaiNo: string;
  phone: string;
  address: string;
  useTables: boolean;
  billingMode: 'TOKEN' | 'TABLE' | 'BOTH';
  printStyle: 'KOT_AND_BILL' | 'TOKEN_BILL_ONLY' | 'MANUAL_KOT';
  kotPrinterUrl: string;
  billPrinterUrl: string;
  autoKotOnOrder: boolean;
  autoPrintKot: boolean;
  autoPrintBill: boolean;
  autoBillOnSettle: boolean;
  autoCutBill: boolean;
  passOtpRequired: boolean;
  deliveryEnabled: boolean;
  orderWorkflow: 'STANDARD' | 'SIMPLE';
};

const PRINT_STYLE_HELP: Record<SettingsForm['printStyle'], string> = {
  KOT_AND_BILL: 'Kitchen KOT + counter bill — 2 printers or 1 printer both jobs.',
  TOKEN_BILL_ONLY: 'Best for 2 WiFi printers — token counter, KOT kitchen.',
  MANUAL_KOT: 'Token auto-print counter · KOT only when you tap Reprint.',
};

export default function CafeSettingsPage() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['cafe-settings'], queryFn: cafeApi.settings });
  const [setupMode, setSetupMode] = useState<'single' | 'dual'>('dual');
  const [kotTestStatus, setKotTestStatus] = useState<'idle' | 'ok' | 'fail'>('idle');
  const [billTestStatus, setBillTestStatus] = useState<'idle' | 'ok' | 'fail'>('idle');
  const [form, setForm] = useState<SettingsForm>({
    cafeName: '',
    venueType: 'CAFE',
    venueScale: 'SMALL',
    applyVenueProfile: false,
    gstin: '',
    fssaiNo: '',
    phone: '',
    address: '',
    useTables: false,
    billingMode: 'TOKEN',
    printStyle: 'TOKEN_BILL_ONLY',
    kotPrinterUrl: '',
    billPrinterUrl: '',
    autoKotOnOrder: true,
    autoPrintKot: true,
    autoPrintBill: true,
    autoCutBill: false,
    passOtpRequired: true,
    deliveryEnabled: false,
    orderWorkflow: 'STANDARD',
  });

  useEffect(() => {
    const s = data?.settings as Record<string, unknown> | undefined;
    if (!s) return;
    const kot = String(s.kotPrinterUrl ?? '');
    const bill = String(s.billPrinterUrl ?? '');
    setForm({
      cafeName: String(s.cafeName ?? ''),
      venueType: (String(s.venueType ?? 'CAFE') as CafeVenueType) || 'CAFE',
      venueScale: (String(s.venueScale ?? 'SMALL') as CafeVenueScale) || 'SMALL',
      applyVenueProfile: false,
      gstin: String(s.gstin ?? ''),
      fssaiNo: String(s.fssaiNo ?? ''),
      phone: String(s.phone ?? ''),
      address: String(s.address ?? ''),
      useTables: Boolean(s.useTables),
      billingMode: (String(s.billingMode ?? 'TOKEN') as SettingsForm['billingMode']) || 'TOKEN',
      printStyle:
        (String(s.printStyle ?? 'TOKEN_BILL_ONLY') as SettingsForm['printStyle']) ||
        'TOKEN_BILL_ONLY',
      kotPrinterUrl: kot,
      billPrinterUrl: bill,
      autoKotOnOrder: s.autoKotOnOrder !== false,
      autoPrintKot: Boolean(s.autoPrintKot),
      autoPrintBill: Boolean(s.autoPrintBill),
      autoCutBill: Boolean(s.autoCutBill),
      passOtpRequired: s.passOtpRequired !== false,
      deliveryEnabled: Boolean(s.deliveryEnabled),
      orderWorkflow:
        String(s.orderWorkflow ?? 'STANDARD') === 'SIMPLE' ? 'SIMPLE' : 'STANDARD',
    });
    if (kot && bill && kot !== bill) setSetupMode('dual');
    else if (kot || bill) setSetupMode('single');
  }, [data]);

  const save = useMutation({
    mutationFn: () => cafeApi.updateSettings(form),
    onSuccess: () => {
      toast.success('Settings saved');
      qc.invalidateQueries({ queryKey: ['cafe-settings'] });
      qc.invalidateQueries({ queryKey: ['cafe-dashboard'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Save failed'),
  });

  const testKot = useMutation({
    mutationFn: async () => {
      const url = form.kotPrinterUrl.trim();
      if (shouldUseLanPrintBridge(url)) {
        const r = await sendEscPosViaLanBridge(
          url,
          buildEscPosTestSlip(`${form.cafeName || 'Cafe'} · Kitchen printer`),
        );
        if (!r.ok) throw new ApiError(400, r.error);
        return { ok: true as const, message: 'Test print sent via this PC' };
      }
      return cafeApi.testPrinter('kot', url);
    },
    onSuccess: (res) => {
      setKotTestStatus(res.ok ? 'ok' : 'fail');
      if (res.ok) toast.success('Kitchen printer OK — slip print aindi');
      else toast.error(res.message ?? 'Kitchen printer failed');
    },
    onError: (e) => {
      setKotTestStatus('fail');
      toast.error(e instanceof ApiError ? e.message : 'Test failed');
    },
  });

  const testBill = useMutation({
    mutationFn: async () => {
      const url = form.billPrinterUrl.trim();
      if (shouldUseLanPrintBridge(url)) {
        const r = await sendEscPosViaLanBridge(
          url,
          buildEscPosTestSlip(`${form.cafeName || 'Cafe'} · Counter printer`),
        );
        if (!r.ok) throw new ApiError(400, r.error);
        return { ok: true as const, message: 'Test print sent via this PC' };
      }
      return cafeApi.testPrinter('bill', url);
    },
    onSuccess: (res) => {
      setBillTestStatus(res.ok ? 'ok' : 'fail');
      if (res.ok) toast.success('Counter printer OK — slip print aindi');
      else toast.error(res.message ?? 'Counter printer failed');
    },
    onError: (e) => {
      setBillTestStatus('fail');
      toast.error(e instanceof ApiError ? e.message : 'Test failed');
    },
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (setupMode === 'single' && form.kotPrinterUrl.trim() && !form.billPrinterUrl.trim()) {
      setForm((f) => ({ ...f, billPrinterUrl: f.kotPrinterUrl }));
    }
    save.mutate();
  }

  function toggle(
    key:
      | 'useTables'
      | 'autoKotOnOrder'
      | 'autoPrintKot'
      | 'autoPrintBill'
      | 'autoBillOnSettle'
      | 'autoCutBill'
      | 'passOtpRequired'
      | 'deliveryEnabled',
  ) {
    setForm((f) => ({ ...f, [key]: !f[key] }));
  }

  const features = venueFeatureVisibility(form.venueType);

  return (
    <div className="mx-auto max-w-2xl space-y-6 pb-8">
      <div>
        <h1 className="text-2xl font-bold text-amber-950">Hospitality settings</h1>
        <p className="text-sm text-stone-500">Cafe · hotel · tiffin — type &amp; scale</p>
      </div>

      <form onSubmit={onSubmit} className="space-y-5">
        <PrinterSetupGuide
          setupMode={setupMode}
          onSetupMode={setSetupMode}
          kotPrinterUrl={form.kotPrinterUrl}
          billPrinterUrl={form.billPrinterUrl}
          onKotUrl={(v) => {
            setKotTestStatus('idle');
            setForm((f) => ({
              ...f,
              kotPrinterUrl: v,
              ...(setupMode === 'single' ? { billPrinterUrl: v } : {}),
            }));
          }}
          onBillUrl={(v) => {
            setBillTestStatus('idle');
            setForm((f) => ({ ...f, billPrinterUrl: v }));
          }}
          printStyle={form.printStyle}
          onTestKot={() => testKot.mutate()}
          onTestBill={() => testBill.mutate()}
          kotTestStatus={kotTestStatus}
          billTestStatus={billTestStatus}
          kotTesting={testKot.isPending}
          billTesting={testBill.isPending}
        />

        <div className="space-y-5 rounded-2xl border border-amber-100 bg-white p-5 shadow-sm">
          <label className="block">
            <span className="text-sm font-medium text-stone-700">Business name</span>
            <input
              className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              value={form.cafeName}
              onChange={(e) => setForm((f) => ({ ...f, cafeName: e.target.value }))}
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-sm font-medium text-stone-700">Venue type</span>
              <select
                className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                value={form.venueType}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    venueType: e.target.value as CafeVenueType,
                    applyVenueProfile: true,
                  }))
                }
              >
                {(Object.keys(VENUE_TYPE_LABELS) as CafeVenueType[]).map((k) => (
                  <option key={k} value={k}>{VENUE_TYPE_LABELS[k]}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-sm font-medium text-stone-700">Size</span>
              <select
                className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                value={form.venueScale}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    venueScale: e.target.value as CafeVenueScale,
                    applyVenueProfile: true,
                  }))
                }
              >
                {(Object.keys(VENUE_SCALE_LABELS) as CafeVenueScale[]).map((k) => (
                  <option key={k} value={k}>{VENUE_SCALE_LABELS[k]}</option>
                ))}
              </select>
            </label>
          </div>
          <p className="text-xs text-stone-500">
            Changing type or size can auto-enable token, tables, passes, or delivery — save to apply.
          </p>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-sm font-medium text-stone-700">GSTIN</span>
              <input
                className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm font-mono uppercase"
                value={form.gstin}
                onChange={(e) => setForm((f) => ({ ...f, gstin: e.target.value.toUpperCase() }))}
                maxLength={15}
              />
            </label>
            <label className="block">
              <span className="text-sm font-medium text-stone-700">FSSAI / food licence</span>
              <input
                className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                value={form.fssaiNo}
                onChange={(e) => setForm((f) => ({ ...f, fssaiNo: e.target.value }))}
              />
            </label>
          </div>
          <label className="block">
            <span className="text-sm font-medium text-stone-700">Phone</span>
            <input
              className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              value={form.phone}
              onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
            />
          </label>
          <label className="block">
            <span className="text-sm font-medium text-stone-700">Address</span>
            <textarea
              className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              rows={2}
              value={form.address}
              onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
            />
          </label>

          <label className="block">
            <span className="text-sm font-medium text-stone-700">Print routing</span>
            <select
              className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              value={form.printStyle}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  printStyle: e.target.value as SettingsForm['printStyle'],
                }))
              }
            >
              <option value="TOKEN_BILL_ONLY">Token + KOT split (2 printers — recommended)</option>
              <option value="KOT_AND_BILL">KOT + Bill (classic cafe)</option>
              <option value="MANUAL_KOT">Token auto · KOT manual</option>
            </select>
            <p className="mt-1.5 text-xs leading-relaxed text-stone-500">
              {PRINT_STYLE_HELP[form.printStyle]}
            </p>
          </label>
          <label className="block sm:col-span-2">
            <span className="text-sm font-medium text-stone-700">Order workflow</span>
            <select
              className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              value={form.orderWorkflow}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  orderWorkflow: e.target.value as SettingsForm['orderWorkflow'],
                }))
              }
            >
              <option value="SIMPLE">Simple — KOT print → order ready → complete</option>
              <option value="STANDARD">Standard — bill → kitchen phases → serve</option>
            </select>
            <p className="mt-1 text-xs text-stone-500">
              Simple mode hides multi-step handoffs on counter/manager Order manager. Kitchen still gets KOT when auto-print is on.
            </p>
          </label>

          <label className="block">
            <span className="text-sm font-medium text-stone-700">Billing mode</span>
            <select
              className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              value={form.billingMode}
              onChange={(e) =>
                setForm((f) => ({ ...f, billingMode: e.target.value as SettingsForm['billingMode'] }))
              }
            >
              <option value="TOKEN">Token only</option>
              <option value="TABLE">Table only</option>
              <option value="BOTH">Token + Table</option>
            </select>
          </label>

          <div className="space-y-3">
            <p className="text-sm font-semibold text-stone-700">Operations</p>
            {[
              ...(features.tables
                ? [{ key: 'useTables' as const, label: 'Enable table billing' }]
                : []),
              { key: 'autoKotOnOrder' as const, label: 'Auto-send KOT to kitchen screen' },
              ...(form.printStyle === 'KOT_AND_BILL'
                ? [{ key: 'autoPrintKot' as const, label: 'Auto-print KOT on order' }]
                : []),
              { key: 'autoPrintBill' as const, label: 'Auto-print token/bill on settle' },
              { key: 'autoBillOnSettle' as const, label: 'Auto-create bill on settle' },
              { key: 'autoCutBill' as const, label: 'Auto-cut paper after print (supported printers)' },
              ...(features.mealPasses
                ? [{ key: 'passOtpRequired' as const, label: 'Require daily OTP for meal pass' }]
                : []),
              ...(features.delivery
                ? [{ key: 'deliveryEnabled' as const, label: 'Enable delivery orders' }]
                : []),
            ].map(({ key, label }) => (
              <label key={key} className="flex cursor-pointer items-center justify-between gap-3">
                <span className="text-sm text-stone-700">{label}</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={Boolean(form[key])}
                  onClick={() => toggle(key)}
                  className={`relative h-6 w-11 rounded-full transition ${form[key] ? 'bg-amber-700' : 'bg-stone-300'}`}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition ${form[key] ? 'left-5' : 'left-0.5'}`}
                  />
                </button>
              </label>
            ))}
          </div>

          <button
            type="submit"
            disabled={save.isPending}
            className="w-full rounded-xl bg-amber-700 py-3 text-sm font-semibold text-white disabled:opacity-50"
          >
            {save.isPending ? 'Saving…' : 'Save all settings'}
          </button>
        </div>
      </form>
    </div>
  );
}
