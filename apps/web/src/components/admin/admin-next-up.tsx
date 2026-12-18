'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bike, Banknote, ChevronRight, Clock, PackageOpen, Truck } from 'lucide-react';
import { adminApi } from '@/lib/api/admin';
import type { StoreOrder } from '@/lib/api/types';
import { countByQueue } from '@/lib/admin-order-queue';
import { cn, formatInr } from '@/lib/utils';

type Task = {
  key: string;
  count: number;
  title: (n: number) => string;
  hint: string;
  href: string;
  icon: typeof Bike;
};

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

/**
 * Home screen: what needs the owner's hands right now, most urgent first.
 * Shares the orders cache with the Orders tab (same query key).
 */
export function AdminNextUp() {
  const { data, isLoading } = useQuery({
    queryKey: ['admin-orders', ''],
    queryFn: () => adminApi.orders({ limit: 100 }),
    refetchInterval: 30_000,
  });
  const orders: StoreOrder[] = data?.orders ?? [];

  const tasks = useMemo<Task[]>(() => {
    const q = countByQueue(orders);
    const sameDayWaiting = orders.filter(
      (o) =>
        o.deliveryMethod === 'SAME_DAY' &&
        o.paymentStatus === 'PAID' &&
        !o.courierOrderId &&
        (o.status === 'CONFIRMED' || o.status === 'PROCESSING'),
    ).length;
    const codToCollect = orders.filter(
      (o) => o.paymentStatus === 'PARTIAL' && o.status === 'SHIPPED',
    );
    return [
      {
        key: 'same-day',
        count: sameDayWaiting,
        title: (n) => plural(n, 'same-day order needs a rider', 'same-day orders need a rider'),
        hint: 'Paid and promised for today',
        href: '/admin/orders?queue=to_pack',
        icon: Bike,
      },
      {
        key: 'to-pack',
        count: q.to_pack,
        title: (n) => plural(n, 'order to pack', 'orders to pack'),
        hint: 'Payment received',
        href: '/admin/orders?queue=to_pack',
        icon: PackageOpen,
      },
      {
        key: 'ship',
        count: q.ready_ship,
        title: (n) => plural(n, 'parcel ready to hand over', 'parcels ready to hand over'),
        hint: 'Book the courier pickup',
        href: '/admin/orders?queue=ready_ship',
        icon: Truck,
      },
      {
        key: 'cod',
        count: codToCollect.length,
        title: (n) => plural(n, 'COD balance to collect', 'COD balances to collect'),
        hint: `${formatInr(codToCollect.reduce((s, o) => s + (o.codBalanceDue ?? 0), 0))} on the way`,
        href: '/admin/orders?queue=in_transit',
        icon: Banknote,
      },
      {
        key: 'unpaid',
        count: q.unpaid,
        title: (n) => plural(n, 'checkout waiting for payment', 'checkouts waiting for payment'),
        hint: 'Cancelled automatically if never paid',
        href: '/admin/orders?queue=unpaid',
        icon: Clock,
      },
    ];
  }, [orders]);

  const open = tasks.filter((t) => t.count > 0);
  const [lead, ...rest] = open;

  if (isLoading && !data) {
    return <div className="adm-nextup-skeleton" aria-hidden />;
  }

  if (!lead) {
    return (
      <section className="adm-nextup adm-nextup-clear">
        <p className="adm-nextup-title">Nothing waiting on you</p>
        <p className="adm-nextup-hint">New paid orders will show up here first.</p>
      </section>
    );
  }

  const LeadIcon = lead.icon;
  return (
    <section aria-label="Next up" className="space-y-2">
      <Link href={lead.href} className="adm-nextup">
        <span className="adm-nextup-icon">
          <LeadIcon size={22} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="adm-nextup-title">{lead.title(lead.count)}</span>
          <span className="adm-nextup-hint">{lead.hint}</span>
        </span>
        <ChevronRight size={20} className="shrink-0 opacity-70" />
      </Link>
      {rest.length ? (
        <ul className="adm-group">
          {rest.map((t) => {
            const Icon = t.icon;
            return (
              <li key={t.key}>
                <Link href={t.href} className="adm-row">
                  <Icon size={18} className="shrink-0 text-[var(--nc-ink-soft)]" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[0.92rem] font-medium">
                      {t.title(t.count)}
                    </span>
                    <span className="block truncate text-[0.76rem] text-[var(--nc-ink-soft)]">
                      {t.hint}
                    </span>
                  </span>
                  <ChevronRight size={16} className={cn('shrink-0 text-[var(--nc-ink-soft)]')} />
                </Link>
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
