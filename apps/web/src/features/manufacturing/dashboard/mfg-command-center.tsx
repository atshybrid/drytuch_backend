'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { mfgCanManageHrm } from '@/lib/mfg-permissions';
import { SetupWizardBanner } from '@/features/manufacturing/setup/setup-wizard-banner';
import { CommandCenter, type Range } from './CommandCenter';
import { buildCommandCenterData } from './build-command-center-data';
import { commandCenterPeriod } from './command-center-period';

/** Auto-refresh plant KPIs and tank levels on the command center. */
const COMMAND_CENTER_LIVE_MS = 30_000;

type BranchDashRow = {
  id: string;
  code: string;
  name: string;
  monthSales?: number;
  monthBillCount?: number;
  staffCount?: number;
};

export function MfgCommandCenter() {
  const [range, setRange] = useState<Range>('7d');
  const [legalEntityId, setLegalEntityId] = useState('');

  const entitiesQ = useQuery({
    queryKey: ['mfg-org-legal-entities'],
    queryFn: manufacturingApi.orgLegalEntities,
    staleTime: 300_000,
  });

  const dashQ = useQuery({
    queryKey: ['mfg-dashboard', legalEntityId],
    queryFn: manufacturingApi.dashboard,
    refetchInterval: COMMAND_CENTER_LIVE_MS,
  });

  const period = useMemo(() => commandCenterPeriod(range), [range]);

  const salesReportQ = useQuery({
    queryKey: ['mfg-cc-sales', period.from, period.to, legalEntityId],
    queryFn: () =>
      manufacturingApi.retailBranchSalesReport({ from: period.from, to: period.to }),
    staleTime: 60_000,
    refetchInterval: COMMAND_CENTER_LIVE_MS,
  });

  const packingQ = useQuery({
    queryKey: ['mfg-cc-packing', period.from, period.to],
    queryFn: () => manufacturingApi.packingOutputSummary({ from: period.from, to: period.to }),
    staleTime: 60_000,
    refetchInterval: COMMAND_CENTER_LIVE_MS,
  });

  const branchDashQ = useQuery({
    queryKey: ['mfg-retail-branch-dashboard'],
    queryFn: manufacturingApi.retailBranchDashboard,
    refetchInterval: COMMAND_CENTER_LIVE_MS,
  });

  const branchesQ = useQuery({
    queryKey: ['mfg-retail-branches-list'],
    queryFn: () => manufacturingApi.retailBranches('ACTIVE'),
    staleTime: 120_000,
  });

  const tanksQ = useQuery({
    queryKey: ['mfg-tanks'],
    queryFn: manufacturingApi.tanks,
    refetchInterval: COMMAND_CENTER_LIVE_MS,
  });

  const employeesQ = useQuery({
    queryKey: ['mfg-employees-all-stats', legalEntityId],
    queryFn: () =>
      manufacturingApi.employees(false, legalEntityId ? { legalEntityId, workforceScope: 'company' } : undefined),
  });

  const legalEntities = (entitiesQ.data?.legalEntities ?? []) as Array<{
    id: string;
    legalName: string;
    isPrimary?: boolean;
  }>;

  const branchLegalMap = useMemo(() => {
    const map = new Map<string, string | null>();
    const rows = (branchesQ.data?.branches ?? []) as Array<{ id: string; legalEntityId?: string | null }>;
    for (const b of rows) map.set(b.id, b.legalEntityId ?? null);
    return map;
  }, [branchesQ.data]);

  const filteredBranches = useMemo(() => {
    const rows = (branchDashQ.data?.branches ?? []) as BranchDashRow[];
    if (!legalEntityId) return rows;
    return rows.filter((b) => branchLegalMap.get(b.id) === legalEntityId);
  }, [branchDashQ.data, legalEntityId, branchLegalMap]);

  const lowStockNames = useMemo(() => {
    const rows = filteredBranches as Array<BranchDashRow & { lowStock?: boolean }>;
    return rows.filter((b) => b.lowStock).map((b) => (b.code ? `${b.code}-${b.name}` : b.name));
  }, [filteredBranches]);

  const settings = dashQ.data?.settings as { businessName?: string; tagline?: string } | undefined;
  const stats = dashQ.data?.stats as Record<string, number> | undefined;
  const exceptions = (dashQ.data?.exceptions ?? []) as Array<{
    id: string;
    severity: string;
    title: string;
    detail: string;
  }>;

  const employees = (employeesQ.data as { employees?: Array<{ isActive: boolean }> })?.employees ?? [];
  const employeeActive = employees.filter((e) => e.isActive).length;
  const employeeTotal = employees.length;

  const companyLabel = legalEntityId
    ? legalEntities.find((e) => e.id === legalEntityId)?.legalName ?? 'Child company'
    : settings?.businessName ?? 'Manufacturing and retail';

  const salesReport = salesReportQ.data;
  const byBranchRaw = (salesReport?.byBranch ?? []) as Array<{
    branchId: string;
    billCount: number;
    grandTotal: number;
    branch?: { id: string; code?: string; name?: string } | null;
  }>;

  const filteredBranchIds = useMemo(
    () => new Set(filteredBranches.map((b) => b.id)),
    [filteredBranches],
  );

  const periodSalesByBranch = useMemo(() => {
    const rows = byBranchRaw.filter((r) => filteredBranchIds.has(r.branchId));
    return rows.map((r) => ({
      branchId: r.branchId,
      sales: Number(r.grandTotal ?? 0),
      billCount: Number(r.billCount ?? 0),
    }));
  }, [byBranchRaw, filteredBranchIds]);

  const periodSalesTotal = useMemo(() => {
    return periodSalesByBranch.reduce((s, r) => s + r.sales, 0);
  }, [periodSalesByBranch]);

  const dailySales = useMemo(() => {
    const bills = (salesReport?.bills ?? []) as Array<{ billDate?: string; grandTotal?: number; retailBranchId?: string | null }>;
    const map = new Map<string, number>();
    for (const bill of bills) {
      if (bill.retailBranchId && !filteredBranchIds.has(bill.retailBranchId)) continue;
      const day = String(bill.billDate ?? '').slice(0, 10);
      if (!day) continue;
      map.set(day, (map.get(day) ?? 0) + Number(bill.grandTotal ?? 0));
    }
    return [...map.entries()].map(([date, sales]) => ({ date, sales }));
  }, [salesReport?.bills, filteredBranchIds]);

  const data = useMemo(
    () =>
      buildCommandCenterData({
        range,
        stats,
        periodSalesTotal,
        periodSalesByBranch,
        dailySales,
        branchRows: filteredBranches.map((b) => ({
          ...b,
          legalEntityId: branchLegalMap.get(b.id),
        })),
        branchSummary: {
          monthSales: filteredBranches.reduce((s, b) => s + (b.monthSales ?? 0), 0),
          branchCount: filteredBranches.length,
        },
        tankRows: (tanksQ.data?.tanks ?? []) as Array<Record<string, unknown>>,
        employeeActive,
        employeeTotal,
        exceptions,
        lowStockNames,
        packing: packingQ.data
          ? {
              totalHoneyKg: packingQ.data.totalHoneyKg,
              totalBottles: packingQ.data.totalBottles,
              runCount: packingQ.data.runCount,
              deltaPct: packingQ.data.deltaPct,
              daily: packingQ.data.daily,
              plantFlow: packingQ.data.plantFlow,
            }
          : undefined,
      }),
    [
      range,
      stats,
      periodSalesTotal,
      periodSalesByBranch,
      dailySales,
      filteredBranches,
      branchLegalMap,
      tanksQ.data,
      employeeActive,
      employeeTotal,
      exceptions,
      lowStockNames,
      packingQ.data,
    ],
  );

  const updatedAt = useMemo(() => {
    const ts = Math.max(
      dashQ.dataUpdatedAt,
      tanksQ.dataUpdatedAt,
      salesReportQ.dataUpdatedAt,
      packingQ.dataUpdatedAt,
    );
    if (!ts) return undefined;
    return new Date(ts).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  }, [dashQ.dataUpdatedAt, tanksQ.dataUpdatedAt, salesReportQ.dataUpdatedAt]);

  const loading =
    dashQ.isLoading ||
    branchDashQ.isLoading ||
    salesReportQ.isLoading ||
    employeesQ.isLoading;
  const refreshing =
    loading || dashQ.isFetching || tanksQ.isFetching || salesReportQ.isFetching || packingQ.isFetching;

  return (
    <div className="space-y-3">
      {mfgCanManageHrm() && !legalEntityId ? <SetupWizardBanner /> : null}
      {dashQ.isError ? (
        <p className="text-sm text-red-700 px-1">
          Could not load dashboard —{' '}
          <button type="button" className="underline font-semibold" onClick={() => dashQ.refetch()}>
            retry
          </button>
        </p>
      ) : null}
      <CommandCenter
        embedded
        title="Command center"
        subtitle={companyLabel}
        data={data}
        range={range}
        onRangeChange={setRange}
        refreshing={refreshing}
        updatedAt={updatedAt}
        legalEntities={legalEntities}
        legalEntityId={legalEntityId}
        onLegalEntityChange={setLegalEntityId}
        onReorder={(item) => {
          window.location.href = `/manufacturing/stock-transfers?focus=${encodeURIComponent(item.name)}`;
        }}
      />
      <p className="text-center text-xs text-stone-500 pb-2">
        <Link href="/manufacturing/pulse" className="font-semibold text-emerald-800 hover:underline">
          News pulse (today)
        </Link>
        {' · '}
        <Link href="/manufacturing/trade" className="font-semibold text-emerald-800 hover:underline">
          Trade desk
        </Link>
        {' · '}
        <Link href="/manufacturing/operations" className="font-semibold text-emerald-800 hover:underline">
          Plant flow
        </Link>
      </p>
    </div>
  );
}
