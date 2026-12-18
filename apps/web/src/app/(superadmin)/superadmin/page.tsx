'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { platformApi } from '@/lib/api/platform';
import {
  Building2,
  Factory,
  CreditCard,
  Package,
  Shield,
  Database,
} from 'lucide-react';

export default function SuperAdminDashboardPage() {
  const tenantsQ = useQuery({
    queryKey: ['sa-tenants'],
    queryFn: () => platformApi.tenants(),
  });
  const industriesQ = useQuery({
    queryKey: ['sa-industries'],
    queryFn: () => platformApi.industries(),
  });
  const plansQ = useQuery({
    queryKey: ['sa-plans'],
    queryFn: () => platformApi.plans(),
  });
  const storesQ = useQuery({
    queryKey: ['sa-stores'],
    queryFn: () => platformApi.stores(),
  });
  const pendingQ = useQuery({
    queryKey: ['sa-pending-products'],
    queryFn: () => platformApi.pendingGlobalProducts(),
  });
  const rolesQ = useQuery({
    queryKey: ['sa-roles'],
    queryFn: () => platformApi.roles(),
  });

  const tenantCount = tenantsQ.data?.data?.length ?? 0;
  const industryCount = industriesQ.data?.length ?? 0;
  const planCount = plansQ.data?.length ?? 0;
  const liveStores =
    storesQ.data?.stores?.filter((s) => s.isLive).length ?? 0;
  const pendingCount = pendingQ.data?.data?.length ?? 0;
  const roleCount = rolesQ.data?.data?.length ?? 0;

  const cards = [
    {
      label: 'Tenants',
      value: tenantCount,
      href: '/superadmin/tenants',
      icon: Building2,
      hint: 'Businesses on Gumasta',
    },
    {
      label: 'Industries',
      value: industryCount,
      href: '/superadmin/industries',
      icon: Factory,
      hint: 'Multi-industry engine',
    },
    {
      label: 'Plans',
      value: planCount,
      href: '/superadmin/plans',
      icon: CreditCard,
      hint: 'Subscription tiers',
    },
    {
      label: 'Live stores',
      value: liveStores,
      href: '/superadmin/tenants',
      icon: Package,
      hint: 'Ecommerce live',
    },
    {
      label: 'Pending catalog',
      value: pendingCount,
      href: '/superadmin/catalog',
      icon: Package,
      hint: 'Awaiting approval',
    },
    {
      label: 'Roles',
      value: roleCount,
      href: '/superadmin/roles',
      icon: Shield,
      hint: 'RBAC roles',
    },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Platform dashboard</h1>
        <p className="mt-1 text-sm text-slate-500">
          Gumasta multi-industry SuperAdmin — tenants, industries, billing, catalog & masters.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <Link
              key={c.label}
              href={c.href}
              className="rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-slate-300 hover:shadow-sm"
            >
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm text-slate-500">{c.label}</p>
                  <p className="mt-1 text-3xl font-semibold text-slate-900">{c.value}</p>
                  <p className="mt-1 text-xs text-slate-400">{c.hint}</p>
                </div>
                <span className="rounded-xl bg-slate-100 p-2.5 text-slate-700">
                  <Icon size={20} />
                </span>
              </div>
            </Link>
          );
        })}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold text-slate-900">Quick actions</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link
              href="/superadmin/tenants/new"
              className="rounded-xl bg-slate-900 px-3 py-2 text-sm font-medium text-white"
            >
              Create tenant
            </Link>
            <Link
              href="/superadmin/industries"
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700"
            >
              Manage industries
            </Link>
            <Link
              href="/superadmin/plans"
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700"
            >
              Plans & subscriptions
            </Link>
            <Link
              href="/superadmin/masters"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700"
            >
              <Database size={14} /> Masters
            </Link>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold text-slate-900">Industries</h2>
          <ul className="mt-3 space-y-2">
            {(industriesQ.data ?? []).slice(0, 6).map((ind) => (
              <li key={ind.id}>
                <Link
                  href={`/superadmin/industries/${ind.id}`}
                  className="flex items-center justify-between rounded-lg px-2 py-1.5 text-sm hover:bg-slate-50"
                >
                  <span className="font-medium text-slate-800">{ind.name}</span>
                  <span className="text-xs text-slate-400">{ind.code}</span>
                </Link>
              </li>
            ))}
            {!industriesQ.data?.length && (
              <li className="text-sm text-slate-400">No industries yet</li>
            )}
          </ul>
        </section>
      </div>
    </div>
  );
}
