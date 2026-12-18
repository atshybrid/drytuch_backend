'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { platformApi, type PlatformStore, type PlatformTenant } from '@/lib/api/platform';
import { SafeImage } from '@/components/ui/safe-image';

type Row = {
  tenantId: string;
  businessName: string;
  email: string;
  mobile: string;
  status: string;
  industryName: string;
  storeName?: string;
  storeSlug?: string;
  customDomain?: string | null;
  logoUrl?: string | null;
  isLive?: boolean;
};

function mergeRows(tenants: PlatformTenant[], stores: PlatformStore[]): Row[] {
  const byTenant = new Map(stores.map((s) => [s.tenantId, s]));
  return tenants.map((t) => {
    const s = byTenant.get(t.id);
    return {
      tenantId: t.id,
      businessName: t.businessName,
      email: t.email,
      mobile: t.mobile,
      status: t.status,
      industryName: t.industry?.name ?? s?.industry?.name ?? '—',
      storeName: s?.storeName,
      storeSlug: s?.storeSlug,
      customDomain: s?.customDomain,
      logoUrl: s?.logoUrl,
      isLive: s?.isLive,
    };
  });
}

export default function SuperAdminTenantsPage() {
  const [search, setSearch] = useState('');
  const tenantsQ = useQuery({
    queryKey: ['sa-tenants', search],
    queryFn: () => platformApi.tenants(search || undefined),
  });
  const storesQ = useQuery({
    queryKey: ['sa-stores'],
    queryFn: () => platformApi.stores(),
  });

  const loading = tenantsQ.isLoading || storesQ.isLoading;
  const rows = mergeRows(tenantsQ.data?.data ?? [], storesQ.data?.stores ?? []);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Tenants</h1>
          <p className="mt-1 text-sm text-slate-500">
            All businesses across industries — open for domain, logo, subscription.
          </p>
        </div>
        <Link
          href="/superadmin/tenants/new"
          className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white"
        >
          Create tenant
        </Link>
      </div>

      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search business, email…"
        className="w-full max-w-md rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-hidden ring-slate-300 focus:ring-2"
      />

      {loading ? (
        <p className="text-slate-500">Loading tenants…</p>
      ) : rows.length === 0 ? (
        <p className="text-slate-500">No tenants found.</p>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <ul className="divide-y divide-slate-100">
            {rows.map((row) => (
              <li key={row.tenantId}>
                <Link
                  href={`/superadmin/tenants/${row.tenantId}`}
                  className="flex items-center gap-4 px-4 py-4 transition hover:bg-slate-50 sm:px-5"
                >
                  <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-slate-100 ring-1 ring-slate-200">
                    {row.logoUrl ? (
                      <SafeImage src={row.logoUrl} alt="" fill />
                    ) : (
                      <span className="flex h-full items-center justify-center text-xs text-slate-400">
                        Logo
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate font-medium text-slate-900">
                        {row.storeName || row.businessName}
                      </p>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-2xs font-semibold uppercase text-slate-600">
                        {row.status}
                      </span>
                      {row.isLive != null ? (
                        <span
                          className={`rounded-full px-2 py-0.5 text-2xs font-semibold uppercase ${
                            row.isLive
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {row.isLive ? 'Live' : 'Draft'}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 truncate text-sm text-slate-500">
                      {row.industryName}
                      {row.storeSlug ? ` · /${row.storeSlug}` : ''}
                      {row.customDomain ? ` · ${row.customDomain}` : ''}
                    </p>
                  </div>
                  <span className="hidden text-sm text-slate-400 sm:inline">Edit →</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
