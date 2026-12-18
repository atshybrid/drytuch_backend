'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FormEvent, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { CheckCircle2, AlertTriangle, ExternalLink, Upload, X } from 'lucide-react';
import { adminApi } from '@/lib/api/admin';
import { ApiError } from '@/lib/api/client';
import { SafeImage } from '@/components/ui/safe-image';
import { cn } from '@/lib/utils';
import {
  BUSINESS_TYPES,
  THEME_BRAND_PRESETS,
  isStoreSkinId,
  themeBrandPreset,
  type StoreSkinId,
} from '@/lib/store-theme';
import {
  AdminCustomOrderSettings,
  customOrderConfigForSave,
} from '@/components/admin/custom-order-settings';
import { DelhiveryEcomSettings } from '@/components/admin/delhivery-ecom-settings';
import { SameDaySettings } from '@/components/admin/same-day-settings';
import {
  SettingsIndex,
  SettingsScreen,
  useSettingsSection,
  type SettingsItem,
} from '@/components/admin/settings-screens';
import { defaultCustomOrderConfig } from '@/lib/custom-order-config';

export default function AdminSettingsPage() {
  const qc = useQueryClient();
  const logoRef = useRef<HTMLInputElement>(null);
  const favRef = useRef<HTMLInputElement>(null);
  const { data, isLoading } = useQuery({
    queryKey: ['admin-settings'],
    queryFn: adminApi.settings,
  });
  const [form, setForm] = useState<Record<string, string | number | boolean>>({});
  const [uploading, setUploading] = useState<'logo' | 'favicon' | null>(null);
  // Must run before the loading early-return (hook order).
  const [section, openSection] = useSettingsSection('shop');

  const themePreset = themeBrandPreset({
    slug: String(form.storeSlug || data?.settings?.storeSlug || ''),
    themeKey: String(form.themeKey ?? '') || null,
  });

  useEffect(() => {
    if (!data?.settings) return;
    const s = data.settings;
    const preset = themeBrandPreset({
      slug: String(s.storeSlug ?? ''),
      themeKey: (s.themeKey as string | null) ?? null,
    });
    const tc = (s.themeConfig && typeof s.themeConfig === 'object' ? s.themeConfig : {}) as Record<
      string,
      unknown
    >;
    setForm({
      themeKey: String(s.themeKey ?? ''),
      businessType: String(s.businessType ?? ''),
      themeHeroTitle: String(tc.heroTitle ?? ''),
      themeHeroSubtitle: String(tc.heroSubtitle ?? ''),
      themeHeroImage: String(tc.heroImage ?? ''),
      storeName: String(s.storeName ?? ''),
      storeSlug: String(s.storeSlug ?? ''),
      customDomain: String(s.customDomain ?? ''),
      logoUrl: String(s.logoUrl ?? ''),
      faviconUrl: String(s.faviconUrl ?? ''),
      primaryColor: String(s.primaryColor ?? preset.primaryColor),
      secondaryColor: String(s.secondaryColor ?? preset.secondaryColor),
      supportEmail: String(s.supportEmail ?? ''),
      supportPhone: String(s.supportPhone ?? ''),
      address: String(s.address ?? ''),
      freeShippingMin: Number(s.freeShippingMin ?? 499),
      shippingFee: Number(s.shippingFee ?? 49),
      razorpayKeyId: String(s.razorpayKeyId ?? ''),
      razorpayKeySecret: '',
      razorpayWebhookSecret: '',
      paymentGateway: String(s.paymentGateway ?? 'RAZORPAY'),
      cashfreeClientId: String(s.cashfreeClientId ?? ''),
      cashfreeClientSecret: '',
      cashfreeWebhookSecret: '',
      cashfreeSandbox: s.cashfreeSandbox !== false,
      codEnabled: Boolean(s.codEnabled),
      isLive: Boolean(s.isLive),
      metaTitle: String(s.metaTitle ?? ''),
      metaDescription: String(s.metaDescription ?? ''),
      brandName: String(s.brandName ?? ''),
      googleShoppingEnabled: Boolean(s.googleShoppingEnabled),
      googleMerchantId: String(s.googleMerchantId ?? ''),
      googleSiteVerification: String(s.googleSiteVerification ?? ''),
      googleAnalyticsId: String(s.googleAnalyticsId ?? ''),
      googleAdsId: String(s.googleAdsId ?? ''),
      googleAdsPurchaseLabel: String(s.googleAdsPurchaseLabel ?? ''),
      googleClientId: String(s.googleClientId ?? ''),
      metaPixelId: String(s.metaPixelId ?? ''),
      metaAccessToken: '',
      metaCatalogEnabled: Boolean(s.metaCatalogEnabled),
      metaCatalogId: String(s.metaCatalogId ?? ''),
      gstin: String(s.gstin ?? ''),
      placeOfSupplyState: String(s.placeOfSupplyState ?? ''),
      defaultGstPercent: Number(s.defaultGstPercent ?? 0),
      whatsappEnabled: Boolean(s.whatsappEnabled),
      whatsappPhoneNumberId: String(s.whatsappPhoneNumberId ?? ''),
      whatsappBusinessAccountId: String(s.whatsappBusinessAccountId ?? ''),
      whatsappApiVersion: String(s.whatsappApiVersion ?? 'v21.0'),
      whatsappAccessToken: '',
      whatsappAbandonedEnabled: Boolean(
        (s as { whatsappAbandonedEnabled?: boolean }).whatsappAbandonedEnabled,
      ),
      whatsappAbandonedDelayMinutes: Number(
        (s as { whatsappAbandonedDelayMinutes?: number }).whatsappAbandonedDelayMinutes ?? 30,
      ),
      customOrderConfig: JSON.stringify(
        (s.customOrderConfig as object | null) ??
          defaultCustomOrderConfig({
            address: String(s.address ?? ''),
            supportPhone: String(s.supportPhone ?? ''),
          }),
      ),
    });
  }, [data]);

  const save = useMutation({
    mutationFn: () => {
      const body: Record<string, unknown> = { ...form };
      // Don't overwrite secrets when left blank
      if (!String(form.razorpayKeySecret ?? '').trim()) delete body.razorpayKeySecret;
      if (!String(form.razorpayWebhookSecret ?? '').trim()) delete body.razorpayWebhookSecret;
      if (!String(form.cashfreeClientSecret ?? '').trim()) delete body.cashfreeClientSecret;
      if (!String(form.cashfreeWebhookSecret ?? '').trim()) delete body.cashfreeWebhookSecret;
      if (!String(form.whatsappAccessToken ?? '').trim()) delete body.whatsappAccessToken;
      if (!String(form.metaAccessToken ?? '').trim()) delete body.metaAccessToken;
      // Empty strings fail @IsEmail / @IsUUID — omit or null them
      if (!String(form.supportEmail ?? '').trim()) delete body.supportEmail;
      const wh = String(form.ecommerceWarehouseId ?? '').trim();
      if (!wh) body.ecommerceWarehouseId = null;
      const coc = customOrderConfigForSave(form);
      delete body.customOrderConfig;
      if (coc !== undefined) body.customOrderConfig = coc;
      // Theme: merge hero overrides into the existing themeConfig JSON (keeps other keys).
      const prevTc = (
        data?.settings?.themeConfig && typeof data.settings.themeConfig === 'object'
          ? data.settings.themeConfig
          : {}
      ) as Record<string, unknown>;
      const themeConfig: Record<string, unknown> = { ...prevTc };
      for (const [formKey, cfgKey] of [
        ['themeHeroTitle', 'heroTitle'],
        ['themeHeroSubtitle', 'heroSubtitle'],
        ['themeHeroImage', 'heroImage'],
      ] as const) {
        const v = String(form[formKey] ?? '').trim();
        if (v) themeConfig[cfgKey] = v;
        else delete themeConfig[cfgKey];
        delete body[formKey];
      }
      body.themeConfig = Object.keys(themeConfig).length ? themeConfig : null;
      body.themeKey = String(form.themeKey ?? '').trim() || null;
      body.businessType = String(form.businessType ?? '').trim() || null;
      return adminApi.updateSettings(body);
    },
    onSuccess: () => {
      toast.success('Settings saved');
      setForm((f) => ({
        ...f,
        razorpayKeySecret: '',
        razorpayWebhookSecret: '',
        cashfreeClientSecret: '',
        cashfreeWebhookSecret: '',
        whatsappAccessToken: '',
        metaAccessToken: '',
      }));
      qc.invalidateQueries({ queryKey: ['admin-settings'] });
      qc.invalidateQueries({ queryKey: ['store-config'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Save failed'),
  });

  const saveRazorpay = useMutation({
    mutationFn: () => {
      const body: Record<string, unknown> = {
        razorpayKeyId: String(form.razorpayKeyId ?? '').trim(),
        paymentGateway: String(form.paymentGateway ?? 'RAZORPAY'),
      };
      const secret = String(form.razorpayKeySecret ?? '').trim();
      const webhook = String(form.razorpayWebhookSecret ?? '').trim();
      if (secret) body.razorpayKeySecret = secret;
      if (webhook) body.razorpayWebhookSecret = webhook;
      return adminApi.updateSettings(body);
    },
    onSuccess: () => {
      toast.success('Razorpay keys saved');
      setForm((f) => ({ ...f, razorpayKeySecret: '', razorpayWebhookSecret: '' }));
      qc.invalidateQueries({ queryKey: ['admin-settings'] });
      qc.invalidateQueries({ queryKey: ['store-config'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Save failed'),
  });

  const saveCashfree = useMutation({
    mutationFn: () => {
      const body: Record<string, unknown> = {
        paymentGateway: String(form.paymentGateway ?? 'RAZORPAY'),
        cashfreeClientId: String(form.cashfreeClientId ?? '').trim(),
        cashfreeSandbox: Boolean(form.cashfreeSandbox),
      };
      const secret = String(form.cashfreeClientSecret ?? '').trim();
      const webhook = String(form.cashfreeWebhookSecret ?? '').trim();
      if (secret) body.cashfreeClientSecret = secret;
      if (webhook) body.cashfreeWebhookSecret = webhook;
      return adminApi.updateSettings(body);
    },
    onSuccess: () => {
      toast.success('Cashfree settings saved');
      setForm((f) => ({ ...f, cashfreeClientSecret: '', cashfreeWebhookSecret: '' }));
      qc.invalidateQueries({ queryKey: ['admin-settings'] });
      qc.invalidateQueries({ queryKey: ['store-config'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Save failed'),
  });

  const saveGoogle = useMutation({
    mutationFn: () =>
      adminApi.updateSettings({
        googleClientId: String(form.googleClientId ?? '').trim() || null,
      }),
    onSuccess: () => {
      toast.success('Google login saved');
      qc.invalidateQueries({ queryKey: ['admin-settings'] });
      qc.invalidateQueries({ queryKey: ['store-config'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Save failed'),
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    save.mutate();
  }

  if (isLoading) return <p className="text-muted">Loading settings…</p>;

  const field = (key: string, label: string, type = 'text', hint?: string) => (
    <label className="block text-sm">
      <span className="mb-1.5 block text-muted">{label}</span>
      <input
        type={type}
        value={String(form[key] ?? '')}
        onChange={(e) =>
          setForm((f) => ({
            ...f,
            [key]: type === 'number' ? Number(e.target.value) : e.target.value,
          }))
        }
        className="w-full rounded-xl border border-forest/15 bg-white px-3 py-2.5 outline-hidden ring-forest/25 focus:ring-2"
        autoComplete="off"
      />
      {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
    </label>
  );

  const logo = String(form.logoUrl ?? '');
  const domain = String(form.customDomain ?? '');
  const slug = String(form.storeSlug ?? '');
  const s = data?.settings ?? {};
  const hasRazorpay = Boolean(s.hasRazorpay);
  const hasCashfree = Boolean(s.hasCashfree);
  const paymentGateway = String(form.paymentGateway ?? 'RAZORPAY');
  const hasSecret = Boolean(s.hasRazorpayKeySecret);
  const rzMode = (s.razorpayMode as string | null) ?? null;
  const keyId = String(form.razorpayKeyId ?? '');
  const hasGoogleAuth = Boolean(s.googleAuthEnabled);
  const settingsItems: SettingsItem[] = [
    { id: 'shop', label: 'Shop details', hint: 'Name, logo, theme, web address', icon: 'store' },
    {
      id: 'payments',
      label: 'Payments & COD',
      hint:
        hasRazorpay || hasCashfree
          ? `${paymentGateway === 'CASHFREE' ? 'Cashfree' : 'Razorpay'} connected${form.codEnabled ? ', COD on' : ''}`
          : 'Not connected — customers cannot pay',
      icon: 'card',
      warn: !(hasRazorpay || hasCashfree),
    },
    {
      id: 'delivery',
      label: 'Delhivery courier',
      hint: 'Pickup address, shipping charges',
      icon: 'truck',
    },
    { id: 'sameday', label: 'Same-day delivery', hint: 'Local riders, prepaid only', icon: 'bike' },
    {
      id: 'contact',
      label: 'Contact & WhatsApp',
      hint: form.whatsappEnabled ? 'WhatsApp order messages on' : 'Phone, email, address',
      icon: 'chat',
    },
    {
      id: 'custom',
      label: 'Custom orders',
      hint: 'Bouquet booking and made-to-order',
      icon: 'sparkle',
    },
    {
      id: 'gst',
      label: 'GST & shopping feeds',
      hint: 'GSTIN, Google and Meta catalogs',
      icon: 'receipt',
    },
    { id: 'google', label: 'Gmail login', hint: hasGoogleAuth ? 'On' : 'Off', icon: 'key' },
  ];
  const MAIN_FORM_SECTIONS = new Set(['shop', 'payments', 'contact', 'custom', 'gst']);
  const googleClientId = String(form.googleClientId ?? '');
  const jsOrigins = [
    domain ? `https://${domain.replace(/^www\./, '')}` : null,
    domain && !domain.startsWith('www.') ? `https://www.${domain}` : null,
    'http://localhost:3100',
  ].filter(Boolean) as string[];

  return (
    <div className="adm-settings" data-open={section ? 'screen' : 'index'}>
      <aside className="adm-settings-index">
        <h1
          className="mb-3 text-[1.75rem] font-bold leading-tight text-[var(--nc-ink)]"
          style={{ fontFamily: 'var(--font-archivo)' }}
        >
          Settings
        </h1>
        <SettingsIndex items={settingsItems} active={section} onOpen={openSection} />
        <p className="mt-4 px-1 text-xs text-muted">
          Home page picture:{' '}
          <a href="/admin/banners" className="font-semibold text-forest underline">
            Banners
          </a>
        </p>
      </aside>

      <div className="adm-settings-screen min-w-0 space-y-4">
        <SettingsScreen items={settingsItems} active={section} onBack={() => openSection(null)} />
        <form onSubmit={onSubmit} className="space-y-4">
          <SettingsScreen.Part id="payments" active={section}>
            <section className="space-y-4 rounded-2xl border border-forest/15 bg-white p-6">
              <h2 className="font-display text-xl text-forest">Payment gateway</h2>
              <p className="text-sm text-muted">
                Checkout on your shop uses the gateway you select. COD prepay online uses the same
                gateway.
              </p>
              <label className="block text-sm">
                <span className="mb-1.5 block text-muted">Active gateway</span>
                <select
                  value={paymentGateway}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      paymentGateway: e.target.value,
                    }))
                  }
                  className="w-full rounded-xl border border-forest/15 bg-white px-3 py-2.5"
                >
                  <option value="RAZORPAY">Razorpay (UPI, cards, GPay…)</option>
                  <option value="CASHFREE">Cashfree PG (same as manufacturing)</option>
                </select>
              </label>
              {paymentGateway === 'CASHFREE' && !hasCashfree ? (
                <p className="rounded-xl bg-accent/15 px-3 py-2 text-xs text-forest">
                  Save Cashfree Client ID + secret below, then set gateway to Cashfree.
                </p>
              ) : null}
            </section>

            <section
              id="razorpay"
              className={cn(
                'space-y-4 rounded-2xl border p-6',
                hasRazorpay ? 'border-leaf/30 bg-meadow/40' : 'border-accent/40 bg-accent/10',
              )}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl text-forest">Razorpay payments</h2>
                  <p className="mt-1 text-sm text-muted">
                    Checkout uses these keys. Without them, Pay will not open Razorpay.
                  </p>
                </div>
                <span
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold',
                    hasRazorpay ? 'bg-leaf/20 text-forest' : 'bg-accent/30 text-forest-deep',
                  )}
                >
                  {hasRazorpay ? (
                    <>
                      <CheckCircle2 size={14} /> Connected
                      {rzMode ? ` · ${rzMode}` : ''}
                    </>
                  ) : (
                    <>
                      <AlertTriangle size={14} /> Not configured
                    </>
                  )}
                </span>
              </div>

              <div className="rounded-xl bg-white/80 px-4 py-3 text-xs text-forest ring-1 ring-forest/10">
                <p className="font-semibold">How to get keys</p>
                <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-muted">
                  <li>
                    Open{' '}
                    <a
                      href="https://dashboard.razorpay.com/app/keys"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-0.5 font-semibold text-forest underline"
                    >
                      Razorpay Dashboard → API Keys <ExternalLink size={11} />
                    </a>
                  </li>
                  <li>Use Test keys first (`rzp_test_…`), then Live (`rzp_live_…`)</li>
                  <li>Paste Key ID + Key Secret below → Save</li>
                </ol>
              </div>

              {field('razorpayKeyId', 'Key ID', 'text', 'Starts with rzp_test_… or rzp_live_…')}
              <label className="block text-sm">
                <span className="mb-1.5 block text-muted">
                  Key secret{' '}
                  {hasSecret ? (
                    <span className="text-leaf">(saved · leave blank to keep)</span>
                  ) : (
                    <span className="text-accent">(required)</span>
                  )}
                </span>
                <input
                  type="password"
                  value={String(form.razorpayKeySecret ?? '')}
                  onChange={(e) => setForm((f) => ({ ...f, razorpayKeySecret: e.target.value }))}
                  placeholder={hasSecret ? '•••••••• (unchanged)' : 'Enter key secret'}
                  className="w-full rounded-xl border border-forest/15 bg-white px-3 py-2.5 outline-hidden ring-forest/25 focus:ring-2"
                  autoComplete="new-password"
                />
              </label>
              <label className="block text-sm">
                <span className="mb-1.5 block text-muted">
                  Webhook secret{' '}
                  {s.hasRazorpayWebhookSecret ? (
                    <span className="text-leaf">(optional · saved)</span>
                  ) : (
                    <span className="text-muted">(optional)</span>
                  )}
                </span>
                <input
                  type="password"
                  value={String(form.razorpayWebhookSecret ?? '')}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, razorpayWebhookSecret: e.target.value }))
                  }
                  placeholder="whsec_… leave blank to keep"
                  className="w-full rounded-xl border border-forest/15 bg-white px-3 py-2.5 outline-hidden ring-forest/25 focus:ring-2"
                  autoComplete="new-password"
                />
              </label>

              {keyId && !keyId.startsWith('rzp_') && (
                <p className="text-xs font-medium text-danger">
                  Key ID looks wrong — should start with rzp_test_ or rzp_live_
                </p>
              )}

              <button
                type="button"
                onClick={() => saveRazorpay.mutate()}
                disabled={saveRazorpay.isPending}
                className="w-full rounded-full bg-forest py-3 text-sm font-semibold text-sand disabled:opacity-50"
              >
                {saveRazorpay.isPending ? 'Saving…' : 'Save Razorpay keys'}
              </button>
            </section>

            <section
              id="cashfree"
              className={cn(
                'space-y-4 rounded-2xl border p-6',
                hasCashfree ? 'border-leaf/30 bg-meadow/40' : 'border-accent/40 bg-accent/10',
              )}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl text-forest">Cashfree PG</h2>
                  <p className="mt-1 text-sm text-muted">
                    Same Payment Gateway keys as Manufacturing → Settings. Hosted checkout on shop
                    when gateway = Cashfree.
                  </p>
                </div>
                <span
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold',
                    hasCashfree ? 'bg-leaf/20 text-forest' : 'bg-accent/30 text-forest-deep',
                  )}
                >
                  {hasCashfree ? (
                    <>
                      <CheckCircle2 size={14} /> Keys saved
                    </>
                  ) : (
                    <>
                      <AlertTriangle size={14} /> Not configured
                    </>
                  )}
                </span>
              </div>
              <p className="rounded-xl bg-white/80 px-4 py-3 text-xs text-muted ring-1 ring-forest/10">
                Webhook URL (Cashfree dashboard):{' '}
                <code className="break-all font-mono text-[11px]">
                  https://YOUR_SHOP_DOMAIN/api/payments/cashfree/webhook
                </code>
                — or platform API URL if checkout uses same-origin /api proxy.
              </p>
              {field('cashfreeClientId', 'Client ID (App ID)', 'text', 'Cashfree PG Developers')}
              <label className="block text-sm">
                <span className="mb-1.5 block text-muted">Client secret</span>
                <input
                  type="password"
                  value={String(form.cashfreeClientSecret ?? '')}
                  onChange={(e) => setForm((f) => ({ ...f, cashfreeClientSecret: e.target.value }))}
                  placeholder={
                    s.hasCashfreeClientSecret ? '•••••••• (unchanged)' : 'Enter PG secret key'
                  }
                  className="w-full rounded-xl border border-forest/15 bg-white px-3 py-2.5 outline-hidden ring-forest/25 focus:ring-2"
                  autoComplete="new-password"
                />
              </label>
              <label className="block text-sm">
                <span className="mb-1.5 block text-muted">Webhook secret (optional)</span>
                <input
                  type="password"
                  value={String(form.cashfreeWebhookSecret ?? '')}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, cashfreeWebhookSecret: e.target.value }))
                  }
                  placeholder="Leave blank to use client secret"
                  className="w-full rounded-xl border border-forest/15 bg-white px-3 py-2.5 outline-hidden ring-forest/25 focus:ring-2"
                  autoComplete="new-password"
                />
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={Boolean(form.cashfreeSandbox)}
                  onChange={(e) => setForm((f) => ({ ...f, cashfreeSandbox: e.target.checked }))}
                />
                Sandbox mode (test API keys)
              </label>
              <button
                type="button"
                onClick={() => saveCashfree.mutate()}
                disabled={saveCashfree.isPending}
                className="w-full rounded-full bg-forest py-3 text-sm font-semibold text-sand disabled:opacity-50"
              >
                {saveCashfree.isPending ? 'Saving…' : 'Save Cashfree + gateway choice'}
              </button>
            </section>
          </SettingsScreen.Part>
          <SettingsScreen.Part id="google" active={section}>
            <section
              id="google-login"
              className={cn(
                'space-y-4 rounded-2xl border p-6',
                hasGoogleAuth ? 'border-leaf/30 bg-meadow/40' : 'border-accent/40 bg-accent/10',
              )}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl text-forest">Gmail login</h2>
                  <p className="mt-1 text-sm text-muted">
                    Shoppers tap Continue with Google on Account / checkout. Paste the OAuth Web
                    Client ID — no server env needed.
                  </p>
                </div>
                <span
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold',
                    hasGoogleAuth ? 'bg-leaf/20 text-forest' : 'bg-accent/30 text-forest-deep',
                  )}
                >
                  {hasGoogleAuth ? (
                    <>
                      <CheckCircle2 size={14} /> Enabled
                    </>
                  ) : (
                    <>
                      <AlertTriangle size={14} /> Not configured
                    </>
                  )}
                </span>
              </div>

              <div className="rounded-xl bg-white/80 px-4 py-3 text-xs text-forest ring-1 ring-forest/10">
                <p className="font-semibold">How to get the Client ID</p>
                <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-muted">
                  <li>
                    Open{' '}
                    <a
                      href="https://console.cloud.google.com/apis/credentials"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-0.5 font-semibold text-forest underline"
                    >
                      Google Cloud → Credentials <ExternalLink size={11} />
                    </a>
                  </li>
                  <li>Create OAuth client → type Web application</li>
                  <li>
                    Authorized JavaScript origins:
                    {jsOrigins.map((o) => (
                      <code key={o} className="ml-1 break-all text-forest">
                        {o}
                      </code>
                    ))}
                  </li>
                  <li>Copy Client ID (`….apps.googleusercontent.com`) → paste below → Save</li>
                </ol>
              </div>

              {field(
                'googleClientId',
                'Google Client ID',
                'text',
                'Ends with .apps.googleusercontent.com',
              )}

              {googleClientId && !googleClientId.includes('apps.googleusercontent.com') && (
                <p className="text-xs font-medium text-danger">
                  Client ID looks wrong — should end with .apps.googleusercontent.com
                </p>
              )}

              <button
                type="button"
                onClick={() => saveGoogle.mutate()}
                disabled={saveGoogle.isPending}
                className="w-full rounded-full bg-forest py-3 text-sm font-semibold text-sand disabled:opacity-50"
              >
                {saveGoogle.isPending ? 'Saving…' : 'Save Google login'}
              </button>
            </section>
          </SettingsScreen.Part>

          <SettingsScreen.Part id="shop" active={section}>
            <div className="space-y-4 rounded-2xl border border-forest/10 bg-white/60 p-6">
              <h2 className="font-display text-lg text-forest">Store identity</h2>
              {field('storeName', 'Store name')}
              {field(
                'storeSlug',
                'Store slug',
                'text',
                'Used as x-store-slug / NEXT_PUBLIC_STORE_SLUG',
              )}
              {field(
                'customDomain',
                'Custom domain',
                'text',
                'e.g. shop.drytuch.com — point CNAME to your proxy, then Host resolves this store',
              )}

              {domain ? (
                <div className="rounded-xl bg-meadow/80 px-4 py-3 text-xs text-forest">
                  <p className="font-semibold">DNS linking</p>
                  <p className="mt-1 text-muted">
                    CNAME <code className="text-forest">{domain}</code> → your Coolify / Traefik
                    host. After DNS, requests with Host{' '}
                    <code className="text-forest">{domain}</code> map to slug{' '}
                    <code className="text-forest">{slug || '—'}</code>.
                  </p>
                </div>
              ) : null}

              <h2 className="pt-2 font-display text-lg text-forest">Logo & brand</h2>

              <div className="space-y-2">
                <p className="text-sm text-muted">Logo image</p>
                <input
                  ref={logoRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="hidden"
                  onChange={async (e) => {
                    const files = e.target.files;
                    if (!files?.length) return;
                    const file = Array.from(files).find((f) => f.type.startsWith('image/'));
                    if (!file) {
                      toast.error('Select an image (JPEG, PNG, WebP, GIF)');
                      return;
                    }
                    setUploading('logo');
                    try {
                      const res = await adminApi.uploadImages([file]);
                      const url = res.urls[0];
                      if (!url) throw new Error('No URL');
                      setForm((f) => ({ ...f, logoUrl: url }));
                      toast.success('Logo uploaded');
                    } catch (err) {
                      toast.error(err instanceof ApiError ? err.message : 'Upload failed');
                    } finally {
                      setUploading(null);
                      if (logoRef.current) logoRef.current.value = '';
                    }
                  }}
                />
                {logo ? (
                  <div className="flex items-center gap-3 rounded-xl border border-forest/10 bg-white p-3">
                    <div className="relative h-14 w-14 overflow-hidden rounded-full bg-meadow-deep">
                      <SafeImage src={logo} alt="Logo preview" fill />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs text-muted">{logo}</p>
                      <div className="mt-2 flex gap-2">
                        <button
                          type="button"
                          disabled={uploading === 'logo'}
                          onClick={() => logoRef.current?.click()}
                          className="rounded-full bg-forest px-3 py-1.5 text-xs font-semibold text-sand disabled:opacity-50"
                        >
                          {uploading === 'logo' ? 'Uploading…' : 'Replace'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setForm((f) => ({ ...f, logoUrl: '' }))}
                          className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs text-danger hover:bg-danger/5"
                        >
                          <X size={14} /> Remove
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={uploading === 'logo'}
                    onClick={() => logoRef.current?.click()}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-forest/25 bg-white/80 py-8 text-sm text-muted hover:border-forest/40 disabled:opacity-50"
                  >
                    <Upload size={18} />
                    {uploading === 'logo' ? 'Uploading…' : 'Upload logo image'}
                  </button>
                )}
                {field('logoUrl', 'Or paste logo URL', 'text', 'Shown in shop header')}
              </div>

              <div className="space-y-2">
                <p className="text-sm text-muted">Favicon</p>
                <input
                  ref={favRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="hidden"
                  onChange={async (e) => {
                    const files = e.target.files;
                    if (!files?.length) return;
                    const file = Array.from(files).find((f) => f.type.startsWith('image/'));
                    if (!file) {
                      toast.error('Select an image (JPEG, PNG, WebP, GIF)');
                      return;
                    }
                    setUploading('favicon');
                    try {
                      const res = await adminApi.uploadImages([file]);
                      const url = res.urls[0];
                      if (!url) throw new Error('No URL');
                      setForm((f) => ({ ...f, faviconUrl: url }));
                      toast.success('Favicon uploaded');
                    } catch (err) {
                      toast.error(err instanceof ApiError ? err.message : 'Upload failed');
                    } finally {
                      setUploading(null);
                      if (favRef.current) favRef.current.value = '';
                    }
                  }}
                />
                {String(form.faviconUrl ?? '') ? (
                  <div className="flex items-center gap-3 rounded-xl border border-forest/10 bg-white p-3">
                    <div className="relative h-10 w-10 overflow-hidden rounded-lg bg-meadow-deep">
                      <SafeImage src={String(form.faviconUrl)} alt="Favicon" fill />
                    </div>
                    <button
                      type="button"
                      disabled={uploading === 'favicon'}
                      onClick={() => favRef.current?.click()}
                      className="rounded-full bg-forest px-3 py-1.5 text-xs font-semibold text-sand disabled:opacity-50"
                    >
                      {uploading === 'favicon' ? 'Uploading…' : 'Replace'}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={uploading === 'favicon'}
                    onClick={() => favRef.current?.click()}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-forest/25 bg-white/80 py-6 text-sm text-muted hover:border-forest/40 disabled:opacity-50"
                  >
                    <Upload size={18} />
                    {uploading === 'favicon' ? 'Uploading…' : 'Upload favicon'}
                  </button>
                )}
                {field('faviconUrl', 'Or paste favicon URL')}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2 rounded-xl border border-forest/10 bg-meadow/50 px-4 py-3">
                  <ThemePicker
                    businessType={String(form.businessType ?? '')}
                    themeKey={String(form.themeKey ?? '')}
                    activeLabel={themePreset.label}
                    onBusinessType={(id) => {
                      const rec = BUSINESS_TYPES.find((b) => b.id === id)?.skins[0];
                      setForm((f) => ({
                        ...f,
                        businessType: id,
                        ...(rec && !String(f.themeKey ?? '') ? { themeKey: rec } : {}),
                      }));
                    }}
                    onTheme={(key) =>
                      setForm((f) => ({
                        ...f,
                        themeKey: key,
                        ...(isStoreSkinId(key)
                          ? {
                              primaryColor: THEME_BRAND_PRESETS[key].primaryColor,
                              secondaryColor: THEME_BRAND_PRESETS[key].secondaryColor,
                            }
                          : {}),
                      }))
                    }
                  />
                  {String(form.themeKey ?? '') === 'bloom-craft' ? (
                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      {field(
                        'themeHeroTitle',
                        'Home headline',
                        'text',
                        'Default: Flowers that never wilt.',
                      )}
                      {field(
                        'themeHeroImage',
                        'Home hero image URL',
                        'text',
                        'Default: your first bouquet photo',
                      )}
                      <div className="sm:col-span-2">
                        {field(
                          'themeHeroSubtitle',
                          'Home intro line',
                          'text',
                          'One or two sentences under the headline',
                        )}
                      </div>
                    </div>
                  ) : null}
                  <button
                    type="button"
                    className="mt-3 rounded-full border border-forest/20 bg-white px-3 py-1.5 text-xs font-semibold text-forest hover:bg-white/80"
                    onClick={() =>
                      setForm((f) => ({
                        ...f,
                        primaryColor: themePreset.primaryColor,
                        secondaryColor: themePreset.secondaryColor,
                      }))
                    }
                  >
                    Reset colors to {themePreset.label} defaults
                  </button>
                </div>
                <label className="block text-sm">
                  <span className="mb-1.5 block text-muted">{themePreset.primaryLabel}</span>
                  <div className="flex gap-2">
                    <input
                      type="color"
                      value={String(form.primaryColor || themePreset.primaryColor)}
                      onChange={(e) => setForm((f) => ({ ...f, primaryColor: e.target.value }))}
                      className="h-11 w-12 cursor-pointer rounded-lg border border-forest/15 bg-white p-1"
                      aria-label={themePreset.primaryLabel}
                    />
                    <input
                      value={String(form.primaryColor ?? '')}
                      onChange={(e) => setForm((f) => ({ ...f, primaryColor: e.target.value }))}
                      className="min-w-0 flex-1 rounded-xl border border-forest/15 bg-white px-3 py-2.5 font-mono text-sm outline-hidden ring-forest/25 focus:ring-2"
                      placeholder={themePreset.primaryColor}
                    />
                  </div>
                </label>
                <label className="block text-sm">
                  <span className="mb-1.5 block text-muted">{themePreset.secondaryLabel}</span>
                  <div className="flex gap-2">
                    <input
                      type="color"
                      value={String(form.secondaryColor || themePreset.secondaryColor)}
                      onChange={(e) => setForm((f) => ({ ...f, secondaryColor: e.target.value }))}
                      className="h-11 w-12 cursor-pointer rounded-lg border border-forest/15 bg-white p-1"
                      aria-label={themePreset.secondaryLabel}
                    />
                    <input
                      value={String(form.secondaryColor ?? '')}
                      onChange={(e) => setForm((f) => ({ ...f, secondaryColor: e.target.value }))}
                      className="min-w-0 flex-1 rounded-xl border border-forest/15 bg-white px-3 py-2.5 font-mono text-sm outline-hidden ring-forest/25 focus:ring-2"
                      placeholder={themePreset.secondaryColor}
                    />
                  </div>
                </label>
              </div>
              {field('metaTitle', 'SEO title')}
              {field('metaDescription', 'SEO description')}
            </div>
          </SettingsScreen.Part>
          <SettingsScreen.Part id="gst" active={section}>
            <div className="space-y-4 rounded-2xl border border-forest/10 bg-white/60 p-6">
              <h2 className="font-display text-lg text-forest">GST (GSTR-1)</h2>
              <p className="text-xs text-muted">
                Used for order tax breakup and CA export. Prices are treated as GST-inclusive.
              </p>
              {field('gstin', 'GSTIN')}
              {field(
                'placeOfSupplyState',
                'Seller state (place of supply)',
                'text',
                'e.g. Telangana — compared to buyer state for CGST+SGST vs IGST',
              )}
              {field(
                'defaultGstPercent',
                'Default GST %',
                'number',
                '18 for most goods; 0 to disable',
              )}

              <h2 className="pt-4 font-display text-lg text-forest">
                Shopping feeds (Google + Meta)
              </h2>
              <p className="text-xs text-muted">
                Google Merchant:{' '}
                <code className="break-all text-forest">
                  {(process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001') +
                    `/api/feeds/google-shopping.xml?slug=${encodeURIComponent(String(form.storeSlug || 'drytuch'))}`}
                </code>
              </p>
              <p className="text-xs text-muted">
                Instagram / Facebook Shop (Meta catalog CSV):{' '}
                <code className="break-all text-forest">
                  {(process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001') +
                    `/api/feeds/meta-catalog.csv?slug=${encodeURIComponent(String(form.storeSlug || 'drytuch'))}`}
                </code>
              </p>
              <p className="text-xs text-muted">
                Meta: Commerce Manager → Catalog → Data sources → Scheduled fetch (CSV). Update
                Instagram / Facebook URLs under store social links after seed.
              </p>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={Boolean(form.googleShoppingEnabled)}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, googleShoppingEnabled: e.target.checked }))
                  }
                />
                Google Shopping enabled
              </label>
              {field('brandName', 'Brand name (Shopping / JSON-LD)')}
              {field('googleMerchantId', 'Google Merchant ID')}
              {field('googleSiteVerification', 'Search Console verification token')}
              {field('googleAnalyticsId', 'GA4 ID (G-…)')}
              {field('googleAdsId', 'Google Ads tag ID (AW-…)', 'text', 'Google Ads → Goals → Conversions → Tag setup')}
              {field('googleAdsPurchaseLabel', 'Google Ads Purchase conversion label', 'text', 'The part after AW-…/ in send_to')}
              {field('metaPixelId', 'Meta Pixel ID', 'text', 'e.g. 1616560050078753')}
              <label className="block text-sm">
                <span className="mb-1 block text-muted">Meta CAPI access token</span>
                <input
                  type="password"
                  value={String(form.metaAccessToken ?? '')}
                  onChange={(e) => setForm((f) => ({ ...f, metaAccessToken: e.target.value }))}
                  placeholder="Events Manager → Settings → Conversions API"
                  className="w-full rounded-xl border border-forest/15 bg-white/70 px-3 py-2"
                />
                <p className="mt-1 text-xs text-muted">
                  Server-side Purchase events. Leave blank to keep saved token. Or set
                  META_CAPI_ACCESS_TOKEN on the API server.
                </p>
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={Boolean(form.metaCatalogEnabled)}
                  onChange={(e) => setForm((f) => ({ ...f, metaCatalogEnabled: e.target.checked }))}
                />
                Meta catalog / Instagram Shop enabled
              </label>
              <p className="text-xs text-muted">
                Meta catalog feed:{' '}
                <code className="break-all text-forest">
                  {(process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001') +
                    `/api/feeds/meta-catalog.csv?slug=${encodeURIComponent(String(form.storeSlug || 'drytuch'))}`}
                </code>
              </p>
              {field(
                'ecommerceWarehouseId',
                'Ecommerce warehouse UUID',
                'text',
                'Online orders deduct from this warehouse (set from SuperAdmin picker ideally)',
              )}
            </div>
          </SettingsScreen.Part>
          <SettingsScreen.Part id="contact" active={section}>
            <div className="space-y-4 rounded-2xl border border-forest/10 bg-white/60 p-6">
              <h2 className="font-display text-lg text-forest">Contact</h2>
              {field('supportEmail', 'Support email', 'email')}
              {field('supportPhone', 'Support phone')}
              {field('address', 'Address')}

              <h2 className="pt-4 font-display text-lg text-forest">WhatsApp (orders)</h2>
              <p className="text-xs text-muted">
                Order confirm / shipped templates use tenant WhatsApp keys if set, otherwise global{' '}
                <code>WHATSAPP_*</code> env. Save keys below, then sync templates.
              </p>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={Boolean(form.whatsappEnabled)}
                  onChange={(e) => setForm((f) => ({ ...f, whatsappEnabled: e.target.checked }))}
                />
                Prefer tenant WhatsApp Cloud API
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                {field('whatsappPhoneNumberId', 'Phone Number ID')}
                {field('whatsappBusinessAccountId', 'Business Account ID (WABA)')}
                {field('whatsappApiVersion', 'API version', 'text', 'v21.0')}
                <label className="text-xs text-muted sm:col-span-2">
                  Access token (leave blank to keep)
                  <input
                    type="password"
                    value={String(form.whatsappAccessToken ?? '')}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, whatsappAccessToken: e.target.value }))
                    }
                    className="mt-1 w-full rounded-xl border border-forest/15 bg-sand px-3 py-2 text-sm"
                    autoComplete="off"
                  />
                </label>
              </div>
              <button
                type="button"
                className="rounded-xl border border-forest/20 px-4 py-2 text-sm font-semibold text-forest"
                onClick={() => {
                  adminApi
                    .ensureWhatsAppTemplates()
                    .then((r) => toast.success(r.message || 'Templates synced'))
                    .catch((e) => toast.error(e instanceof ApiError ? e.message : 'Sync failed'));
                }}
              >
                Sync / request order templates
              </button>

              <div className="mt-4 rounded-2xl border border-forest/10 bg-meadow/20 p-4">
                <p className="font-semibold text-forest">Abandoned checkout recovery</p>
                <p className="mt-1 text-xs text-muted">
                  If customer starts checkout but payment is not completed, send a WhatsApp reminder
                  with product link and track/pay URL (Meta template{' '}
                  <code>gumasta_order_abandoned</code> — sync templates above).
                </p>
                <label className="mt-3 flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={Boolean(form.whatsappAbandonedEnabled)}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, whatsappAbandonedEnabled: e.target.checked }))
                    }
                  />
                  Send recovery WhatsApp for unpaid orders
                </label>
                <label className="mt-3 block text-xs text-muted">
                  Wait before sending (minutes)
                  <input
                    type="number"
                    min={5}
                    max={1440}
                    value={Number(form.whatsappAbandonedDelayMinutes ?? 30)}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        whatsappAbandonedDelayMinutes: Number(e.target.value) || 30,
                      }))
                    }
                    className="mt-1 w-full max-w-[8rem] rounded-xl border border-forest/15 bg-white px-3 py-2 text-sm"
                  />
                </label>
              </div>
            </div>
          </SettingsScreen.Part>
          <SettingsScreen.Part id="custom" active={section}>
            <div className="space-y-4 rounded-2xl border border-forest/10 bg-white/60 p-6">
              <AdminCustomOrderSettings
                form={form}
                setForm={setForm}
                storeSlug={slug}
                storeAddress={String(form.address ?? '')}
                storePhone={String(form.supportPhone ?? '')}
                rawConfig={
                  form.customOrderConfig
                    ? JSON.parse(String(form.customOrderConfig))
                    : data?.settings?.customOrderConfig
                }
              />
            </div>
          </SettingsScreen.Part>
          <SettingsScreen.Part id="payments" active={section}>
            <div className="space-y-4 rounded-2xl border border-forest/10 bg-white/60 p-6">
              <h2 className="font-display text-lg text-forest">Checkout</h2>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={Boolean(form.codEnabled)}
                  onChange={(e) => setForm((f) => ({ ...f, codEnabled: e.target.checked }))}
                />
                COD enabled
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={Boolean(form.isLive)}
                  onChange={(e) => setForm((f) => ({ ...f, isLive: e.target.checked }))}
                />
                Store is live
              </label>
            </div>
          </SettingsScreen.Part>

          {section && MAIN_FORM_SECTIONS.has(section) ? (
            <div className="adm-savebar">
              <button
                type="submit"
                disabled={save.isPending}
                className="w-full rounded-full bg-forest py-3 text-sm font-semibold text-sand disabled:opacity-60"
              >
                {save.isPending ? 'Saving…' : 'Save changes'}
              </button>
            </div>
          ) : null}
        </form>

        <SettingsScreen.Part id="delivery" active={section}>
          <DelhiveryEcomSettings />
        </SettingsScreen.Part>
        <SettingsScreen.Part id="sameday" active={section}>
          <SameDaySettings />
        </SettingsScreen.Part>
      </div>
    </div>
  );
}

