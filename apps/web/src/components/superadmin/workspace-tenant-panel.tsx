'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink } from 'lucide-react';
import { toast } from 'sonner';
import { platformApi } from '@/lib/api/platform';
import { ApiError } from '@/lib/api/client';

type Props = { tenantId: string; businessName: string };

export function WorkspaceTenantPanel({ tenantId, businessName }: Props) {
  const qc = useQueryClient();
  const wsQ = useQuery({
    queryKey: ['sa-workspace', tenantId],
    queryFn: () => platformApi.workspace(tenantId),
  });

  const data = wsQ.data as Record<string, unknown> | undefined;
  const provisioned = Boolean(data?.provisioned);
  const settings = data?.settings as Record<string, unknown> | undefined;
  const admin = data?.admin as Record<string, unknown> | undefined;
  const stats = data?.stats as Record<string, number> | undefined;
  const urls = data?.urls as Record<string, string> | undefined;

  const [provForm, setProvForm] = useState({
    adminMobile: '',
    adminMpin: '1947',
    workspaceSlug: 'daxinspace',
    customDomain: 'daxinspace.com',
    seedStarterUnits: true,
  });

  const [wsForm, setWsForm] = useState({
    propertyName: businessName,
    slug: '',
    customDomain: '',
    tagline: '',
    primaryColor: '#1E3A5F',
    accentColor: '#C9A227',
  });

  useEffect(() => {
    if (settings) {
      setWsForm({
        propertyName: String(settings.propertyName ?? businessName),
        slug: String(settings.slug ?? ''),
        customDomain: String(settings.customDomain ?? ''),
        tagline: String(settings.tagline ?? ''),
        primaryColor: String(settings.primaryColor ?? '#1E3A5F'),
        accentColor: String(settings.accentColor ?? '#C9A227'),
      });
    }
  }, [settings, businessName]);

  const provision = useMutation({
    mutationFn: () =>
      platformApi.provisionWorkspace(tenantId, {
        slug: provForm.workspaceSlug || undefined,
        adminMobile: provForm.adminMobile,
        adminMpin: provForm.adminMpin,
        customDomain: provForm.customDomain.trim() || null,
        seedStarterUnits: provForm.seedStarterUnits,
      }),
    onSuccess: (res) => {
      const cred = (res as { credentials?: { mobile: string; mpin: string } }).credentials;
      toast.success(`Workspace provisioned · ${cred?.mobile} / MPIN ${cred?.mpin}`, {
        duration: 8000,
      });
      qc.invalidateQueries({ queryKey: ['sa-workspace', tenantId] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Provision failed'),
  });

  const saveWorkspace = useMutation({
    mutationFn: () =>
      platformApi.updateWorkspacePlatform(tenantId, {
        ...wsForm,
        customDomain: wsForm.customDomain.trim() || null,
      }),
    onSuccess: () => {
      toast.success('Workspace settings saved');
      qc.invalidateQueries({ queryKey: ['sa-workspace', tenantId] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Save failed'),
  });

  if (wsQ.isLoading) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-slate-50/40 p-6">
        <p className="text-sm text-slate-500">Loading workspace setup…</p>
      </section>
    );
  }

  if (!provisioned) {
    return (
      <section className="space-y-4 rounded-2xl border border-blue-200 bg-blue-50/50 p-6">
        <div>
          <h2 className="text-lg font-semibold text-blue-950">Workspace not provisioned</h2>
          <p className="mt-1 text-sm text-blue-900">
            Assign a subscription above, then provision admin login + demo domain.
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
          <label className="text-sm">
            <span className="mb-1 block text-slate-600">Slug</span>
            <input
              pattern="[a-z0-9-]+"
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5"
              value={provForm.workspaceSlug}
              onChange={(e) => setProvForm({ ...provForm, workspaceSlug: e.target.value })}
            />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-slate-600">Custom domain</span>
            <input
              placeholder="housefirst.in"
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5"
              value={provForm.customDomain}
              onChange={(e) => setProvForm({ ...provForm, customDomain: e.target.value })}
            />
          </label>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input
              type="checkbox"
              checked={provForm.seedStarterUnits}
              onChange={(e) =>
                setProvForm({ ...provForm, seedStarterUnits: e.target.checked })
              }
            />
            Seed starter building & units
          </label>
          <button
            type="submit"
            disabled={provision.isPending}
            className="rounded-xl bg-blue-900 px-4 py-2.5 text-sm font-semibold text-white sm:col-span-2"
          >
            {provision.isPending ? 'Provisioning…' : 'Provision workspace'}
          </button>
        </form>
      </section>
    );
  }

  return (
    <section className="space-y-4 rounded-2xl border border-blue-200 bg-blue-50/40 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-blue-950">Office & Workspace Lease</h2>
          <p className="mt-1 text-sm text-blue-900">
            SFT rent · CAM · power billing · GST invoices
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <a
            href="/workspace/login"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-lg bg-blue-900 px-3 py-1.5 font-medium text-white"
          >
            Open admin <ExternalLink size={12} />
          </a>
          {urls?.customDomain && (
            <a
              href={`https://${urls.customDomain}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-blue-300 bg-white px-3 py-1.5 font-medium text-blue-900"
            >
              {urls.customDomain} <ExternalLink size={12} />
            </a>
          )}
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <div className="rounded-xl bg-white px-3 py-2 ring-1 ring-blue-100">
          <dt className="text-slate-500">Buildings</dt>
          <dd className="font-semibold">{stats?.buildings ?? 0}</dd>
        </div>
        <div className="rounded-xl bg-white px-3 py-2 ring-1 ring-blue-100">
          <dt className="text-slate-500">Units</dt>
          <dd className="font-semibold">{stats?.units ?? 0}</dd>
        </div>
        <div className="rounded-xl bg-white px-3 py-2 ring-1 ring-blue-100">
          <dt className="text-slate-500">Occupied</dt>
          <dd className="font-semibold">{stats?.occupied ?? 0}</dd>
        </div>
        <div className="rounded-xl bg-white px-3 py-2 ring-1 ring-blue-100">
          <dt className="text-slate-500">Vacant</dt>
          <dd className="font-semibold">{stats?.vacant ?? 0}</dd>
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
          saveWorkspace.mutate();
        }}
      >
        <label className="text-sm">
          <span className="mb-1 block text-slate-600">Property name</span>
          <input
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5"
            value={wsForm.propertyName}
            onChange={(e) => setWsForm({ ...wsForm, propertyName: e.target.value })}
          />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-slate-600">Slug</span>
          <input
            pattern="[a-z0-9-]+"
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5"
            value={wsForm.slug}
            onChange={(e) => setWsForm({ ...wsForm, slug: e.target.value })}
          />
        </label>
        <label className="text-sm sm:col-span-2">
          <span className="mb-1 block text-slate-600">Custom domain</span>
          <input
            placeholder="housefirst.in"
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5"
            value={wsForm.customDomain}
            onChange={(e) => setWsForm({ ...wsForm, customDomain: e.target.value })}
          />
        </label>
        <label className="text-sm sm:col-span-2">
          <span className="mb-1 block text-slate-600">Tagline</span>
          <input
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5"
            value={wsForm.tagline}
            onChange={(e) => setWsForm({ ...wsForm, tagline: e.target.value })}
          />
        </label>
        <button
          type="submit"
          disabled={saveWorkspace.isPending}
          className="rounded-xl bg-blue-900 px-4 py-2.5 text-sm font-semibold text-white sm:col-span-2"
        >
          {saveWorkspace.isPending ? 'Saving…' : 'Save workspace settings'}
        </button>
      </form>
    </section>
  );
}
