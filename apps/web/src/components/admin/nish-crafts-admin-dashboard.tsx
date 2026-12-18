'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { adminApi } from '@/lib/api/admin';
import { isOpenUnpaid, NEXT_STEP_TONE_CLASS, orderNextStep } from '@/lib/admin-order-queue';
import { ChevronRight, ImageIcon, PackagePlus, Settings2, Ticket } from 'lucide-react';
import { cn, formatInr } from '@/lib/utils';
import { AdminDashboardState } from '@/components/admin/admin-dashboard-state';
import { SafeImage } from '@/components/ui/safe-image';
import { AdminNextUp } from '@/components/admin/admin-next-up';

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function paymentPill(paymentStatus: string, paymentMethod?: string) {
  const isCod = paymentMethod === 'COD' || paymentMethod === 'cod';
  if (isCod && paymentStatus === 'PARTIAL') {
    return <span className="nc-status-pill nc-st-shipped">COD prepay ✓</span>;
  }
  if (isCod && paymentStatus !== 'PAID') {
    return <span className="nc-status-pill nc-st-cod">COD · prepay due</span>;
  }
  if (paymentStatus === 'PAID') {
    return <span className="nc-status-pill nc-st-delivered">Prepaid</span>;
  }
  return <span className="nc-status-pill nc-st-pending">{paymentStatus}</span>;
}

function statusPill(status: string) {
  if (status === 'DELIVERED')
    return <span className="nc-status-pill nc-st-delivered">Delivered</span>;
  if (status === 'SHIPPED') return <span className="nc-status-pill nc-st-shipped">Shipped</span>;
  return <span className="nc-status-pill nc-st-pending">{status}</span>;
}

