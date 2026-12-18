'use client';

import Link from 'next/link';
import {
  ArrowRight,
  ClipboardCheck,
  Factory,
  Gauge,
  Package,
  Store,
  Truck,
  Wallet,
} from 'lucide-react';
import { MfgCard } from '@/components/manufacturing/manufacturing-ui';
import { cn } from '@/lib/utils';

export type ChildDeskSummary = {
  pendingBranchStockRequests: number;
  openInterCompanyOrders: number;
  incomingToReceive?: number;
  openTransfers?: number;
  skuWithStock: number;
};

type Priority = {
  id: string;
  title: string;
  detail: string;
  href: string;
  count?: number;
  tone: 'urgent' | 'normal' | 'muted';
  icon: typeof Package;
};

export function buildChildDeskPriorities(s: ChildDeskSummary): Priority[] {
  const items: Priority[] = [];

  if ((s.incomingToReceive ?? 0) > 0) {
    items.push({
      id: 'inward',
      title: 'Factory stock arrived — record inward',
      detail: 'Plant dispatched to your depot. Confirm qty + damage.',
      href: '/manufacturing/trade/child/purchases',
      count: s.incomingToReceive,
      tone: 'urgent',
      icon: Factory,
    });
  }

  if (s.pendingBranchStockRequests > 0) {
    items.push({
      id: 'branch-req',
      title: 'Outlet stock requests',
      detail: 'Approve and send stock from depot to shops.',
      href: '/manufacturing/trade/child/branches',
      count: s.pendingBranchStockRequests,
      tone: 'urgent',
      icon: Package,
    });
  }

  if (s.openInterCompanyOrders > 0) {
    items.push({
      id: 'factory-po',
      title: 'Open factory purchase orders',
      detail: 'Track plant bill / dispatch until inward complete.',
      href: '/manufacturing/trade/child/purchases',
      count: s.openInterCompanyOrders,
      tone: 'normal',
      icon: Factory,
    });
  }

  if ((s.openTransfers ?? 0) > 0) {
    items.push({
      id: 'transfers',
      title: 'Depot ↔ outlet transfers',
      detail: 'Dispatch or receive branch replenishment moves.',
      href: '/manufacturing/trade/child/operations',
      count: s.openTransfers,
      tone: 'normal',
      icon: Truck,
    });
  }

  items.push({
    id: 'request-factory',
    title: 'Request stock from factory',
    detail: 'New PO — qty capped to plant factory on-hand',
    href: '/manufacturing/trade/child/purchases?tab=create',
    tone: 'normal',
    icon: Factory,
  });

  items.push({
    id: 'stock',
    title: 'Check depot & outlet stock',
    detail: `${s.skuWithStock} SKUs in depot — view all outlets.`,
    href: '/manufacturing/trade/child/outlets',
    tone: 'muted',
    icon: Store,
  });

  items.push({
    id: 'ops',
    title: 'Odometer & hygiene',
    detail: 'Review branch vehicle readings and hygiene logs.',
    href: '/manufacturing/trade/child/field-ops',
    tone: 'muted',
    icon: Gauge,
  });

  items.push({
    id: 'pay',
    title: 'Pay factory & expenses',
    detail: 'Clear IC payables from child company bank; approve expenses.',
    href: '/manufacturing/trade/child/finance',
    tone: 'muted',
    icon: Wallet,
  });

  items.push({
    id: 'attendance',
    title: 'Staff attendance',
    detail: 'Open each outlet → Team for face / punch monitor.',
    href: '/manufacturing/trade/child/outlets',
    tone: 'muted',
    icon: ClipboardCheck,
  });

  return items;
}

export function ChildDeskPriorities({ summary }: { summary: ChildDeskSummary }) {
  const priorities = buildChildDeskPriorities(summary);

  return (
    <ul className="space-y-2">
      {priorities.map((p) => {
        const Icon = p.icon;
        return (
          <li key={p.id}>
            <Link href={p.href}>
              <MfgCard
                padding="sm"
                className={cn(
                  'flex items-center gap-3 hover:shadow-md mfg-transition border-l-4',
                  p.tone === 'urgent' && 'border-l-amber-500 bg-amber-50/30',
                  p.tone === 'normal' && 'border-l-sky-500',
                  p.tone === 'muted' && 'border-l-stone-200',
                )}
              >
                <span
                  className={cn(
                    'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
                    p.tone === 'urgent' ? 'bg-amber-100 text-amber-900' : 'bg-stone-100 text-stone-700',
                  )}
                >
                  <Icon size={20} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-stone-900">{p.title}</p>
                  <p className="text-xs text-stone-600 mt-0.5">{p.detail}</p>
                </div>
                {p.count != null && p.count > 0 ? (
                  <span className="shrink-0 rounded-full bg-emerald-800 px-2.5 py-0.5 text-xs font-bold text-white tabular-nums">
                    {p.count}
                  </span>
                ) : null}
                <ArrowRight size={16} className="shrink-0 text-stone-400" />
              </MfgCard>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
