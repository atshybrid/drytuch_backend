import React from 'react';
import type { AuthenticatedUser } from '@gumasta/types';
import {
  CafeOwnerBusinessDesk,
  type OwnerBusinessDeskData,
} from '../CafeOwnerBusinessDesk';
import {
  KpiGrid,
  QuickActionGrid,
  RecentActivityList,
  type RecentActivityRow,
  SalesHeroCard,
} from './DashboardUi';
import type { CafeDashboardAccent } from '../../../lib/cafe-dashboard-theme';
import { canAccess } from '../../../lib/cafe-role-access';
import {
  cafeCanCashApprove,
  cafeCanMorningReport,
} from '../../../lib/cafe-permissions';

type Nav = {
  approvals: () => void;
  bank: () => void;
  inventory: () => void;
  reports: () => void;
  passes: () => void;
};

type Props = {
  user: AuthenticatedUser | null;
  desk: OwnerBusinessDeskData;
  todaySales: number;
  todayBills: number;
  todayItems: number;
  lowStockCount?: number;
  activePassCount: number | null;
  recentActivity: RecentActivityRow[];
  accent: CafeDashboardAccent;
  onNavigate: Nav;
};

export function CafeOwnerDashboard({
  user,
  desk,
  todaySales,
  todayBills,
  todayItems,
  lowStockCount,
  activePassCount,
  recentActivity,
  accent,
  onNavigate,
}: Props) {
  const pending = Number(desk.pendingApprovals?.total ?? 0);
  const handover = Number(desk.pendingApprovals?.handover ?? 0);
  const openShifts = desk.openCounterShifts?.length ?? 0;
  const lowStock = lowStockCount ?? desk.lowStockItems?.length ?? 0;

  const kpis = [
    activePassCount != null
      ? {
          key: 'passes',
          label: 'Active passes',
          value: activePassCount,
          icon: 'ticket-confirmation',
          tone: 'ok' as const,
          onPress: canAccess(user, 'route.CafePassesList') ? onNavigate.passes : undefined,
        }
      : null,
    {
      key: 'low',
      label: 'Low stock',
      value: lowStock,
      icon: 'alert-circle-outline',
      tone: lowStock > 0 ? ('warn' as const) : ('neutral' as const),
      onPress: canAccess(user, 'route.CafeInventoryAdmin') ? onNavigate.inventory : undefined,
    },
    {
      key: 'shifts',
      label: 'Open shifts',
      value: openShifts,
      icon: 'account-clock',
      tone: 'neutral' as const,
    },
    {
      key: 'pending',
      label: 'Pending approvals',
      value: pending,
      icon: 'clipboard-check-outline',
      tone: pending > 0 ? ('err' as const) : ('neutral' as const),
      onPress: pending > 0 && cafeCanCashApprove(user) ? onNavigate.approvals : undefined,
    },
  ].filter(Boolean) as Array<{
    key: string;
    label: string;
    value: string | number;
    icon?: string;
    tone?: 'ok' | 'warn' | 'err' | 'neutral';
    onPress?: () => void;
  }>;

  const quick: Array<{ key: string; label: string; icon: string; onPress: () => void }> = [];
  if (cafeCanCashApprove(user)) {
    quick.push({ key: 'appr', label: 'Approvals', icon: 'cash-check', onPress: onNavigate.approvals });
  }
  if (canAccess(user, 'cash.bank')) {
    quick.push({ key: 'bank', label: 'Bank transfer', icon: 'bank', onPress: onNavigate.bank });
  }
  if (canAccess(user, 'route.CafeInventoryAdmin')) {
    quick.push({ key: 'inv', label: 'Inventory', icon: 'package-variant', onPress: onNavigate.inventory });
  }
  if (canAccess(user, 'route.CafeReportsHub')) {
    quick.push({ key: 'rep', label: 'Reports', icon: 'file-chart', onPress: onNavigate.reports });
  }

  const activity =
    recentActivity.length > 0
      ? recentActivity
      : handover > 0
        ? [
            {
              key: 'handover',
              title: 'Cash handover',
              subtitle: `${handover} pending your approval`,
              icon: 'cash-register',
              onPress: onNavigate.approvals,
            },
          ]
        : [];

  return (
    <>
      <SalesHeroCard
        title="Today's sales"
        amount={todaySales}
        bills={todayBills}
        itemCount={todayItems}
        paymentSplit={desk.salesByPayment}
        heroBg="#292524"
      />
      <KpiGrid items={kpis} accent={accent} />
      <QuickActionGrid actions={quick} accent={accent} />
      <RecentActivityList items={activity} />
      <CafeOwnerBusinessDesk
        desk={desk}
        todaySales={todaySales}
        todayBills={todayBills}
        detailsOnly
        onApprovals={cafeCanCashApprove(user) ? onNavigate.approvals : undefined}
        onBankTransfer={canAccess(user, 'cash.bank') ? onNavigate.bank : undefined}
        onInventory={canAccess(user, 'route.CafeInventoryAdmin') ? onNavigate.inventory : undefined}
        onMorningReport={cafeCanMorningReport(user) ? onNavigate.reports : undefined}
      />
    </>
  );
}