export function NishCraftsAdminDashboard() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin-dashboard'],
    queryFn: adminApi.dashboard,
    retry: 1,
  });

  const { data: ordersData } = useQuery({
    queryKey: ['admin-orders-week'],
    queryFn: () => adminApi.orders({ limit: 100 }),
    staleTime: 30_000,
  });

  const weekBars = useMemo(() => {
    const orders = ordersData?.orders ?? [];
    const now = new Date();
    const days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(now);
      d.setDate(d.getDate() - (6 - i));
      return startOfDay(d);
    });
    const totals = days.map((day) => {
      const next = new Date(day);
      next.setDate(next.getDate() + 1);
      return orders
        .filter(
          (o) =>
            o.paymentStatus === 'PAID' &&
            new Date(o.createdAt) >= day &&
            new Date(o.createdAt) < next,
        )
        .reduce((s, o) => s + o.total, 0);
    });
    const max = Math.max(...totals, 1);
    const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const dayIdx = (now.getDay() + 6) % 7;
    return days.map((day, i) => ({
      label: labels[(day.getDay() + 6) % 7],
      height: Math.round((totals[i] / max) * 100),
      isToday: i === 6,
      total: totals[i],
    }));
  }, [ordersData?.orders]);

  const todayStats = useMemo(() => {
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
    const codAwaitingPrepay = orders.filter(
      (o) => (o.paymentMode === 'COD' || o.paymentMethod === 'COD') && isOpenUnpaid(o),
    );
    const codPrepayDueTotal = codAwaitingPrepay.reduce(
      (s, o) => s + (o.codPrepayRequired ?? o.total),
      0,
    );
    return {
      todaySales,
      codPending: codAwaitingPrepay.length,
      codTotal: codPrepayDueTotal,
    };
  }, [ordersData?.orders]);

  if (isLoading && !data) {
    return (
      <AdminDashboardState loading error={null} onRetry={() => void refetch()}>
        {null}
      </AdminDashboardState>
    );
  }

  if (error || !data) {
    const msg = error instanceof Error ? error.message : 'Dashboard unavailable';
    return (
      <AdminDashboardState loading={false} error={new Error(msg)} onRetry={() => void refetch()}>
        {null}
      </AdminDashboardState>
    );
  }

  const s = data.stats;
  const avgOrder = s.orders > 0 ? s.revenue / s.orders : 0;
  const lowStock = data.lowStock.filter((p) => p.stock <= 5);

  return (
    <div>
      <div className="mb-4 lg:mb-6">
        <h1
          className="text-[1.75rem] font-bold leading-tight text-[var(--nc-ink)]"
          style={{ fontFamily: 'var(--font-archivo)' }}
        >
          {greeting()}
        </h1>
        <p className="mt-0.5 text-sm text-[var(--nc-ink-soft)]">
          {s.todayOrders === 0
            ? 'No orders yet today.'
            : `${s.todayOrders} order${s.todayOrders === 1 ? '' : 's'} today, ${formatInr(todayStats.todaySales)} paid`}
        </p>
      </div>
      <div className="mb-6 lg:max-w-xl">
        <AdminNextUp />
      </div>

      {/* ── Phone: app-style home ─────────────────────────── */}
      <div className="space-y-6 min-[981px]:hidden">
        <section aria-label="Today">
          <div className="adm-group" style={{ padding: 16 }}>
            <p className="text-[0.78rem] text-[var(--nc-ink-soft)]">Sales today</p>
            <p
              className="text-[2rem] font-bold leading-tight tabular-nums"
              style={{ fontFamily: 'var(--font-archivo)' }}
            >
              {formatInr(todayStats.todaySales)}
            </p>
            <div className="mt-3 grid grid-cols-3 gap-2 border-t border-[var(--nc-line)] pt-3">
              {(
                [
                  ['Orders today', String(s.todayOrders)],
                  ['Not shipped', String(s.pendingOrders)],
                  ['This month', formatInr(s.monthRevenue)],
                ] as const
              ).map(([label, v]) => (
                <div key={label} className="min-w-0">
                  <p className="truncate text-[0.7rem] text-[var(--nc-ink-soft)]">{label}</p>
                  <p className="truncate font-semibold tabular-nums">{v}</p>
                </div>
              ))}
            </div>
            <div
              className="mt-4 flex h-[72px] items-end gap-1.5"
              aria-label="Paid sales, last 7 days"
            >
              {weekBars.map((bar) => (
                <div
                  key={bar.label + bar.isToday}
                  className="flex h-full flex-1 flex-col items-center justify-end gap-1"
                >
                  <div
                    className="w-full rounded-[4px]"
                    style={{
                      height: `${Math.max(bar.height, 5)}%`,
                      background: bar.isToday ? 'var(--nc-ink)' : 'var(--nc-ochre)',
                      opacity: bar.total ? 1 : 0.35,
                    }}
                    title={formatInr(bar.total)}
                  />
                  <span
                    className={cn(
                      'text-[0.62rem]',
                      bar.isToday ? 'font-bold text-[var(--nc-ink)]' : 'text-[var(--nc-ink-soft)]',
                    )}
                  >
                    {bar.isToday ? 'Today' : bar.label}
                  </span>
                </div>
              ))}
            </div>
          </div>
          {todayStats.codPending > 0 ? (
            <Link href="/admin/orders?queue=unpaid" className="adm-group adm-row mt-3">
              <span className="min-w-0 flex-1 text-sm">
                <b>
                  {todayStats.codPending} COD order{todayStats.codPending === 1 ? '' : 's'}
                </b>{' '}
                waiting for {formatInr(todayStats.codTotal)} prepay
              </span>
              <ChevronRight size={16} className="shrink-0 text-[var(--nc-ink-soft)]" />
            </Link>
          ) : null}
        </section>

        <section aria-label="Quick actions" className="grid grid-cols-4 gap-2">
          {(
            [
              ['/admin/products', 'Add product', PackagePlus],
              ['/admin/coupons', 'Coupons', Ticket],
              ['/admin/banners', 'Banners', ImageIcon],
              ['/admin/settings', 'Settings', Settings2],
            ] as const
          ).map(([href, label, Icon]) => (
            <Link
              key={href}
              href={href}
              className="flex flex-col items-center gap-1.5 rounded-2xl bg-[var(--nc-panel)] px-1 py-3 text-center text-[0.7rem] font-medium ring-1 ring-[var(--nc-line)] active:bg-[var(--nc-paper)]"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--nc-paper)]">
                <Icon size={18} />
              </span>
              {label}
            </Link>
          ))}
        </section>

        {lowStock.length > 0 ? (
          <section aria-label="Running low">
            <h2
              className="mb-2 px-1 text-[1.05rem] font-bold"
              style={{ fontFamily: 'var(--font-archivo)' }}
            >
              Running low
            </h2>
            <ul className="adm-group">
              {lowStock.slice(0, 4).map((p) => (
                <li key={p.id}>
                  <Link href="/admin/products" className="adm-row">
                    <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-sand-deep">
                      {p.image ? <SafeImage src={p.image} alt="" fill fit="cover" /> : null}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[0.88rem] font-medium">
                        {p.name.split('|')[0].replace(/\*\*/g, '').trim()}
                      </span>
                      <span className="block text-[0.74rem] font-semibold text-[var(--nc-red)]">
                        {p.stock <= 0 ? 'Out of stock' : `${p.stock} left`}
                      </span>
                    </span>
                    <ChevronRight size={16} className="shrink-0 text-[var(--nc-ink-soft)]" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section aria-label="Latest orders">
          <div className="mb-2 flex items-baseline justify-between px-1">
            <h2 className="text-[1.05rem] font-bold" style={{ fontFamily: 'var(--font-archivo)' }}>
              Latest orders
            </h2>
            <Link
              href="/admin/orders"
              className="text-sm font-semibold text-[var(--nc-ochre-deep)]"
            >
              See all
            </Link>
          </div>
          <ul className="adm-group">
            {(ordersData?.orders ?? []).slice(0, 5).map((o) => {
              const step = orderNextStep(o);
              return (
                <li key={o.id}>
                  <Link href="/admin/orders" className="adm-row">
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="truncate font-medium">{o.customerName}</span>
                        <span className="shrink-0 font-semibold tabular-nums">
                          {formatInr(o.total)}
                        </span>
                      </span>
                      <span className="mt-1 flex items-center gap-2">
                        <span
                          className={cn(
                            'shrink-0 rounded-full px-2 py-0.5 text-[0.68rem] font-semibold',
                            NEXT_STEP_TONE_CLASS[step.tone],
                          )}
                        >
                          {step.label}
                        </span>
                        <span className="truncate text-[0.72rem] text-[var(--nc-ink-soft)]">
                          {o.orderNumber}
                        </span>
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
            {!ordersData ? (
              <li className="px-4 py-6 text-center text-sm text-muted">Loading orders…</li>
            ) : null}
            {ordersData && !ordersData.orders?.length ? (
              <li className="px-4 py-6 text-center text-sm text-muted">No orders yet.</li>
            ) : null}
          </ul>
        </section>
      </div>

      {/* ── Desktop: dense dashboard ──────────────────────── */}
      <div className="hidden min-[981px]:block">
        {lowStock.length > 0 ? (
          <div className="nc-alert-bar">
            <span>⚠</span>
            <span>
              <b>
                {lowStock.length} product{lowStock.length === 1 ? '' : 's'}
              </b>{' '}
              running low on stock —{' '}
              {lowStock
                .slice(0, 2)
                .map((p) => p.name.split('|')[0].trim().slice(0, 28))
                .join(', ')}
              {lowStock.length > 2 ? ` +${lowStock.length - 2} more` : ''}
            </span>
            <Link
              href="/admin/products"
              className="ml-auto whitespace-nowrap font-semibold underline"
            >
              Restock →
            </Link>
          </div>
        ) : null}

        <div className="nc-kpi-grid">
          <div className="nc-kpi-card">
            <div className="mb-2 flex justify-between">
              <span className="text-[0.78rem] font-medium text-[var(--nc-ink-soft)]">
                Sales today
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--nc-green-bg)] text-[var(--nc-green)] text-sm">
                ₹
              </div>
            </div>
            <div className="nc-kpi-val nc-mono">{formatInr(todayStats.todaySales)}</div>
            <div className="mt-1.5 text-[0.76rem] font-semibold text-[var(--nc-green)]">
              {s.todayOrders} orders today
            </div>
          </div>
          <div className="nc-kpi-card">
            <div className="mb-2 flex justify-between">
              <span className="text-[0.78rem] font-medium text-[var(--nc-ink-soft)]">
                Orders today
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#eaf0fb] text-[#3a5a9b] text-sm">
                ▤
              </div>
            </div>
            <div className="nc-kpi-val nc-mono">{s.todayOrders}</div>
            <div className="mt-1.5 text-[0.76rem] font-semibold text-[var(--nc-green)]">
              {s.pendingOrders} pending fulfilment
            </div>
          </div>
          <div className="nc-kpi-card">
            <div className="mb-2 flex justify-between">
              <span className="text-[0.78rem] font-medium text-[var(--nc-ink-soft)]">
                Awaiting COD prepay
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--nc-red-bg)] text-[var(--nc-red)] text-sm">
                ₹
              </div>
            </div>
            <div className="nc-kpi-val nc-mono">{formatInr(todayStats.codTotal)}</div>
            <div className="mt-1.5 text-[0.76rem] font-semibold text-[var(--nc-red)]">
              {todayStats.codPending} waiting for the online prepay
            </div>
          </div>
          <div className="nc-kpi-card">
            <div className="mb-2 flex justify-between">
              <span className="text-[0.78rem] font-medium text-[var(--nc-ink-soft)]">
                Average order
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#fbf0dc] text-[var(--nc-ochre-deep)] text-sm">
                ↗
              </div>
            </div>
            <div className="nc-kpi-val nc-mono">{formatInr(Math.round(avgOrder))}</div>
            <div className="mt-1.5 text-[0.76rem] font-semibold text-[var(--nc-green)]">
              Month {formatInr(s.monthRevenue)}
            </div>
          </div>
        </div>

        <div className="mb-6 grid gap-[18px] lg:grid-cols-[1.6fr_1fr]">
          <div className="nc-panel">
            <div className="mb-4 flex items-center justify-between">
              <h3
                className="text-[0.98rem] font-bold"
                style={{ fontFamily: 'var(--font-archivo)' }}
              >
                Sales this week
              </h3>
              <span className="text-[0.78rem] text-[var(--nc-ink-soft)]">Last 7 days</span>
            </div>
            <div className="flex h-[180px] items-end gap-2.5 pt-2">
              {weekBars.map((bar) => (
                <div
                  key={bar.label}
                  className="flex h-full flex-1 flex-col items-center justify-end gap-2"
                >
                  <div
                    className="w-full rounded-t transition-opacity hover:opacity-75"
                    style={{
                      height: `${Math.max(bar.height, 4)}%`,
                      background: bar.isToday ? 'var(--nc-ink)' : 'var(--nc-ochre)',
                    }}
                    title={formatInr(bar.total)}
                  />
                  <span className="text-[0.7rem] text-[var(--nc-ink-soft)]">{bar.label}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="nc-panel">
            <h3
              className="mb-4 text-[0.98rem] font-bold"
              style={{ fontFamily: 'var(--font-archivo)' }}
            >
              Low stock
            </h3>
            {lowStock.length === 0 ? (
              <p className="py-6 text-center text-sm text-[var(--nc-ink-soft)]">
                Stock looks healthy ✓
              </p>
            ) : (
              lowStock.slice(0, 5).map((p) => (
                <div
                  key={p.id}
                  className="flex items-center gap-3 border-b border-[var(--nc-line)] py-2.5 last:border-0"
                >
                  <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-md bg-[#efeae0]">
                    {p.image ? <SafeImage src={p.image} alt="" fill fit="cover" /> : null}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[0.82rem] font-semibold">{p.name}</p>
                    <p className="text-[0.72rem] text-[var(--nc-ink-soft)]">{p.stock} left</p>
                  </div>
                  <Link
                    href="/admin/products"
                    className="text-[0.72rem] font-semibold text-[var(--nc-ochre-deep)] hover:underline"
                  >
                    Restock
                  </Link>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-[1.4rem] font-bold" style={{ fontFamily: 'var(--font-archivo)' }}>
            Recent orders
          </h2>
          <Link href="/admin/orders" className="nc-btn-outline">
            See all orders
          </Link>
        </div>

        <table className="nc-orders-table">
          <thead>
            <tr>
              <th>Order</th>
              <th>Customer</th>
              <th>Items</th>
              <th>Total</th>
              <th>Payment</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {data.recentOrders.map((o) => (
              <tr key={o.id}>
                <td className="nc-mono font-semibold">
                  <Link href="/admin/orders" className="hover:text-[var(--nc-ochre-deep)]">
                    {o.orderNumber}
                  </Link>
                </td>
                <td>{o.customerName}</td>
                <td>{o.itemCount ?? 1} items</td>
                <td className="nc-mono">{formatInr(o.total)}</td>
                <td>{paymentPill(o.paymentStatus)}</td>
                <td>{statusPill(o.status)}</td>
              </tr>
            ))}
            {!data.recentOrders.length ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-[var(--nc-ink-soft)]">
                  No orders yet
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