function ThemePicker({
  businessType,
  themeKey,
  activeLabel,
  onBusinessType,
  onTheme,
}: {
  businessType: string;
  themeKey: string;
  activeLabel: string;
  onBusinessType: (id: string) => void;
  onTheme: (key: StoreSkinId | '') => void;
}) {
  const recommended = BUSINESS_TYPES.find((b) => b.id === businessType)?.skins ?? [];
  const all = Object.values(THEME_BRAND_PRESETS);
  const ordered = [
    ...all.filter((p) => recommended.includes(p.id)),
    ...all.filter((p) => !recommended.includes(p.id)),
  ];
  return (
    <div>
      <p className="text-xs font-semibold text-forest">Shop theme: {activeLabel}</p>
      <label className="mt-3 block text-sm">
        <span className="mb-1.5 block text-muted">Business type</span>
        <select
          value={businessType}
          onChange={(e) => onBusinessType(e.target.value)}
          className="h-11 w-full rounded-xl border border-forest/15 bg-white px-3"
        >
          <option value="">Choose your business type</option>
          {BUSINESS_TYPES.map((b) => (
            <option key={b.id} value={b.id}>
              {b.label}
            </option>
          ))}
        </select>
      </label>
      <div
        className="mt-3 grid gap-2 sm:grid-cols-2"
        role="radiogroup"
        aria-label="Storefront theme"
      >
        <button
          type="button"
          role="radio"
          aria-checked={!themeKey}
          onClick={() => onTheme('')}
          className={`rounded-xl border px-3 py-2.5 text-left text-xs ${!themeKey ? 'border-forest bg-white' : 'border-forest/10 bg-white/60'}`}
        >
          <span className="block font-semibold text-forest">Automatic</span>
          <span className="text-muted">Picked from your store address, as before.</span>
        </button>
        {ordered.map((p) => {
          const on = themeKey === p.id;
          return (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onTheme(p.id)}
              className={`flex gap-3 rounded-xl border px-3 py-2.5 text-left text-xs ${on ? 'border-forest bg-white' : 'border-forest/10 bg-white/60'}`}
            >
              <span className="mt-0.5 flex shrink-0 -space-x-1.5">
                <span
                  className="h-5 w-5 rounded-full ring-2 ring-white"
                  style={{ background: p.primaryColor }}
                />
                <span
                  className="h-5 w-5 rounded-full ring-2 ring-white"
                  style={{ background: p.secondaryColor }}
                />
              </span>
              <span>
                <span className="block font-semibold text-forest">
                  {p.label}
                  {recommended[0] === p.id ? (
                    <span className="ml-1.5 text-leaf">Recommended</span>
                  ) : null}
                </span>
                <span className="text-muted">{p.blurb}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
