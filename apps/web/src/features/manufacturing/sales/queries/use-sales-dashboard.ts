'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { mfgCan, mfgCanApprovePayments, mfgCanFinance } from '@/lib/mfg-permissions';
import {
  billQueryParams,
  filterSupplyBills,
  type PendingPayment,
  type SupplyBill,
} from '../sales-bill-utils';

export function useSalesDashboard(enabled = true) {
  const canFinance = mfgCanFinance();
  return useQuery({
    queryKey: ['mfg-sales-dash'],
    queryFn: manufacturingApi.salesDashboard,
    enabled: enabled && canFinance,
  });
}

export function useSupplyBills(filter: string) {
  const params = useMemo(() => billQueryParams(filter), [filter]);
  const q = useQuery({
    queryKey: ['mfg-supply-bills', filter],
    queryFn: () => manufacturingApi.supplyBills(params),
  });
  const bills = useMemo(() => {
    const raw = (q.data?.bills ?? []) as SupplyBill[];
    return filterSupplyBills(raw, filter);
  }, [q.data, filter]);
  const allBills = (q.data?.bills ?? []) as SupplyBill[];
  const openReceivables = useMemo(
    () => allBills.filter((b) => b.balanceDue > 0).reduce((s, b) => s + b.balanceDue, 0),
    [allBills],
  );
  return { ...q, bills, allBills, openReceivables };
}

export function usePendingPayments() {
  const canApprove = mfgCanApprovePayments();
  return useQuery({
    queryKey: ['mfg-pending-payments'],
    queryFn: manufacturingApi.pendingPayments,
    enabled: canApprove,
    refetchInterval: canApprove ? 30_000 : false,
    select: (data) => (data?.payments ?? []) as PendingPayment[],
  });
}

export function useInvoiceSettings() {
  const q = useQuery({ queryKey: ['mfg-settings'], queryFn: manufacturingApi.settings });
  const invoiceCfg = (q.data?.settings as { invoiceConfig?: Record<string, unknown> } | undefined)
    ?.invoiceConfig;
  return {
    ...q,
    allowGstOnCredit: invoiceCfg?.allowGstInvoiceOnCredit === true,
    printLayouts: {
      supply: String(invoiceCfg?.supplyBillLayout ?? 'A5_LANDSCAPE'),
      gst: String(invoiceCfg?.gstInvoiceLayout ?? 'A4_PORTRAIT'),
      gate: String(invoiceCfg?.gatePassLayout ?? 'A5_PORTRAIT'),
    },
  };
}
