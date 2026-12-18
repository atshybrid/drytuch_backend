'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ApiError } from '@/lib/api/client';
import { salonApi } from '@/lib/api/salon';

const DEFAULT_TEMPLATE = `Hello {{clientName}}, thank you for visiting {{salonName}}!

Invoice: {{invoiceNo}}
Date: {{date}}
Total: ₹{{total}}
CGST: ₹{{cgst}} | SGST: ₹{{sgst}}

{{lines}}

Payment: {{paymentMethod}}`;

export default function SalonSettingsPage() {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ['salon-settings'],
    queryFn: salonApi.settings,
  });
  const [form, setForm] = useState({
    salonName: '',
    tagline: '',
    phone: '',
    email: '',
    address: '',
    city: '',
    state: '',
    gstin: '',
    openTime: '10:00',
    closeTime: '20:00',
    bookingEnabled: true,
    whatsappNumber: '',
    whatsappEnabled: false,
    whatsappProvider: 'META_CLOUD',
    whatsappPhoneNumberId: '',
    whatsappBusinessAccountId: '',
    whatsappAccessToken: '',
    whatsappApiVersion: 'v21.0',
    whatsappInvoiceTemplate: DEFAULT_TEMPLATE,
    defaultBillFormat: 'A4' as 'THERMAL' | 'A4' | 'A5',
    autoPrintAfterBill: true,
    autoWhatsAppAfterBill: true,
  });
  const [tokenPreview, setTokenPreview] = useState<string | null>(null);

  useEffect(() => {
    const s = data?.settings;
    if (!s) return;
    setForm({
      salonName: String(s.salonName ?? ''),
      tagline: String(s.tagline ?? ''),
      phone: String(s.phone ?? ''),
      email: String(s.email ?? ''),
      address: String(s.address ?? ''),
      city: String(s.city ?? ''),
      state: String(s.state ?? ''),
      gstin: String(s.gstin ?? ''),
      openTime: String(s.openTime ?? '10:00'),
      closeTime: String(s.closeTime ?? '20:00'),
      bookingEnabled: Boolean(s.bookingEnabled),
      whatsappNumber: String(s.whatsappNumber ?? ''),
      whatsappEnabled: Boolean(s.whatsappEnabled),
      whatsappProvider: String(s.whatsappProvider ?? 'META_CLOUD'),
      whatsappPhoneNumberId: String(s.whatsappPhoneNumberId ?? ''),
      whatsappBusinessAccountId: String(s.whatsappBusinessAccountId ?? ''),
      whatsappAccessToken: '',
      whatsappApiVersion: String(s.whatsappApiVersion ?? 'v21.0'),
      whatsappInvoiceTemplate: String(s.whatsappInvoiceTemplate ?? DEFAULT_TEMPLATE),
      defaultBillFormat: (String(s.defaultBillFormat ?? 'A4') as 'THERMAL' | 'A4' | 'A5') || 'A4',
      autoPrintAfterBill: s.autoPrintAfterBill !== false,
      autoWhatsAppAfterBill: s.autoWhatsAppAfterBill !== false,
    });
    setTokenPreview((s.whatsappAccessTokenPreview as string) ?? null);
  }, [data]);

  const save = useMutation({
    mutationFn: () => {
      const body: Record<string, unknown> = { ...form };
      if (!body.whatsappAccessToken) delete body.whatsappAccessToken;
      return salonApi.updateSettings(body);
    },
    onSuccess: () => {
      toast.success('Settings saved');
      qc.invalidateQueries({ queryKey: ['salon-settings'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    save.mutate();
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-[family-name:var(--font-display)] text-3xl text-[#1F4D3A]">
          Salon settings
        </h1>
        <p className="mt-1 text-sm text-[#5C6B63]">
          Branding, hours, GSTIN, WhatsApp API, print defaults — slug:{' '}
          <strong>{String(data?.settings?.slug ?? 'glowspa')}</strong>
        </p>
      </div>

      <form onSubmit={onSubmit} className="max-w-3xl space-y-8">
        <section className="grid gap-3 rounded-[1.5rem] border border-[#1F4D3A]/10 bg-white/80 p-5 md:grid-cols-2">
          <h2 className="md:col-span-2 font-semibold text-[#1F4D3A]">General</h2>
          {(
            [
              ['salonName', 'Salon name'],
              ['tagline', 'Tagline'],
              ['phone', 'Phone'],
              ['email', 'Email'],
              ['gstin', 'GSTIN'],
              ['whatsappNumber', 'WhatsApp display number'],
              ['city', 'City'],
              ['state', 'State'],
              ['openTime', 'Open'],
              ['closeTime', 'Close'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="text-xs uppercase tracking-wide text-[#5C6B63]">
              {label}
              <input
                className="mt-1 w-full rounded-xl border border-[#1F4D3A]/15 px-3 py-2.5 text-sm normal-case tracking-normal text-[#1A2420]"
                value={form[key] as string}
                onChange={(e) => setForm({ ...form, [key]: e.target.value })}
              />
            </label>
          ))}
          <label className="md:col-span-2 text-xs uppercase tracking-wide text-[#5C6B63]">
            Address
            <textarea
              className="mt-1 w-full rounded-xl border border-[#1F4D3A]/15 px-3 py-2.5 text-sm normal-case tracking-normal"
              rows={2}
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
            />
          </label>
          <label className="text-xs uppercase tracking-wide text-[#5C6B63]">
            Default bill format
            <select
              className="mt-1 w-full rounded-xl border border-[#1F4D3A]/15 px-3 py-2.5 text-sm normal-case"
              value={form.defaultBillFormat}
              onChange={(e) =>
                setForm({
                  ...form,
                  defaultBillFormat: e.target.value as 'THERMAL' | 'A4' | 'A5',
                })
              }
            >
              <option value="THERMAL">Thermal 80mm</option>
              <option value="A4">A4</option>
              <option value="A5">A5</option>
            </select>
          </label>
          <label className="flex items-end gap-2 pb-2 text-sm text-[#1A2420]">
            <input
              type="checkbox"
              checked={form.bookingEnabled}
              onChange={(e) => setForm({ ...form, bookingEnabled: e.target.checked })}
            />
            Online booking enabled
          </label>
        </section>

        <section className="space-y-3 rounded-[1.5rem] border border-[#1F4D3A]/10 bg-white/80 p-5">
          <h2 className="font-semibold text-[#1F4D3A]">Print & billing defaults</h2>
          <p className="text-sm text-[#5C6B63]">
            Default bill format and auto actions after checkout on the billing screen.
          </p>
          <label className="flex items-center gap-2 text-sm text-[#1A2420]">
            <input
              type="checkbox"
              checked={form.autoPrintAfterBill}
              onChange={(e) => setForm({ ...form, autoPrintAfterBill: e.target.checked })}
            />
            Auto-open print dialog after bill
          </label>
          <label className="flex items-center gap-2 text-sm text-[#1A2420]">
            <input
              type="checkbox"
              checked={form.autoWhatsAppAfterBill}
              onChange={(e) => setForm({ ...form, autoWhatsAppAfterBill: e.target.checked })}
            />
            Auto-send WhatsApp after bill (when enabled on bill screen)
          </label>
        </section>

        <section className="space-y-3 rounded-[1.5rem] border border-[#1F4D3A]/10 bg-white/80 p-5">
          <h2 className="font-semibold text-[#1F4D3A]">WhatsApp Business API</h2>
          <p className="text-sm text-[#5C6B63]">
            Meta Cloud API credentials from{' '}
            <a
              href="https://developers.facebook.com/docs/whatsapp/cloud-api"
              target="_blank"
              rel="noreferrer"
              className="text-[#1F4D3A] underline"
            >
              developers.facebook.com
            </a>
            . Leave blank to use platform global <code>WHATSAPP_*</code> env. Tenant keys override
            global. Templates are requested/approved via Meta; Sync button creates missing ones.
          </p>
          <label className="flex items-center gap-2 text-sm text-[#1A2420]">
            <input
              type="checkbox"
              checked={form.whatsappEnabled}
              onChange={(e) => setForm({ ...form, whatsappEnabled: e.target.checked })}
            />
            Enable WhatsApp Cloud API for auto invoice send
          </label>
          <div className="grid gap-3 md:grid-cols-2">
            <label className="text-xs uppercase tracking-wide text-[#5C6B63]">
              Provider
              <select
                className="mt-1 w-full rounded-xl border border-[#1F4D3A]/15 px-3 py-2.5 text-sm normal-case"
                value={form.whatsappProvider}
                onChange={(e) => setForm({ ...form, whatsappProvider: e.target.value })}
              >
                <option value="META_CLOUD">Meta Cloud API</option>
              </select>
            </label>
            <label className="text-xs uppercase tracking-wide text-[#5C6B63]">
              API version
              <input
                className="mt-1 w-full rounded-xl border border-[#1F4D3A]/15 px-3 py-2.5 text-sm normal-case"
                value={form.whatsappApiVersion}
                onChange={(e) => setForm({ ...form, whatsappApiVersion: e.target.value })}
                placeholder="v21.0"
              />
            </label>
            <label className="text-xs uppercase tracking-wide text-[#5C6B63]">
              Phone Number ID
              <input
                className="mt-1 w-full rounded-xl border border-[#1F4D3A]/15 px-3 py-2.5 text-sm normal-case"
                value={form.whatsappPhoneNumberId}
                onChange={(e) => setForm({ ...form, whatsappPhoneNumberId: e.target.value })}
              />
            </label>
            <label className="text-xs uppercase tracking-wide text-[#5C6B63]">
              Business Account ID
              <input
                className="mt-1 w-full rounded-xl border border-[#1F4D3A]/15 px-3 py-2.5 text-sm normal-case"
                value={form.whatsappBusinessAccountId}
                onChange={(e) => setForm({ ...form, whatsappBusinessAccountId: e.target.value })}
              />
            </label>
            <label className="md:col-span-2 text-xs uppercase tracking-wide text-[#5C6B63]">
              Access token
              {tokenPreview && (
                <span className="ml-2 normal-case text-[#5C6B63]">Saved: {tokenPreview}</span>
              )}
              <input
                type="password"
                className="mt-1 w-full rounded-xl border border-[#1F4D3A]/15 px-3 py-2.5 text-sm normal-case"
                value={form.whatsappAccessToken}
                onChange={(e) => setForm({ ...form, whatsappAccessToken: e.target.value })}
                placeholder={tokenPreview ? 'Leave blank to keep current token' : 'EAAxxxx…'}
                autoComplete="off"
              />
            </label>
          </div>
          <label className="block text-xs uppercase tracking-wide text-[#5C6B63]">
            Invoice message template
            <textarea
              className="mt-1 w-full rounded-xl border border-[#1F4D3A]/15 px-3 py-2.5 font-mono text-xs normal-case leading-relaxed"
              rows={10}
              value={form.whatsappInvoiceTemplate}
              onChange={(e) => setForm({ ...form, whatsappInvoiceTemplate: e.target.value })}
            />
          </label>
          <p className="text-xs text-[#5C6B63]">
            Placeholders (fallback text only):{' '}
            <code className="rounded bg-[#F7F3EC] px-1">
              {'{{clientName}} {{salonName}} {{invoiceNo}} {{date}} {{total}} {{cgst}} {{sgst}} {{lines}} {{paymentMethod}}'}
            </code>
          </p>
        </section>

        <WhatsAppTemplatesPanel />

        <button
          type="submit"
          disabled={save.isPending}
          className="rounded-xl bg-[#1F4D3A] px-8 py-3 text-sm font-semibold text-white disabled:opacity-60"
        >
          {save.isPending ? 'Saving…' : 'Save settings'}
        </button>
      </form>
    </div>
  );
}

function WhatsAppTemplatesPanel() {
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['salon-wa-templates'],
    queryFn: salonApi.whatsappTemplates,
  });
  const sync = useMutation({
    mutationFn: () => salonApi.ensureWhatsAppTemplates(),
    onSuccess: (res) => {
      toast.success(res.message || 'Templates synced');
      void refetch();
    },
    onError: (e) =>
      toast.error(e instanceof ApiError ? e.message : 'Template sync failed'),
  });

  return (
    <section className="space-y-3 rounded-[1.5rem] border border-[#1F4D3A]/10 bg-white/80 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-semibold text-[#1F4D3A]">WhatsApp templates</h2>
          <p className="text-sm text-[#5C6B63]">
            Appointment confirm/status + invoice · source:{' '}
            {data?.source ?? (data?.hasGlobal ? 'global available' : 'not configured')}
          </p>
        </div>
        <button
          type="button"
          disabled={sync.isPending}
          onClick={() => sync.mutate()}
          className="rounded-full border border-[#1F4D3A]/20 px-4 py-2 text-sm font-semibold text-[#1F4D3A] disabled:opacity-50"
        >
          {sync.isPending ? 'Syncing…' : 'Sync / request templates'}
        </button>
      </div>
      {isLoading ? (
        <p className="text-sm text-[#5C6B63]">Loading…</p>
      ) : (
        <ul className="divide-y divide-[#1F4D3A]/10 text-sm">
          {(data?.templates ?? []).map((t) => (
            <li key={t.key} className="flex justify-between gap-2 py-2">
              <span>
                <code className="text-xs">{t.name}</code>
                <span className="ml-2 text-[#5C6B63]">{t.key}</span>
              </span>
              <span
                className={
                  t.status === 'APPROVED'
                    ? 'font-semibold text-emerald-700'
                    : t.status === 'PENDING'
                      ? 'text-amber-700'
                      : 'text-[#5C6B63]'
                }
              >
                {t.status}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
