import { useCallback, useState } from 'react';
import { manufacturingApi } from '../lib/api';
import { unwrapData } from '../lib/unwrap';

export type BillerCounterCard = {
  id: string;
  counterNo: string;
  businessDate: string;
  operatorName: string;
  operatorInitials: string;
  employeeCode?: string | null;
  operatorPhotoUrl?: string | null;
  status: string;
  openedAt: string | null;
  closedAt: string | null;
  durationLabel: string;
  expectedCash?: number | null;
  actualCash?: number | null;
  shiftTotals: {
    cashSales: number;
    upiSales: number;
    cardSales: number;
    totalSales: number;
    billCount: number;
    returns: number;
    cashExpenses: number;
    expectedCashInDrawer: number;
    netHandoverCash: number;
  };
};

export type CounterScope = 'pending' | 'today' | 'all';

function mapCounter(raw: Record<string, unknown>): BillerCounterCard {
  const st = (raw.shiftTotals as Record<string, number>) ?? {};
  return {
    id: String(raw.id),
    counterNo: String(raw.counterNo ?? ''),
    businessDate: String(raw.businessDate ?? ''),
    operatorName: String(raw.operatorName ?? 'Staff'),
    operatorInitials: String(raw.operatorInitials ?? '?'),
    employeeCode: raw.employeeCode != null ? String(raw.employeeCode) : null,
    operatorPhotoUrl: raw.operatorPhotoUrl != null ? String(raw.operatorPhotoUrl) : null,
    status: String(raw.status ?? ''),
    openedAt: raw.openedAt != null ? String(raw.openedAt) : null,
    closedAt: raw.closedAt != null ? String(raw.closedAt) : null,
    durationLabel: String(raw.durationLabel ?? ''),
    expectedCash: raw.expectedCash != null ? Number(raw.expectedCash) : null,
    actualCash: raw.actualCash != null ? Number(raw.actualCash) : null,
    shiftTotals: {
      cashSales: Number(st.cashSales ?? 0),
      upiSales: Number(st.upiSales ?? 0),
      cardSales: Number(st.cardSales ?? 0),
      totalSales: Number(st.totalSales ?? 0),
      billCount: Number(st.billCount ?? 0),
      returns: Number(st.returns ?? 0),
      cashExpenses: Number(st.cashExpenses ?? 0),
      expectedCashInDrawer: Number(st.expectedCashInDrawer ?? 0),
      netHandoverCash: Number(st.netHandoverCash ?? 0),
    },
  };
}

export function useManagerBillerCounters(branchId: string | null | undefined) {
  const [scope, setScope] = useState<CounterScope>('pending');
  const [counters, setCounters] = useState<BillerCounterCard[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [loading, setLoading] = useState(false);

  const loadScope = useCallback(
    async (s: CounterScope) => {
      if (!branchId) return;
      setLoading(true);
      try {
        const res = await manufacturingApi.branchCounterSessions(branchId, s);
        const data = unwrapData<{
          counters?: Array<Record<string, unknown>>;
          summary?: { pendingCount?: number };
        }>(res.data);
        setCounters((data.counters ?? []).map(mapCounter));
        if (s === 'pending') {
          setPendingCount(data.counters?.length ?? 0);
        }
      } catch {
        setCounters([]);
      } finally {
        setLoading(false);
      }
    },
    [branchId],
  );

  const loadPendingCount = useCallback(async () => {
    if (!branchId) return 0;
    try {
      const res = await manufacturingApi.branchCounterPendingSettlements(branchId);
      const data = unwrapData<{ pendingCount?: number; settlements?: unknown[] }>(res.data);
      const n = data.pendingCount ?? data.settlements?.length ?? 0;
      setPendingCount(n);
      return n;
    } catch {
      setPendingCount(0);
      return 0;
    }
  }, [branchId]);

  const changeScope = useCallback(
    async (s: CounterScope) => {
      setScope(s);
      await loadScope(s);
    },
    [loadScope],
  );

  const openSheet = useCallback(async () => {
    setScope('pending');
    await loadScope('pending');
  }, [loadScope]);

  return {
    scope,
    counters,
    pendingCount,
    loading,
    loadPendingCount,
    changeScope,
    openSheet,
    reload: () => loadScope(scope),
  };
}
