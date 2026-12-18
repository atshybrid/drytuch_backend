'use client';

import { useQuery } from '@tanstack/react-query';
import { Boxes, Package, Receipt, ShoppingCart, Store, Truck } from 'lucide-react';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { formatInr } from '@/lib/utils';
import { getMfgPermissions, mfgCan } from '@/lib/mfg-permissions';
import {
  MfgDeskActionGrid,
  MfgDeskHero,
  MfgDeskKpiRow,
  MfgDeskSection,
} from '@/components/manufacturing/mfg-desk-ui';

export default function TradeHubPage() {
  const perms = getMfgPermissions();
  const canSales = mfgCan('manufacture.sales.read', perms);

  const dashQ = useQuery({
    queryKey: ['mfg-dashboard'],
    queryFn: manufacturingApi.dashboard,
  });

  const salesQ = useQuery({
    queryKey: ['mfg-sales-dash'],
    queryFn: manufacturingApi.salesDashboard,
    enabled: canSales,
  });

  const stats = dashQ.data?.stats as Record<string, number> | undefined;
  const sales = salesQ.data ?? {};
  const pendingBranchRequests = stats?.pendingBranchStockRequests ?? 0;

  const actions = [
    canSales
      ? {
          href: '/manufacturing/sales/new',
          label: 'New sale',
          description: 'HQ supply bill',
          icon: Receipt,
        }
      : null,
    canSales
      ? {
          href: '/manufacturing/sales/internal/new',
          label: 'Bill child company',
          description: 'Factory → child GST invoice',
          icon: Receipt,
        }
      : null,
    canSales
      ? {
          href: '/manufacturing/sales',
          label: 'Sales dashboard',
          description: 'Bills, collections, credit',
          icon: ShoppingCart,
        }
      : null,
    {
      href: '/manufacturing/trade/internal-orders',
      label: 'Child orders (plant)',
      description: 'PO → bill → gate → child inward',
      icon: Package,
    },
    {
      href: '/manufacturing/stock-transfers',
      label: 'Stock transfers',
      description: 'Same-GST branches only',
      icon: Truck,
    },
    {
      href: '/manufacturing/sales/internal',
      label: 'Bill to child company',
      description: 'Internal sale + gate (auto depot delivery)',
      icon: Package,
    },
    {
      href: '/manufacturing/branches',
      label: 'Retail outlets',
      description: 'Branches & managers',
      icon: Store,
    },
    {
      href: '/manufacturing/inventory',
      label: 'Stock ledger',
      description: 'SKU balances',
      icon: Boxes,
    },
  ].filter(Boolean) as import('@/components/manufacturing/mfg-desk-ui').MfgDeskAction[];

  return (
    <div className="space-y-6 pb-8">
      <MfgDeskHero
        badge="HQ trade"
        title="Trade hub"
        subtitle="Distribution — stock, branches, sales. Plant manufacturing is separate."
      />

      <MfgDeskKpiRow
        items={[
          {
            label: 'Today sales',
            value: canSales ? formatInr(Number(sales.todaySales ?? 0)) : '—',
            hint: canSales ? `${sales.todayBills ?? 0} bills` : 'No access',
          },
          {
            label: 'Branch requests',
            value: pendingBranchRequests,
            tone: pendingBranchRequests > 0 ? 'warn' : 'ok',
            hint: 'Need approval',
          },
          {
            label: 'FG SKUs',
            value: stats?.finishedGoods ?? 0,
            hint: 'In catalog',
          },
          {
            label: 'Trading SKUs',
            value: stats?.trading ?? 0,
            hint: 'Resale items',
          },
        ]}
      />

      <MfgDeskSection title="Quick actions" hint="Most-used trade workflows">
        <MfgDeskActionGrid actions={actions} />
      </MfgDeskSection>
    </div>
  );
}
