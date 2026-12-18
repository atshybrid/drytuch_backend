'use client';

import { FormEvent, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { platformApi } from '@/lib/api/platform';
import { ApiError } from '@/lib/api/client';

const SPA_SALON = 'SPA_SALON';
const WORKSPACE_RENT = 'WORKSPACE_RENT';

export default function CreateTenantPage() {
  const router = useRouter();
  const industriesQ = useQuery({
    queryKey: ['sa-industries'],
    queryFn: () => platformApi.industries(),
  });
  const plansQ = useQuery({
    queryKey: ['sa-plans'],
    queryFn: () => platformApi.plans(),
  });

  const freePlanId = useMemo(
    () => (plansQ.data ?? []).find((p) => p.code === 'FREE_TEST')?.id ?? '',
    [plansQ.data],
  );

  const [form, setForm] = useState({
    industryId: '',
    businessName: '',
    hasGst: false,
    gstin: '',
    pan: '',
    mobile: '',
    email: '',
    planId: '',
    // Admin login (all industries)
    adminMobile: '',
    adminMpin: '1947',
    adminPassword: '',
    // Salon-only extras
    salonSlug: '',
    seedStarterMenu: true,
    bookingEnabled: true,
    // Workspace-only extras
    workspaceSlug: 'daxinspace',
    workspaceDomain: 'daxinspace.com',
    seedStarterUnits: true,
  });
  const [loading, setLoading] = useState(false);

  const selectedIndustry = useMemo(
    () => (industriesQ.data ?? []).find((i) => i.id === form.industryId),
    [industriesQ.data, form.industryId],
  );
  const isSalon = selectedIndustry?.code === SPA_SALON;
  const isWorkspace = selectedIndustry?.code === WORKSPACE_RENT;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form.adminMobile) {
      toast.error('Admin login mobile required');
      return;
    }
    if (!/^\d{4,6}$/.test(form.adminMpin)) {
      toast.error('Admin MPIN must be 4–6 digits');
      return;
    }
    setLoading(true);
    try {
      const tenant = (await platformApi.createTenant({
        industryId: form.industryId,
        businessName: form.businessName,
        hasGst: form.hasGst,
        ...(form.hasGst && form.gstin ? { gstin: form.gstin.toUpperCase() } : {}),
        ...(form.pan ? { pan: form.pan.toUpperCase() } : {}),
        mobile: form.mobile || form.adminMobile,
        email: form.email,
      })) as { id?: string };

      const id = tenant?.id;
      if (!id) throw new Error('Tenant id missing');

      if (form.planId) {
        try {
          await platformApi.createSubscription({
            tenantId: id,
            planId: form.planId,
            status: 'TRIAL',
            startDate: new Date().toISOString(),
          });
        } catch {
          toast.message('Tenant created — assign subscription from tenant page');
        }
      }

      if (isSalon) {
        try {
          const prov = (await platformApi.provisionSalon(id, {
            slug: form.salonSlug || undefined,
            adminMobile: form.adminMobile,
            adminMpin: form.adminMpin,
            adminEmail: form.email,
            seedStarterMenu: form.seedStarterMenu,
            bookingEnabled: form.bookingEnabled,
          })) as { credentials?: { mobile: string; mpin: string; bookingUrl: string } };
          toast.success(
            `Salon ready · Login ${prov.credentials?.mobile} / MPIN ${prov.credentials?.mpin}`,
            { duration: 8000 },
          );
        } catch (err) {
          toast.error(
            err instanceof ApiError
              ? err.message
              : 'Tenant created but salon provisioning failed — provision from tenant page',
          );
        }
      } else if (isWorkspace) {
        try {
          const prov = (await platformApi.provisionWorkspace(id, {
            slug: form.workspaceSlug || undefined,
            customDomain: form.workspaceDomain.trim() || null,
            adminMobile: form.adminMobile,
            adminMpin: form.adminMpin,
            adminEmail: form.email,
            seedStarterUnits: form.seedStarterUnits,
          })) as { credentials?: { mobile: string; mpin: string; publicUrl: string } };
          toast.success(
            `Workspace ready · ${prov.credentials?.mobile} / MPIN ${prov.credentials?.mpin}`,
            { duration: 8000 },
          );
        } catch (err) {
          toast.error(
            err instanceof ApiError
              ? err.message
              : 'Tenant created but workspace provisioning failed — provision from tenant page',
          );
        }
      } else {
        try {
          const prov = await platformApi.provisionStoreAdmin(id, {
            adminMobile: form.adminMobile,
            adminMpin: form.adminMpin,
            adminEmail: form.email,
            adminPassword: form.adminPassword || undefined,
          });
          toast.success(
            `Store ready · ${prov.credentials.mobile} / MPIN ${prov.credentials.mpin} · ${prov.credentials.email} / ${prov.credentials.password}`,
            { duration: 12000 },
          );
        } catch (err) {
          toast.error(
            err instanceof ApiError
              ? err.message
              : 'Tenant created but admin provisioning failed — use tenant page',
          );
        }
      }

      router.replace(`/superadmin/tenants/${id}`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Create failed');
    } finally {
      setLoading(false);
    }
  }

  const field = (
    key: keyof typeof form,
    label: string,
    type = 'text',
    extra?: Record<string, string>,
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
              type === 'checkbox'
                ? (e.target as HTMLInputElement).checked
                : e.target.value,
          }))
        }
        className="w-full rounded-xl border border-slate-200 px-3 py-2.5 outline-hidden ring-slate-300 focus:ring-2"
        {...extra}
      />
    </label>
  );

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div>
        <Link href="/superadmin/tenants" className="text-sm text-slate-500 hover:text-slate-900">
          ← Tenants
        </Link>
        <h1 className="mt-2 text-2xl font-semibold text-slate-900">Create tenant</h1>
        <p className="mt-1 text-sm text-slate-500">
          Onboard a business and set admin mobile + MPIN (and email password for stores).
        </p>
      </div>

      <form onSubmit={onSubmit} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
        <label className="block text-sm">
          <span className="mb-1.5 block text-slate-500">Industry</span>
          <select
            required
            value={form.industryId}
            onChange={(e) => setForm((f) => ({ ...f, industryId: e.target.value }))}
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5"
          >
            <option value="">Select industry</option>
            {(industriesQ.data ?? []).map((ind) => (
              <option key={ind.id} value={ind.id}>
                {ind.name} ({ind.code})
              </option>
            ))}
          </select>
        </label>

        {field('businessName', 'Business name', 'text', { required: 'true' })}
        {field('email', 'Business / admin email', 'email', { required: 'true' })}
        {field('mobile', 'Business mobile (optional)', 'text', {
          pattern: '[6-9][0-9]{9}',
        })}

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.hasGst}
            onChange={(e) => setForm((f) => ({ ...f, hasGst: e.target.checked }))}
          />
          GST registered
        </label>
        {form.hasGst ? field('gstin', 'GSTIN', 'text', { required: 'true' }) : null}
        {field('pan', 'PAN (optional)')}

        <label className="block text-sm">
          <span className="mb-1.5 block text-slate-500">Subscription plan (recommended)</span>
          <select
            value={form.planId}
            onChange={(e) => setForm((f) => ({ ...f, planId: e.target.value }))}
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5"
          >
            <option value="">Skip for now</option>
            {(plansQ.data ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} — ₹{p.price}
                {p.code === 'FREE_TEST' ? ' (testing)' : '/mo'}
              </option>
            ))}
          </select>
          {freePlanId && !form.planId && (
            <button
              type="button"
              className="mt-2 text-xs font-medium text-emerald-700 underline"
              onClick={() => setForm((f) => ({ ...f, planId: freePlanId }))}
            >
              Use Free Test plan (₹0)
            </button>
          )}
        </label>

        <section className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
          <h2 className="font-semibold text-emerald-900">Admin login credentials</h2>
          <p className="text-xs text-emerald-800">
            Required for tenant sign-in. Store admins: mobile+MPIN or email+password. Salon desk:
            mobile+MPIN.
          </p>
          {field('adminMobile', 'Admin login mobile', 'text', {
            required: 'true',
            pattern: '[6-9][0-9]{9}',
          })}
          {field('adminMpin', 'Admin MPIN (4–6 digits)', 'text', {
            required: 'true',
            minLength: '4',
            maxLength: '6',
          })}
          {!isSalon &&
            !isWorkspace &&
            field('adminPassword', 'Admin password (optional — default Store@{mpin})', 'text', {
              placeholder: 'Leave blank for Store@{mpin}',
            })}
        </section>

        {isSalon && (
          <section className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/60 p-4">
            <h2 className="font-semibold text-amber-900">Spa & Salon extras</h2>
            <p className="text-xs text-amber-800">
              Booking slug, starter menu & rooms — admin mobile/MPIN above are used for desk login.
            </p>
            {field('salonSlug', 'Booking slug (optional)', 'text', {
              placeholder: 'glow-spa',
              pattern: '[a-z0-9-]+',
            })}
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.seedStarterMenu}
                onChange={(e) =>
                  setForm((f) => ({ ...f, seedStarterMenu: e.target.checked }))
                }
              />
              Seed starter menu (3 services + 2 rooms)
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.bookingEnabled}
                onChange={(e) =>
                  setForm((f) => ({ ...f, bookingEnabled: e.target.checked }))
                }
              />
              Public online booking enabled
            </label>
          </section>
        )}

        {isWorkspace && (
          <section className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/60 p-4">
            <h2 className="font-semibold text-blue-900">Workspace rent extras</h2>
            <p className="text-xs text-blue-800">
              Demo domain housefirst.in — buildings, units & SFT tariffs.
            </p>
            {field('workspaceSlug', 'Slug', 'text', {
              placeholder: 'housefirst',
              pattern: '[a-z0-9-]+',
            })}
            {field('workspaceDomain', 'Custom domain', 'text', {
              placeholder: 'housefirst.in',
            })}
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.seedStarterUnits}
                onChange={(e) =>
                  setForm((f) => ({ ...f, seedStarterUnits: e.target.checked }))
                }
              />
              Seed starter building & sample units
            </label>
          </section>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-xl bg-slate-900 py-3 text-sm font-semibold text-white disabled:opacity-50"
        >
          {loading ? 'Creating…' : 'Create tenant & provision admin'}
        </button>
      </form>
    </div>
  );
}
