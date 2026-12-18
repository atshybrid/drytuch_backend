'use client';

import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getStoreSlug } from '@/lib/api/config';
import { themeIdForStore } from '@/lib/store-theme';
import { NishCraftsAdminDashboard } from '@/components/admin/nish-crafts-admin-dashboard';
import { StoreAdminDashboard } from '@/components/admin/store-admin-dashboard';
import Link from 'next/link';
import { adminApi } from '@/lib/api/admin';
import { formatInr } from '@/lib/utils';

function DefaultAdminDashboard() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['admin-dashboard'],
    queryFn: adminApi.dashboard,
  });

  if (isLoading) return <p className="text-[var(--nc-ink-soft)]">Loading dashboard…</p>;
  if (error || !data) return <p className="text-red-700">Failed to load dashboard</p>;

  const s = data.stats;
  const cards = [
    { label: 'Revenue', value: formatInr(s.revenue) },
    { label: 'This month', value: formatInr(s.monthRevenue) },
    { label: 'Orders', value: String(s.orders) },
    { label: 'Pending', value: String(s.pendingOrders) },
    { label: 'Products', value: `${s.activeProducts}/${s.products}` },
    { label: 'Today', value: String(s.todayOrders) },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold" style={{ fontFamily: 'var(--font-archivo)' }}>Dashboard</h1>
        <p className="mt-1 text-sm text-[var(--nc-ink-soft)]">Store performance at a glance</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((c) => (
          <div key={c.label} className="nc-panel">
            <p className="text-xs uppercase tracking-wider text-[var(--nc-ink-soft)]">{c.label}</p>
            <p className="nc-kpi-val mt-2">{c.value}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="nc-panel">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">Recent orders</h2>
            <Link href="/admin/orders" className="text-sm text-[var(--nc-ochre-deep)]">View all</Link>
          </div>
          <ul className="divide-y divide-[var(--nc-line)]">
            {data.recentOrders.map((o) => (
              <li key={o.id} className="flex justify-between gap-3 py-3 text-sm">
                <div>
                  <p className="font-medium">{o.orderNumber}</p>
                  <p className="text-[var(--nc-ink-soft)]">{o.customerName}</p>
                </div>
                <div className="text-right">
                  <p className="font-medium nc-mono">{formatInr(o.total)}</p>
                  <p className="text-xs text-[var(--nc-ink-soft)]">{o.status}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
        <section className="nc-panel">
          <h2 className="font-semibold">Low stock</h2>
          <ul className="mt-3 divide-y divide-[var(--nc-line)]">
            {data.lowStock.map((p) => (
              <li key={p.id} className="flex justify-between py-3 text-sm">
                <span className="line-clamp-1">{p.name}</span>
                <span className="font-medium text-[var(--nc-red)]">{p.stock} left</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

export default function AdminDashboardPage() {
  const [theme, setTheme] = useState<'home-decor' | 'other'>('other');
  useEffect(() => {
    setTheme(themeIdForStore({ slug: getStoreSlug() }) === 'home-decor' ? 'home-decor' : 'other');
  }, []);
  if (theme === 'home-decor') return <NishCraftsAdminDashboard />;
  return <StoreAdminDashboard />;
}
