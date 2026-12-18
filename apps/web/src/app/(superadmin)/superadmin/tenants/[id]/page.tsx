'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Upload, X, ExternalLink } from 'lucide-react';
import { API_URL } from '@/lib/api/client';
import { platformApi } from '@/lib/api/platform';
import { ApiError } from '@/lib/api/client';
import { SafeImage } from '@/components/ui/safe-image';
import { SalonTenantPanel } from '@/components/superadmin/salon-tenant-panel';
import { WorkspaceTenantPanel } from '@/components/superadmin/workspace-tenant-panel';
import { StoreAdminPanel } from '@/components/superadmin/store-admin-panel';
import { themeBrandPreset } from '@/lib/store-theme';

type Wh = {
  id: string;
  name: string;
  code: string;
  branch?: { id: string; name: string; code: string } | null;
};

export default function SuperAdminTenantSettingsPage() {
  const params = useParams();
  const tenantId = String(params.id);
  const qc = useQueryClient();
  const logoRef = useRef<HTMLInputElement>(null);
  const favRef = useRef<HTMLInputElement>(null);

  const tenantQ = useQuery({
    queryKey: ['sa-tenant', tenantId],
    queryFn: () => platformApi.tenant(tenantId),
  });
  const storeQ = useQuery({
    queryKey: ['sa-store', tenantId],
    queryFn: () => platformApi.store(tenantId),
  });
  const industriesQ = useQuery({
    queryKey: ['sa-industries'],
    queryFn: () => platformApi.industries(),
  });
  const plansQ = useQuery({
    queryKey: ['sa-plans'],
    queryFn: () => platformApi.plans(),
  });
  const subQ = useQuery({
    queryKey: ['sa-sub', tenantId],
    queryFn: async () => {
      try {
        return await platformApi.tenantSubscription(tenantId);
      } catch {
        return null;
      }
    },
  });

  const [form, setForm] = useState({
    businessName: '',
    industryId: '',
    status: 'ACTIVE',
    storeName: '',
    storeSlug: '',
    customDomain: '',
    logoUrl: '',
    faviconUrl: '',
    primaryColor: '#1B4332',
    secondaryColor: '#40916C',
    isLive: false,
    supportEmail: '',
    supportPhone: '',
    address: '',
    freeShippingMin: 499,
    shippingFee: 49,
    metaTitle: '',
    metaDescription: '',
    salesChannel: 'HYBRID',
    ecommerceWarehouseId: '',
    brandName: '',
        googleShoppingEnabled: false,
    googleMerchantId: '',
    googleSiteVerification: '',
    googleAnalyticsId: '',
    googleClientId: '',
    digitalMarketingEnabled: false,
    metaCatalogEnabled: false,
    metaPixelId: '',
    metaCatalogId: '',
    metaAccessToken: '',
    googleContentApiKey: '',
    codEnabled: false,
  });
  const [subForm, setSubForm] = useState({ planId: '', status: 'TRIAL' });
  const [uploading, setUploading] = useState<'logo' | 'favicon' | null>(null);

  useEffect(() => {
    const t = tenantQ.data;
    const s = storeQ.data?.store as Record<string, unknown> | undefined;
    if (!t && !s) return;
    const preset = themeBrandPreset({ slug: String(s?.storeSlug ?? '') });
    setForm((f) => ({
      ...f,
      businessName: t?.businessName ?? f.businessName,
      industryId:
        t?.industryId ??
        (s?.industry as { id?: string } | undefined)?.id ??
        (s?.tenant as { industryId?: string } | undefined)?.industryId ??
        f.industryId,
      status: t?.status ?? f.status,
      storeName: String(s?.storeName ?? f.storeName),
      storeSlug: String(s?.storeSlug ?? f.storeSlug),
      customDomain: String(s?.customDomain ?? ''),
      logoUrl: String(s?.logoUrl ?? ''),
      faviconUrl: String(s?.faviconUrl ?? ''),
      primaryColor: String(s?.primaryColor ?? preset.primaryColor),
      secondaryColor: String(s?.secondaryColor ?? preset.secondaryColor),
      isLive: Boolean(s?.isLive),
      supportEmail: String(s?.supportEmail ?? ''),
      supportPhone: String(s?.supportPhone ?? ''),
      address: String(s?.address ?? ''),
      freeShippingMin: Number(s?.freeShippingMin ?? 499),
      shippingFee: Number(s?.shippingFee ?? 49),
      metaTitle: String(s?.metaTitle ?? ''),
      metaDescription: String(s?.metaDescription ?? ''),
      salesChannel: String(s?.salesChannel ?? 'HYBRID'),
      ecommerceWarehouseId: String(s?.ecommerceWarehouseId ?? ''),
      brandName: String(s?.brandName ?? ''),
      googleShoppingEnabled: Boolean(s?.googleShoppingEnabled),
      googleMerchantId: String(s?.googleMerchantId ?? ''),
      googleSiteVerification: String(s?.googleSiteVerification ?? ''),
      googleAnalyticsId: String(s?.googleAnalyticsId ?? ''),
      googleClientId: String(s?.googleClientId ?? ''),
      digitalMarketingEnabled: Boolean(s?.digitalMarketingEnabled),
      metaCatalogEnabled: Boolean(s?.metaCatalogEnabled),
      metaPixelId: String(s?.metaPixelId ?? ''),
      metaCatalogId: String(s?.metaCatalogId ?? ''),
      metaAccessToken: '',
      googleContentApiKey: '',
      codEnabled: Boolean(s?.codEnabled),
    }));
  }, [tenantQ.data, storeQ.data]);

  useEffect(() => {
    if (subQ.data?.planId) {
      setSubForm({
        planId: subQ.data.planId,
        status: subQ.data.status || 'TRIAL',
      });
    }
  }, [subQ.data]);

  const industries = industriesQ.data ?? [];
  const isSalonTenant =
    tenantQ.data?.industry?.code === 'SPA_SALON' ||
    industries.find((i) => i.id === form.industryId)?.code === 'SPA_SALON';
  const isWorkspaceTenant =
    tenantQ.data?.industry?.code === 'WORKSPACE_RENT' ||
    industries.find((i) => i.id === form.industryId)?.code === 'WORKSPACE_RENT';
  const isVerticalTenant = isSalonTenant || isWorkspaceTenant;

  const save = useMutation({
    mutationFn: async () => {
      await platformApi.updateTenant(tenantId, {
        businessName: form.businessName,
        industryId: form.industryId || undefined,
        status: form.status || undefined,
      });
      if (isVerticalTenant) return null;
      return platformApi.updateStore(tenantId, {
        storeName: form.storeName,
        storeSlug: form.storeSlug,
        customDomain: form.customDomain.trim() || null,
        logoUrl: form.logoUrl.trim() || null,
        faviconUrl: form.faviconUrl.trim() || null,
        primaryColor: form.primaryColor,
        secondaryColor: form.secondaryColor,
        isLive: form.isLive,
        supportEmail: form.supportEmail || null,
        supportPhone: form.supportPhone || null,
        address: form.address || null,
        freeShippingMin: form.freeShippingMin,
        shippingFee: form.shippingFee,
        metaTitle: form.metaTitle || null,
        metaDescription: form.metaDescription || null,
        salesChannel: form.salesChannel,
        ecommerceWarehouseId: form.ecommerceWarehouseId || null,
        brandName: form.brandName || null,
        googleShoppingEnabled: form.googleShoppingEnabled,
        googleMerchantId: form.googleMerchantId || null,
        googleSiteVerification: form.googleSiteVerification || null,
        googleAnalyticsId: form.googleAnalyticsId || null,
        googleClientId: form.googleClientId.trim() || null,
        digitalMarketingEnabled: form.digitalMarketingEnabled,
        metaCatalogEnabled: form.metaCatalogEnabled,
        metaPixelId: form.metaPixelId || null,
        metaCatalogId: form.metaCatalogId || null,
        ...(form.metaAccessToken.trim()
          ? { metaAccessToken: form.metaAccessToken.trim() }
          : {}),
        ...(form.googleContentApiKey.trim()
          ? { googleContentApiKey: form.googleContentApiKey.trim() }
          : {}),
        codEnabled: form.codEnabled,
      });
    },
    onSuccess: () => {
      toast.success('Tenant settings saved');
      qc.invalidateQueries({ queryKey: ['sa-tenant', tenantId] });
      qc.invalidateQueries({ queryKey: ['sa-store', tenantId] });
      qc.invalidateQueries({ queryKey: ['sa-tenants'] });
      qc.invalidateQueries({ queryKey: ['sa-stores'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Save failed'),
  });

  const saveSub = useMutation({
    mutationFn: async () => {
      if (!subForm.planId) throw new Error('Select a plan');
      if (subQ.data?.id) {
        return platformApi.updateSubscription(subQ.data.id, {
          planId: subForm.planId,
          status: subForm.status,
        });
      }
      return platformApi.createSubscription({
        tenantId,
        planId: subForm.planId,
        status: subForm.status,
        startDate: new Date().toISOString(),
      });
    },
    onSuccess: () => {
      toast.success('Subscription saved');
      qc.invalidateQueries({ queryKey: ['sa-sub', tenantId] });
    },
    onError: (e) =>
      toast.error(e instanceof ApiError ? e.message : e instanceof Error ? e.message : 'Failed'),
  });

  async function upload(kind: 'logo' | 'favicon', files: FileList | null) {
    if (!files?.length) return;
    const file = Array.from(files).find((f) => f.type.startsWith('image/'));
    if (!file) {
      toast.error('Select an image');
      return;
    }
    setUploading(kind);
    try {
      const res = await platformApi.uploadImages(tenantId, [file]);
      const url = res.urls[0];
      if (!url) throw new Error('No URL');
      setForm((f) => ({
        ...f,
        [kind === 'logo' ? 'logoUrl' : 'faviconUrl']: url,
      }));
      toast.success('Uploaded');
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Upload failed');
    } finally {
      setUploading(null);
    }
  }

  if (tenantQ.isLoading || storeQ.isLoading) {
    return <p className="text-slate-500">Loading tenant…</p>;
  }

  const warehouses = ((storeQ.data?.store as { warehouses?: Wh[] } | undefined)
    ?.warehouses ?? []) as Wh[];
  const branches = ((storeQ.data?.store as { branches?: Array<{ id: string; name: string }> } | undefined)
    ?.branches ?? []);
  const feedPath =
    (storeQ.data?.store as { googleShoppingFeedUrl?: string } | undefined)
      ?.googleShoppingFeedUrl ||
    `/api/feeds/google-shopping.xml?slug=${encodeURIComponent(form.storeSlug || 'store')}`;
  const feedUrl = `${API_URL}${feedPath}`;
  const metaFeedPath =
    (storeQ.data?.store as { metaCatalogFeedUrl?: string } | undefined)
      ?.metaCatalogFeedUrl ||
    `/api/feeds/meta-catalog.csv?slug=${encodeURIComponent(form.storeSlug || 'store')}`;
  const metaFeedUrl = `${API_URL}${metaFeedPath}`;
  const hasMetaToken = Boolean(
    (storeQ.data?.store as { hasMetaAccessToken?: boolean } | undefined)
      ?.hasMetaAccessToken,
  );
  const hasGoogleKey = Boolean(
    (storeQ.data?.store as { hasGoogleContentApiKey?: boolean } | undefined)
      ?.hasGoogleContentApiKey,
  );

  const field = (
    key: keyof typeof form,
    label: string,
    type = 'text',
    hint?: string,
  ) => (
    <label className="block text-sm">
      <span className="mb-1.5 block text-slate-500">{label}</span>
      <input
        type={type}
        value={String(form[key] ?? '')}
        onChange={(e) =>
          setForm((f) => ({
            ...f,
            [key]:
              type === 'number' ? Number(e.target.value) : e.target.value,
          }))
        }
        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 outline-hidden ring-slate-300 focus:ring-2"
      />
      {hint ? <p className="mt-1 text-xs text-slate-400">{hint}</p> : null}
    </label>
  );

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <Link href="/superadmin/tenants" className="text-sm text-slate-500 hover:text-slate-900">
          ← All tenants
        </Link>
        <h1 className="mt-2 text-2xl font-semibold text-slate-900">
          {form.storeName || form.businessName || 'Tenant settings'}
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          {isSalonTenant
            ? 'Spa & Salon SaaS — subscription, desk login, booking slug & domain.'
            : isWorkspaceTenant
              ? 'Office & workspace lease — subscription, admin login, demo domain.'
              : 'Complete store setup — channel, warehouse, Google Shopping reach, SEO.'}
        </p>
      </div>

      {isSalonTenant ? (
        <SalonTenantPanel
          tenantId={tenantId}
          businessName={form.businessName || tenantQ.data?.businessName || ''}
        />
      ) : isWorkspaceTenant ? (
        <WorkspaceTenantPanel
          tenantId={tenantId}
          businessName={form.businessName || tenantQ.data?.businessName || ''}
        />
      ) : (
        <StoreAdminPanel
          tenantId={tenantId}
          defaultEmail={form.supportEmail || tenantQ.data?.email || ''}
          defaultMobile={
            form.supportPhone ||
            (tenantQ.data as { mobile?: string } | undefined)?.mobile ||
            ''
          }
        />
      )}

      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          save.mutate();
        }}
        className="space-y-6"
      >
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-lg font-semibold text-slate-900">Tenant</h2>
          {field('businessName', 'Business name')}
          <label className="block text-sm">
            <span className="mb-1.5 block text-slate-500">Industry</span>
            <select
              required
              value={form.industryId}
              onChange={(e) => setForm((f) => ({ ...f, industryId: e.target.value }))}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5"
            >
              <option value="">Select industry</option>
              {industries.map((ind) => (
                <option key={ind.id} value={ind.id}>
                  {ind.name} ({ind.code})
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="mb-1.5 block text-slate-500">Status</span>
            <select
              value={form.status}
              onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5"
            >
              {['ACTIVE', 'PENDING', 'INACTIVE', 'SUSPENDED'].map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
        </section>

        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-lg font-semibold text-slate-900">Subscription</h2>
          <p className="text-xs text-slate-500">
            {isVerticalTenant
              ? 'Required for vertical admin login. TRIAL or ACTIVE allows access.'
              : 'SaaS plan for this tenant.'}
          </p>
          <label className="block text-sm">
            <span className="mb-1.5 block text-slate-500">Status</span>
            <select
              value={subForm.status}
              onChange={(e) => setSubForm((f) => ({ ...f, status: e.target.value }))}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5"
            >
              {['TRIAL', 'ACTIVE', 'EXPIRED', 'CANCELLED', 'SUSPENDED'].map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          <select
            value={subForm.planId}
            onChange={(e) => setSubForm((f) => ({ ...f, planId: e.target.value }))}
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5"
          >
            <option value="">Select plan</option>
            {(plansQ.data ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} — ₹{p.price}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={saveSub.isPending}
            onClick={() => saveSub.mutate()}
            className="rounded-xl bg-slate-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {saveSub.isPending ? 'Saving…' : 'Save subscription'}
          </button>
        </section>

        {!isVerticalTenant && (
          <>
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-lg font-semibold text-slate-900">Sales channel</h2>
          <p className="text-xs text-slate-500">
            Simple model: pick one ecommerce warehouse for online orders. POS can still sell from
            any branch warehouse.
          </p>
          <label className="block text-sm">
            <span className="mb-1.5 block text-slate-500">How this tenant sells</span>
            <select
              value={form.salesChannel}
              onChange={(e) => setForm((f) => ({ ...f, salesChannel: e.target.value }))}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5"
            >
              <option value="PHYSICAL">Physical store only</option>
              <option value="ECOMMERCE">Ecommerce only</option>
              <option value="HYBRID">Physical + Ecommerce (recommended)</option>
            </select>
          </label>
          {(form.salesChannel === 'ECOMMERCE' || form.salesChannel === 'HYBRID') && (
            <label className="block text-sm">
              <span className="mb-1.5 block text-slate-500">Ecommerce fulfilment warehouse</span>
              <select
                value={form.ecommerceWarehouseId}
                onChange={(e) =>
                  setForm((f) => ({ ...f, ecommerceWarehouseId: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5"
              >
                <option value="">Select warehouse</option>
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({w.code})
                    {w.branch?.name ? ` · ${w.branch.name}` : ''}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-slate-400">
                Online orders deduct stock from this warehouse only. Branches:{' '}
                {branches.map((b) => b.name).join(', ') || 'none yet'}.
              </p>
            </label>
          )}
        </section>

        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-lg font-semibold text-slate-900">Store & domain</h2>
          {field('storeName', 'Store name')}
          {field('storeSlug', 'Store slug')}
          {field('customDomain', 'Custom domain', 'text', 'e.g. drytuch.com')}
          {field('brandName', 'Brand name (Shopping / SEO)')}
          {form.customDomain.trim() ? (
            <div className="rounded-xl bg-slate-50 px-4 py-3 text-xs ring-1 ring-slate-200">
              <p className="font-semibold text-slate-800">DNS pointing (Coolify)</p>
              <p className="mt-1 text-slate-600">
                At your domain registrar, point the store domain to the Coolify server:
              </p>
              <ul className="mt-2 space-y-1 font-mono text-caption text-slate-700">
                <li>
                  A &nbsp;&nbsp;{form.customDomain.trim()} → 168.144.69.31
                </li>
                <li>
                  A &nbsp;&nbsp;www (optional) → 168.144.69.31
                </li>
              </ul>
              <p className="mt-2 text-slate-500">
                After DNS propagates, Coolify Traefik issues HTTPS (Let&apos;s Encrypt). Host header
                resolves this tenant via custom domain.
              </p>
              <a
                href={`https://${form.customDomain.trim()}`}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-flex items-center gap-1 font-medium text-emerald-700 hover:underline"
              >
                Open https://{form.customDomain.trim()} <ExternalLink size={12} />
              </a>
            </div>
          ) : null}
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.isLive}
              onChange={(e) => setForm((f) => ({ ...f, isLive: e.target.checked }))}
            />
            Store is live
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.codEnabled}
              onChange={(e) => setForm((f) => ({ ...f, codEnabled: e.target.checked }))}
            />
            COD enabled
          </label>
        </section>

        <section className="space-y-4 rounded-2xl border border-violet-200 bg-violet-50/40 p-6">
          <h2 className="text-lg font-semibold text-slate-900">Digital Marketing</h2>
          <p className="text-xs text-slate-600">
            SuperAdmin unlocks Google Shopping + Meta Catalog feeds, Pixel, and API keys for this
            ecommerce tenant. Assign the <strong>Digital Marketing</strong> subscription plan for
            next-level reach. Keys are never shown again after save — leave blank to keep existing.
          </p>
          <label className="flex items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              checked={form.digitalMarketingEnabled}
              onChange={(e) =>
                setForm((f) => ({ ...f, digitalMarketingEnabled: e.target.checked }))
              }
            />
            Digital Marketing enabled for this tenant
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                checked={form.googleShoppingEnabled}
                onChange={(e) =>
                  setForm((f) => ({ ...f, googleShoppingEnabled: e.target.checked }))
                }
              />
              Google Shopping feed
            </label>
            <label className="flex items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                checked={form.metaCatalogEnabled}
                onChange={(e) =>
                  setForm((f) => ({ ...f, metaCatalogEnabled: e.target.checked }))
                }
              />
              Meta Catalog feed
            </label>
          </div>
          {field('googleMerchantId', 'Google Merchant Center ID')}
          {field(
            'googleSiteVerification',
            'Search Console verification token',
            'text',
            'content= value from Google site verification meta tag',
          )}
          {field('googleAnalyticsId', 'GA4 ID', 'text', 'e.g. G-XXXXXXXX')}
          {field(
            'googleClientId',
            'Google OAuth Client ID (Gmail login)',
            'text',
            '….apps.googleusercontent.com — shopper Continue with Google',
          )}
          {field('metaPixelId', 'Meta Pixel ID', 'text', 'e.g. 1234567890')}
          {field('metaCatalogId', 'Meta Catalog ID')}
          {field(
            'googleContentApiKey',
            hasGoogleKey ? 'Google Content API key (saved — paste to replace)' : 'Google Content API key',
            'password',
          )}
          {field(
            'metaAccessToken',
            hasMetaToken ? 'Meta access token (saved — paste to replace)' : 'Meta access token',
            'password',
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-white px-4 py-3 text-xs ring-1 ring-slate-200">
              <p className="font-semibold text-slate-800">Google product feed</p>
              <p className="mt-1 break-all text-slate-600">{feedUrl}</p>
              <a
                href={feedUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-flex items-center gap-1 font-medium text-violet-800 underline"
              >
                Open feed <ExternalLink size={12} />
              </a>
              <ol className="mt-2 list-decimal space-y-1 pl-4 text-slate-500">
                <li>Merchant Center → Products → Feeds</li>
                <li>Scheduled fetch → paste URL</li>
              </ol>
            </div>
            <div className="rounded-xl bg-white px-4 py-3 text-xs ring-1 ring-slate-200">
              <p className="font-semibold text-slate-800">Meta catalog feed</p>
              <p className="mt-1 break-all text-slate-600">{metaFeedUrl}</p>
              <a
                href={metaFeedUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-flex items-center gap-1 font-medium text-violet-800 underline"
              >
                Open CSV <ExternalLink size={12} />
              </a>
              <ol className="mt-2 list-decimal space-y-1 pl-4 text-slate-500">
                <li>Commerce Manager → Catalog → Data sources</li>
                <li>Scheduled fetch → paste CSV URL</li>
              </ol>
            </div>
          </div>
        </section>

        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-lg font-semibold text-slate-900">SEO</h2>
          {field('metaTitle', 'Store meta title')}
          <label className="block text-sm">
            <span className="mb-1.5 block text-slate-500">Meta description</span>
            <textarea
              value={form.metaDescription}
              onChange={(e) => setForm((f) => ({ ...f, metaDescription: e.target.value }))}
              rows={3}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5"
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            {field('freeShippingMin', 'Free shipping min (₹)', 'number')}
            {field('shippingFee', 'Shipping fee (₹)', 'number')}
          </div>
          {field('supportEmail', 'Support email', 'email')}
          {field('supportPhone', 'Support phone')}
          {field('address', 'Address')}
        </section>

        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-lg font-semibold text-slate-900">Logo & brand</h2>
          <input
            ref={logoRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => upload('logo', e.target.files)}
          />
          {form.logoUrl ? (
            <div className="flex items-center gap-3">
              <div className="relative h-14 w-14 overflow-hidden rounded-xl bg-slate-100">
                <SafeImage src={form.logoUrl} alt="" fill />
              </div>
              <button
                type="button"
                disabled={uploading === 'logo'}
                onClick={() => logoRef.current?.click()}
                className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs text-white"
              >
                Replace logo
              </button>
              <button
                type="button"
                onClick={() => setForm((f) => ({ ...f, logoUrl: '' }))}
                className="text-xs text-red-600"
              >
                <X size={14} />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => logoRef.current?.click()}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 py-8 text-sm text-slate-600"
            >
              <Upload size={18} /> Upload logo
            </button>
          )}
          <input
            ref={favRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => upload('favicon', e.target.files)}
          />
          <button
            type="button"
            onClick={() => favRef.current?.click()}
            className="text-sm text-slate-600 underline"
          >
            {uploading === 'favicon' ? 'Uploading…' : 'Upload favicon'}
          </button>
          <div className="grid gap-3 sm:grid-cols-2">
            {(() => {
              const preset = themeBrandPreset({ slug: form.storeSlug });
              return (
                <>
                  <p className="sm:col-span-2 text-xs text-slate-500">
                    Theme: <span className="font-medium text-slate-800">{preset.label}</span> —{' '}
                    {preset.blurb}{' '}
                    <button
                      type="button"
                      className="underline"
                      onClick={() =>
                        setForm((f) => ({
                          ...f,
                          primaryColor: preset.primaryColor,
                          secondaryColor: preset.secondaryColor,
                        }))
                      }
                    >
                      Reset to theme defaults
                    </button>
                  </p>
                  {field('primaryColor', preset.primaryLabel)}
                  {field('secondaryColor', preset.secondaryLabel)}
                </>
              );
            })()}
          </div>
        </section>
          </>
        )}

        <button
          type="submit"
          disabled={save.isPending}
          className="w-full rounded-xl bg-slate-900 py-3 text-sm font-semibold text-white disabled:opacity-50"
        >
          {save.isPending
            ? 'Saving…'
            : isVerticalTenant
              ? 'Save tenant'
              : 'Save all tenant settings'}
        </button>
      </form>
    </div>
  );
}
