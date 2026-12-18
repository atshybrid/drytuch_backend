'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink } from 'lucide-react';
import { toast } from 'sonner';
import { platformApi } from '@/lib/api/platform';
import { ApiError } from '@/lib/api/client';

type Props = { tenantId: string; businessName: string };

export function SalonTenantPanel({ tenantId, businessName }: Props) {
  const qc = useQueryClient();
  const salonQ = useQuery({
    queryKey: ['sa-salon', tenantId],
    queryFn: () => platformApi.salon(tenantId),
  });

  const data = salonQ.data as Record<string, unknown> | undefined;
  const provisioned = Boolean(data?.provisioned);
  const settings = data?.settings as Record<string, unknown> | undefined;
  const admin = data?.admin as Record<string, unknown> | undefined;
  const stats = data?.stats as Record<string, number> | undefined;
  const urls = data?.urls as Record<string, string> | undefined;

  const [provForm, setProvForm] = useState({
    adminMobile: '',
    adminMpin: '2468',
    salonSlug: '',
    seedStarterMenu: true,
    bookingEnabled: true,
  });

  const [salonForm, setSalonForm] = useState({
    salonName: businessName,
    slug: '',
    customDomain: '',
    tagline: '',
    bookingEnabled: true,
    primaryColor: '#1F4D3A',
    accentColor: '#C4A484',
    openTime: '10:00',
    closeTime: '21:00',
  });

  useEffect(() => {
    if (settings) {
      setSalonForm({
        salonName: String(settings.salonName ?? businessName),
        slug: String(settings.slug ?? ''),
        customDomain: String(settings.customDomain ?? ''),
        tagline: String(settings.tagline ?? ''),
        bookingEnabled: Boolean(settings.bookingEnabled),
        primaryColor: String(settings.primaryColor ?? '#1F4D3A'),
        accentColor: String(settings.accentColor ?? '#C4A484'),
        openTime: String(settings.openTime ?? '10:00'),
        closeTime: String(settings.closeTime ?? '21:00'),
      });
    }
  }, [settings, businessName]);

  const provision = useMutation({
    mutationFn: () =>
      platformApi.provisionSalon(tenantId, {
        slug: provForm.salonSlug || undefined,
        adminMobile: provForm.adminMobile,
        adminMpin: provForm.adminMpin,
        seedStarterMenu: provForm.seedStarterMenu,
        bookingEnabled: provForm.bookingEnabled,
      }),
    onSuccess: (res) => {
      const cred = (res as { credentials?: { mobile: string; mpin: string } }).credentials;
      toast.success(`Salon provisioned · ${cred?.mobile} / MPIN ${cred?.mpin}`, {
        duration: 8000,
      });
      qc.invalidateQueries({ queryKey: ['sa-salon', tenantId] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Provision failed'),
  });

  const saveSalon = useMutation({
    mutationFn: () =>
      platformApi.updateSalonPlatform(tenantId, {
        ...salonForm,
        customDomain: salonForm.customDomain.trim() || null,
      }),
    onSuccess: () => {
      toast.success('Salon settings saved');
      qc.invalidateQueries({ queryKey: ['sa-salon', tenantId] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Save failed'),
  });

  if (salonQ.isLoading) {
    return (
      <section className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-6">
        <p className="text-sm text-slate-500">Loading salon setup…</p>
      </section>
    );
  }

  if (!provisioned) {
    return (
      <section className="space-y-4 rounded-2xl border border-amber-200 bg-amber-50/50 p-6">
        <div>
          <h2 className="text-lg font-semibold text-amber-950">Salon not provisioned</h2>
          <p className="mt-1 text-sm text-amber-900">
            Assign a subscription above, then provision desk login + booking slug.
          </p>
        </div>
        <form
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            if (!provForm.adminMobile) return toast.error('Admin mobile required');
            provision.mutate();
          }}
        >
          <label className="text-sm">
            <span className="mb-1 block text-slate-600">Admin mobile</span>
            <input
              required
              pattern="[6-9][0-9]{9}"
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5"
              value={provForm.adminMobile}
              onChange={(e) => setProvForm({ ...provForm, adminMobile: e.target.value })}
            />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-slate-600">Admin MPIN</span>
            <input
              required
              minLength={4}
              maxLength={6}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5"
              value={provForm.adminMpin}
              onChange={(e) => setProvForm({ ...provForm, adminMpin: e.target.value })}
            />
          </label>
          <label className="text-sm sm:col-span-2">
            <span className="mb-1 block text-slate-600">Booking slug (optional)</span>
            <input
              pattern="[a-z0-9-]+"
              placeholder="my-spa"
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5"
              value={provForm.salonSlug}
              onChange={(e) => setProvForm({ ...provForm, salonSlug: e.target.value })}
            />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={provForm.seedStarterMenu}
              onChange={(e) =>
                setProvForm({ ...provForm, seedStarterMenu: e.target.checked })
              }
            />
            Seed starter menu & rooms
          </label>
          <button
            type="submit"
            disabled={provision.isPending}
            className="rounded-xl bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white sm:col-span-2"
          >
            {provision.isPending ? 'Provisioning…' : 'Provision salon'}
          </button>
        </form>
      </section>
    );
  }

  return (
    <section className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-emerald-950">Spa & Salon</h2>
          <p className="mt-1 text-sm text-emerald-900">
            Desk · billing · HRM · public booking — SaaS tenant
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <a
            href="/salon/login"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-800 px-3 py-1.5 font-medium text-white"
          >
            Open desk <ExternalLink size={12} />
          </a>
          {urls?.booking && (
            <a
              href={urls.booking}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 font-medium text-emerald-900"
            >
              Public booking <ExternalLink size={12} />
            </a>
          )}
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <div className="rounded-xl bg-white px-3 py-2 ring-1 ring-emerald-100">
          <dt className="text-slate-500">Services</dt>
          <dd className="font-semibold">{stats?.services ?? 0}</dd>
        </div>
        <div className="rounded-xl bg-white px-3 py-2 ring-1 ring-emerald-100">
          <dt className="text-slate-500">Staff</dt>
          <dd className="font-semibold">{stats?.staff ?? 0}</dd>
        </div>
        <div className="rounded-xl bg-white px-3 py-2 ring-1 ring-emerald-100">
          <dt className="text-slate-500">Clients</dt>
          <dd className="font-semibold">{stats?.clients ?? 0}</dd>
        </div>
        <div className="rounded-xl bg-white px-3 py-2 ring-1 ring-emerald-100">
          <dt className="text-slate-500">Rooms</dt>
          <dd className="font-semibold">{stats?.rooms ?? 0}</dd>
        </div>
      </dl>

      {admin && (
        <p className="text-sm text-slate-700">
          Admin login: <strong>{String(admin.mobile)}</strong> (MPIN set at provision)
        </p>
      )}

      <form
        className="grid gap-3 sm:grid-cols-2"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          saveSalon.mutate();
        }}
      >
        <label className="text-sm">
          <span className="mb-1 block text-slate-600">Salon name</span>
          <input
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5"
            value={salonForm.salonName}
            onChange={(e) => setSalonForm({ ...salonForm, salonName: e.target.value })}
          />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-slate-600">Booking slug</span>
          <input
            pattern="[a-z0-9-]+"
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5"
            value={salonForm.slug}
            onChange={(e) => setSalonForm({ ...salonForm, slug: e.target.value })}
          />
        </label>
        <label className="text-sm sm:col-span-2">
          <span className="mb-1 block text-slate-600">Custom domain</span>
          <input
            placeholder="book.myspa.com"
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5"
            value={salonForm.customDomain}
            onChange={(e) => setSalonForm({ ...salonForm, customDomain: e.target.value })}
          />
        </label>
        <label className="text-sm sm:col-span-2">
          <span className="mb-1 block text-slate-600">Tagline</span>
          <input
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5"
            value={salonForm.tagline}
            onChange={(e) => setSalonForm({ ...salonForm, tagline: e.target.value })}
          />
        </label>
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input
            type="checkbox"
            checked={salonForm.bookingEnabled}
            onChange={(e) =>
              setSalonForm({ ...salonForm, bookingEnabled: e.target.checked })
            }
          />
          Online booking enabled
        </label>
        <button
          type="submit"
          disabled={saveSalon.isPending}
          className="rounded-xl bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white sm:col-span-2"
        >
          {saveSalon.isPending ? 'Saving…' : 'Save salon settings'}
        </button>
      </form>
    </section>
  );
}
