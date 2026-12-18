'use client';

import { useQuery } from '@tanstack/react-query';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { mfgCan, mfgCanFinance, getMfgPermissions } from '@/lib/mfg-permissions';

export function useMfgDashboard() {
  const perms = getMfgPermissions();
  const canSales = mfgCan('manufacture.sales.read', perms);
  const canFinance = mfgCanFinance(perms);

  const dashboardQ = useQuery({
    queryKey: ['mfg-dashboard'],
    queryFn: manufacturingApi.dashboard,
    staleTime: 60_000,
  });

  const salesQ = useQuery({
    queryKey: ['mfg-sales-dash'],
    queryFn: manufacturingApi.salesDashboard,
    enabled: canSales,
    staleTime: 60_000,
  });

  const settings = dashboardQ.data?.settings as { businessName?: string; tagline?: string } | undefined;
  const stats = dashboardQ.data?.stats as Record<string, number> | undefined;
  const exceptions = (dashboardQ.data?.exceptions ?? []) as Array<{
    id: string;
    title: string;
    detail: string;
    severity: string;
  }>;
  const sales = salesQ.data ?? {};

  return {
    dashboardQ,
    salesQ,
    settings,
    stats,
    exceptions,
    sales,
    canSales,
    canFinance,
  };
}
