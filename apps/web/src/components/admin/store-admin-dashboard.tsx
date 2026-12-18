'use client';

import { AdminNextUp } from '@/components/admin/admin-next-up';
import Link from 'next/link';
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { adminApi } from '@/lib/api/admin';
import { formatInr } from '@/lib/utils';
function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function StoreAdminDashboard() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['admin-dashboard'],
    queryFn: adminApi.dashboard,
  });

  const { data: ordersData } = useQuery({
    queryKey: ['admin-orders-week'],
    queryFn: () => adminApi.orders({ limit: 100 }),
    staleTime: 30_000,
  });

  const metrics = useMemo(() => {
    const orders = ordersData?.orders ?? [];
    const today = startOfDay(new Date());
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const todayPaid = orders.filter(
      (o) =>
        o.paymentStatus === 'PAID' &&
        new Date(o.createdAt) >= today &&
        new Date(o.createdAt) < tomorrow,
    );
    const todaySales = todayPaid.reduce((s, o) => s + o.total, 0);

    const codAwaitPrepay = orders.filter(
      (o) =>
        o.status !== 'CANCELLED' &&
        o.paymentMode === 'COD' &&
        o.paymentStatus === 'PENDING',
    );
    const codPrepayDone = orders.filter(
      (o) =>
        o.status !== 'CANCELLED' &&
        o.paymentMode === 'COD' &&
        o.paymentStatus === 'PARTIAL',
    );
    const onlineUnpaid = orders.filter(
      (o) =>
        o.status !== 'CANCELLED' &&
        o.paymentMode !== 'COD' &&
        o.paymentStatus === 'PENDING',
    );

    return {
      todaySales,
      codAwaitPrepay,
      codPrepayDone,
      onlineUnpaid,
    };
  }, [ordersData?.orders]);

  if (isLoading) return <p className="text-[var(--nc-ink-soft)]">Loading dashboard…</p>;
  if (error || !data) return <p className="text-red-700">Failed to load dashboard</p>;

  const s = data.stats;
  const lowStock = data.lowStock.filter((p) => p.stock <= 5);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold" style={{ fontFamily: 'var(--font-archivo)' }}>
            Store command
          </h1>
          <p className="mt-1 text-sm text-[var(--nc-ink-soft)]">
            Online orders · COD prepay · Delhivery · catalog
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/orders?queue=unpaid"
            className="rounded-full bg-[var(--nc-ink)] px-4 py-2 text-xs font-semibold text-white"
          >
            Order queues
          </Link>
          <Link
            href="/admin/shipping"
            className="rounded-full border border-[var(--nc-line)] px-4 py-2 text-xs font-semibold"
          >
            Delhivery
          </Link>
          <Link
            href="/admin/settings"
            className="rounded-full border border-[var(--nc-line)] px-4 py-2 text-xs font-semibold"
          >
            Google / Meta
          </Link>
        </div>
      </div>

      <div className="lg:max-w-xl">
        <AdminNextUp />
      </div>

      <div className="nc-kpi-grid">
        <div className="nc-kpi-card">
          <span className="text-[0.78rem] font-medium text-[var(--nc-ink-soft)]">Today (paid)</span>
          <div className="nc-kpi-val nc-mono mt-2">{formatInr(metrics.todaySales)}</div>
          <p className="mt-1 text-[0.76rem] font-semibold text-[var(--nc-green)]">
            {s.todayOrders} orders today
          </p>
        </div>
        <div className="nc-kpi-card">
          <span className="text-[0.78rem] font-medium text-[var(--nc-ink-soft)]">COD · await prepay</span>
          <div className="nc-kpi-val nc-mono mt-2">{metrics.codAwaitPrepay.length}</div>
          <p className="mt-1 text-[0.76rem] text-[var(--nc-red)]">Razorpay not completed</p>
        </div>
        <div className="nc-kpi-card">
          <span className="text-[0.78rem] font-medium text-[var(--nc-ink-soft)]">COD · ready to pack</span>
          <div className="nc-kpi-val nc-mono mt-2">{metrics.codPrepayDone.length}</div>
          <p className="mt-1 text-[0.76rem] text-[var(--nc-green)]">Prepay received · cash on delivery</p>
        </div>
        <div className="nc-kpi-card">
          <span className="text-[0.78rem] font-medium text-[var(--nc-ink-soft)]">Online unpaid</span>
          <div className="nc-kpi-val nc-mono mt-2">{metrics.onlineUnpaid.length}</div>
          <p className="mt-1 text-[0.76rem] text-amber-800">Abandoned / pending checkout</p>
        </div>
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
                  <p className="text-xs text-[var(--nc-ink-soft)]">
                    {o.paymentStatus} · {o.status}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </section>
        <section className="nc-panel">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">Low stock</h2>
            <Link href="/admin/products" className="text-sm text-[var(--nc-ochre-deep)]">Products</Link>
          </div>
          {lowStock.length === 0 ? (
            <p className="text-sm text-[var(--nc-ink-soft)]">Stock levels OK</p>
          ) : (
            <ul className="divide-y divide-[var(--nc-line)]">
              {lowStock.map((p) => (
                <li key={p.id} className="flex justify-between py-3 text-sm">
                  <span className="line-clamp-1">{p.name}</span>
                  <span className="font-medium text-[var(--nc-red)]">{p.stock} left</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="nc-panel">
        <h2 className="font-semibold">Month revenue</h2>
        <p className="nc-kpi-val nc-mono mt-2">{formatInr(s.monthRevenue)}</p>
        <p className="mt-1 text-xs text-[var(--nc-ink-soft)]">
          {s.activeProducts}/{s.products} active SKUs · {s.pendingOrders} awaiting fulfilment
        </p>
      </section>
    </div>
  );
}
