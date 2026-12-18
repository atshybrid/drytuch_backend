'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Package, Receipt, Truck } from 'lucide-react';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { useTradeDepotDesk } from '@/features/manufacturing/trade-depot/use-trade-depot-desk';
import { getMfgLegalEntityId, isMfgLegalEntityScopeLocked } from '@/lib/mfg-permissions';
import { MfgDeskSection, MfgDeskHero } from '@/components/manufacturing/mfg-desk-ui';
import { MfgLoadingPanel } from '@/components/manufacturing/manufacturing-ui';

export default function ChildCompanyReportsPage() {
  const { desk, loading } = useTradeDepotDesk();
  const entityId = desk?.legalEntity?.id ?? getMfgLegalEntityId();
  const stockRequestsBase = (status: string) =>
    entityId
      ? `/manufacturing/trade/child/branches?status=${status}&legalEntityId=${encodeURIComponent(entityId)}`
      : `/manufacturing/trade/child/branches?status=${status}`;

  const pendingQ = useQuery({
    queryKey: ['mfg-child-report-requests', entityId, 'PENDING'],
    queryFn: () =>
      manufacturingApi.listBranchStockRequests({
        status: 'PENDING',
        ...(entityId ? { legalEntityId: entityId } : {}),
      }),
    enabled: Boolean(entityId || isMfgLegalEntityScopeLocked()),
  });

  const receivedQ = useQuery({
    queryKey: ['mfg-child-report-requests', entityId, 'RECEIVED'],
    queryFn: () =>
      manufacturingApi.listBranchStockRequests({
        status: 'RECEIVED',
        ...(entityId ? { legalEntityId: entityId } : {}),
      }),
    enabled: Boolean(entityId || isMfgLegalEntityScopeLocked()),
  });

  if (loading && !desk) return <MfgLoadingPanel label="Loading…" />;

  const pending = pendingQ.data?.requests?.length ?? 0;
  const received = receivedQ.data?.requests?.length ?? 0;

  const links = [
    {
      href: stockRequestsBase('PENDING'),
      label: 'Pending branch requests',
      description: `${pending} waiting for your approve / reject`,
      icon: Package,
    },
    {
      href: stockRequestsBase('RECEIVED'),
      label: 'Received at outlets',
      description: `${received} completed replenishments`,
      icon: Truck,
    },
    {
      href: '/manufacturing/trade/child/sales',
      label: 'Sales received',
      description: 'Bills and collections by outlet',
      icon: Receipt,
    },
    {
      href: '/manufacturing/branches/reports',
      label: 'Outlet sales export',
      description: 'CSV / detailed branch sales',
      icon: Receipt,
    },
    {
      href: '/manufacturing/branches/reports/discounts',
      label: 'Discount report',
      description: 'By branch, staff & customer — coupon codes on POS',
      icon: Receipt,
    },
  ];

  return (
    <div className="space-y-6 pb-8">
      <MfgDeskHero
        badge="Reports"
        title="Branch & sales"
        subtitle={desk?.legalEntity?.legalName ?? 'Your GST company'}
      />

      <MfgDeskSection title="Shortcuts" hint="Outlet requests on Requests tab · track sales here">
        <ul className="grid gap-2 sm:grid-cols-2">
          {links.map((l) => {
            const Icon = l.icon;
            return (
              <li key={l.href}>
                <Link
                  href={l.href}
                  className="flex items-center gap-3 rounded-xl border border-stone-200 bg-white p-4 shadow-sm mfg-transition hover:border-emerald-500"
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-stone-100 text-emerald-800">
                    <Icon size={20} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-stone-900">{l.label}</span>
                    <span className="block text-xs text-stone-500">{l.description}</span>
                  </span>
                  <ArrowRight size={18} className="text-stone-400 shrink-0" />
                </Link>
              </li>
            );
          })}
        </ul>
      </MfgDeskSection>

      <Link href="/manufacturing/trade/child" className="text-sm font-semibold text-emerald-800 underline">
        ← Dashboard
      </Link>
    </div>
  );
}
