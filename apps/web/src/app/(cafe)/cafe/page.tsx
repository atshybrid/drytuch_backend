'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { cafeApi } from '@/lib/api/cafe';
import { formatInr } from '@/lib/utils';

export default function CafeDashboardPage() {
  const dashQ = useQuery({ queryKey: ['cafe-dashboard'], queryFn: cafeApi.dashboard });
  const stats = (dashQ.data as { stats?: Record<string, number> })?.stats ?? {};
  const settings = (dashQ.data as { settings?: { cafeName?: string } })?.settings;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{settings?.cafeName ?? 'Office Cafe'}</h1>
        <p className="text-sm text-stone-500">Today at a glance</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Open orders', value: String(stats.openOrders ?? 0) },
          { label: 'Today sales', value: formatInr(stats.todaySales ?? 0) },
          { label: 'Bills today', value: String(stats.todayBills ?? 0) },
          { label: 'Active KOTs', value: String(stats.activeKots ?? 0), warn: true },
          { label: 'Low stock items', value: String(stats.lowStock ?? 0), warn: (stats.lowStock ?? 0) > 0 },
        ].map((s) => (
          <div key={s.label} className="rounded-2xl border border-amber-100 bg-white p-4 shadow-sm">
            <p className="text-xs uppercase text-stone-500">{s.label}</p>
            <p className={`mt-1 text-2xl font-bold ${s.warn ? 'text-amber-800' : 'text-stone-900'}`}>
              {s.value}
            </p>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-3">
        <Link
          href="/cafe/counter"
          className="inline-flex rounded-xl bg-amber-700 px-6 py-3 text-sm font-semibold text-white"
        >
          Open counter billing →
        </Link>
        {(stats.lowStock ?? 0) > 0 && (
          <Link
            href="/cafe/inventory"
            className="inline-flex rounded-xl border border-amber-300 bg-amber-50 px-6 py-3 text-sm font-semibold text-amber-900"
          >
            {stats.lowStock} items low on stock →
          </Link>
        )}
      </div>
    </div>
  );
}
