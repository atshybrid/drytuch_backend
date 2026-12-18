'use client';

import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, KeyRound } from 'lucide-react';
import { toast } from 'sonner';
import { platformApi } from '@/lib/api/platform';
import { ApiError } from '@/lib/api/client';

type Props = {
  tenantId: string;
  defaultEmail?: string;
  defaultMobile?: string;
};

export function StoreAdminPanel({ tenantId, defaultEmail = '', defaultMobile = '' }: Props) {
  const qc = useQueryClient();
  const statusQ = useQuery({
    queryKey: ['sa-store-admin', tenantId],
    queryFn: () => platformApi.storeAdminStatus(tenantId),
  });

  const [form, setForm] = useState({
    adminMobile: defaultMobile.replace(/\D/g, '').slice(0, 10),
    adminMpin: '1947',
    adminEmail: defaultEmail,
    adminPassword: '',
  });
  const [lastCreds, setLastCreds] = useState<{
    mobile: string;
    mpin: string;
    email: string;
    password: string;
  } | null>(null);

  const provision = useMutation({
    mutationFn: () =>
      platformApi.provisionStoreAdmin(tenantId, {
        adminMobile: form.adminMobile,
        adminMpin: form.adminMpin,
        adminEmail: form.adminEmail || undefined,
        adminPassword: form.adminPassword || undefined,
      }),
    onSuccess: (res) => {
      const c = res.credentials;
      setLastCreds(c);
      toast.success(
        `Admin ready · ${c.mobile} / MPIN ${c.mpin} · email ${c.email}`,
        { duration: 10000 },
      );
      qc.invalidateQueries({ queryKey: ['sa-store-admin', tenantId] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Provision failed'),
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!/^[6-9]\d{9}$/.test(form.adminMobile)) {
      toast.error('Valid 10-digit admin mobile required');
      return;
    }
    if (!/^\d{4,6}$/.test(form.adminMpin)) {
      toast.error('MPIN must be 4–6 digits');
      return;
    }
    provision.mutate();
  }

  const admins = statusQ.data?.admins ?? [];
  const provisioned = Boolean(statusQ.data?.provisioned);

  return (
    <section className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold text-emerald-950">
            <KeyRound size={18} />
            Tenant admin login
          </h2>
          <p className="mt-1 text-sm text-emerald-900/70">
            Set mobile + MPIN and email + password. Share these with the store owner — they sign
            in at <span className="font-mono">/admin/login</span> or{' '}
            <span className="font-mono">/login</span>.
          </p>
        </div>
        <a
          href="/login?as=tenant"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 underline"
        >
          Open login portal <ExternalLink size={12} />
        </a>
      </div>

      {statusQ.isLoading ? (
        <p className="text-sm text-slate-500">Loading admin status…</p>
      ) : (
        <div className="rounded-xl border border-emerald-200/80 bg-white/80 p-3 text-sm">
          <p className="font-medium text-slate-800">
            Status:{' '}
            <span className={provisioned ? 'text-emerald-700' : 'text-amber-700'}>
              {provisioned ? 'MPIN provisioned' : 'Not provisioned yet'}
            </span>
          </p>
          {admins.length === 0 ? (
            <p className="mt-1 text-slate-500">No tenant users yet.</p>
          ) : (
            <ul className="mt-2 space-y-1 text-slate-600">
              {admins.map((a) => (
                <li key={a.id} className="font-mono text-xs">
                  {a.email}
                  {a.mobile ? ` · ${a.mobile}` : ''}
                  {a.hasMpin ? ' · MPIN ✓' : ' · no MPIN'}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <form onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm sm:col-span-1">
          <span className="mb-1.5 block text-slate-500">Admin mobile</span>
          <input
            required
            inputMode="numeric"
            value={form.adminMobile}
            onChange={(e) =>
              setForm((f) => ({
                ...f,
                adminMobile: e.target.value.replace(/\D/g, '').slice(0, 10),
              }))
            }
            pattern="[6-9][0-9]{9}"
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5"
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block text-slate-500">Admin MPIN (4–6 digits)</span>
          <input
            required
            inputMode="numeric"
            value={form.adminMpin}
            onChange={(e) =>
              setForm((f) => ({
                ...f,
                adminMpin: e.target.value.replace(/\D/g, '').slice(0, 6),
              }))
            }
            pattern="[0-9]{4,6}"
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5"
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block text-slate-500">Admin email</span>
          <input
            type="email"
            value={form.adminEmail}
            onChange={(e) => setForm((f) => ({ ...f, adminEmail: e.target.value }))}
            placeholder="owner@business.com"
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5"
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block text-slate-500">
            Password (optional — default Store@&#123;mpin&#125;)
          </span>
          <input
            type="text"
            value={form.adminPassword}
            onChange={(e) => setForm((f) => ({ ...f, adminPassword: e.target.value }))}
            minLength={8}
            placeholder="Leave blank for Store@{mpin}"
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5"
          />
        </label>
        <button
          type="submit"
          disabled={provision.isPending}
          className="sm:col-span-2 rounded-xl bg-emerald-800 py-3 text-sm font-semibold text-white disabled:opacity-50"
        >
          {provision.isPending
            ? 'Saving…'
            : provisioned
              ? 'Reset / update admin credentials'
              : 'Provision tenant admin'}
        </button>
      </form>

      {lastCreds && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <p className="font-semibold">Copy & share with tenant (shown once):</p>
          <ul className="mt-2 space-y-1 font-mono text-xs">
            <li>Mobile: {lastCreds.mobile}</li>
            <li>MPIN: {lastCreds.mpin}</li>
            <li>Email: {lastCreds.email}</li>
            <li>Password: {lastCreds.password}</li>
            <li>Login: /admin/login or /login</li>
          </ul>
        </div>
      )}
    </section>
  );
}
