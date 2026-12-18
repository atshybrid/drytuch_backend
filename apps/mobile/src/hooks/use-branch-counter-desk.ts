import { useCallback, useMemo, useRef, useState } from 'react';
import { ApiError } from '@gumasta/mobile-api';
import { manufacturingApi } from '../lib/api';
import { unwrapData } from '../lib/unwrap';
import type { BranchCounterTodayPayload } from '../lib/branch-counter-types';
import { counterShiftBusinessDate, normalizeIstDateStr } from '../lib/branch-counter-utils';
import { todayIso } from '../lib/format';

const EMPTY_TOTALS = {
  cashSales: 0,
  upiSales: 0,
  cardSales: 0,
  otherSales: 0,
  totalSales: 0,
  billCount: 0,
  cashExpenses: 0,
  returns: 0,
  expectedCashInDrawer: 0,
  netHandoverCash: 0,
};

const EMPTY: BranchCounterTodayPayload = {
  billingStatus: 'NOT_OPENED',
  billingOpen: false,
  businessDate: '',
  todayCalendarDate: '',
  displayDate: '',
  requiresPriorSettlement: false,
  pendingSettlementDate: null,
  awaitingManagerApproval: false,
  permissions: {
    mustOpenCounterToBill: true,
    canOpenCounter: true,
    canCloseCounter: true,
    canBillWithoutCounterOpen: false,
    canApproveCounterSettlement: false,
  },
  session: null,
  staleSession: null,
  shiftTotals: EMPTY_TOTALS,
};

/** Server said counter is open — trust billingOpen / OPEN (POST /counter/open is authoritative). */
export function counterIsOpenForBilling(p: BranchCounterTodayPayload): boolean {
  if (p.billingStatus === 'CLOSED_PENDING' || p.awaitingManagerApproval) return false;
  if (p.billingOpen) return true;
  if (p.billingStatus === 'OPEN' && p.session) return true;
  return false;
}

function applyOpenResponse(raw: Record<string, unknown>): BranchCounterTodayPayload {
  const mapped = mapPayload(raw);
  if (raw.billingStatus !== 'OPEN' && !raw.billingOpen) return sanitizeCounterPayload(mapped);
  const session = (raw.session as BranchCounterTodayPayload['session']) ?? mapped.session;
  const biz =
    normalizeIstDateStr(String(session?.businessDate ?? '')) ||
    normalizeIstDateStr(String(raw.businessDate ?? '')) ||
    mapped.todayCalendarDate ||
    todayIso();
  return sanitizeCounterPayload({
    ...mapped,
    billingStatus: 'OPEN',
    billingOpen: true,
    businessDate: biz,
    deskAction: (raw.deskAction as BranchCounterTodayPayload['deskAction']) ?? 'BILL',
    session,
    blockingSessionDate: null,
    requiresPriorSettlement: false,
    pendingSettlementDate: null,
    awaitingManagerApproval: false,
    pendingHandoverCount: 0,
    pendingHandoverDates: [],
    permissions: { ...mapped.permissions, canOpenCounter: false },
  });
}

/** OPEN without a session row is stale client/API drift — treat as not open. */
function sanitizeCounterPayload(mapped: BranchCounterTodayPayload): BranchCounterTodayPayload {
  const pendingCount = mapped.pendingHandoverCount ?? 0;
  if (
    pendingCount > 0 ||
    mapped.awaitingManagerApproval ||
    mapped.pendingSettlement
  ) {
    if (mapped.billingStatus === 'OPEN') {
      return {
        ...mapped,
        billingStatus: 'CLOSED_PENDING',
        billingOpen: false,
        deskAction: 'WAIT_MANAGER_APPROVAL',
        session: null,
      };
    }
  }
  if (mapped.billingStatus === 'OPEN' && !mapped.session && !mapped.billingOpen) {
    return {
      ...mapped,
      billingStatus: 'NOT_OPENED',
      billingOpen: false,
      deskAction: mapped.permissions.canBillWithoutCounterOpen ? 'MANAGER_BILL' : 'OPEN_COUNTER',
    };
  }
  return mapped;
}

function mapPayload(raw: Record<string, unknown>): BranchCounterTodayPayload {
  const shiftTotals = (raw.shiftTotals as BranchCounterTodayPayload['shiftTotals']) ?? EMPTY_TOTALS;
  const permissions =
    (raw.permissions as BranchCounterTodayPayload['permissions']) ?? EMPTY.permissions;
  return {
    billingStatus: (raw.billingStatus as BranchCounterTodayPayload['billingStatus']) ?? 'NOT_OPENED',
    billingOpen: Boolean(raw.billingOpen),
    businessDate: normalizeIstDateStr(String(raw.businessDate ?? '')),
    todayCalendarDate: normalizeIstDateStr(String(raw.todayCalendarDate ?? '')) || todayIso(),
    displayDate: String(raw.displayDate ?? ''),
    deskAction: raw.deskAction as BranchCounterTodayPayload['deskAction'],
    blockingSessionDate:
      raw.blockingSessionDate != null ? normalizeIstDateStr(String(raw.blockingSessionDate)) : null,
    requiresPriorSettlement: Boolean(raw.requiresPriorSettlement),
    pendingSettlementDate: raw.pendingSettlementDate != null ? String(raw.pendingSettlementDate) : null,
    awaitingManagerApproval: Boolean(raw.awaitingManagerApproval),
    pendingSettlement:
      (raw.pendingSettlement as BranchCounterTodayPayload['pendingSettlement']) ?? null,
    pendingHandoverCount: Number(raw.pendingHandoverCount ?? 0) || undefined,
    pendingHandoverDates: Array.isArray(raw.pendingHandoverDates)
      ? raw.pendingHandoverDates.map((d) => normalizeIstDateStr(String(d)))
      : undefined,
    permissions,
    session: (raw.session as BranchCounterTodayPayload['session']) ?? null,
    staleSession: (raw.staleSession as BranchCounterTodayPayload['staleSession']) ?? null,
    shiftTotals,
    salesTrend: raw.salesTrend as BranchCounterTodayPayload['salesTrend'],
    handoverManagers: Array.isArray(raw.handoverManagers)
      ? (raw.handoverManagers as BranchCounterTodayPayload['handoverManagers'])
      : undefined,
    defaultHandoverManagerEmployeeId:
      raw.defaultHandoverManagerEmployeeId != null
        ? String(raw.defaultHandoverManagerEmployeeId)
        : null,
    pendingHandover:
      (raw.pendingHandover as BranchCounterTodayPayload['pendingHandover']) ?? null,
  };
}

export function useBranchCounterDesk(branchId: string | null | undefined, _isManager?: boolean) {
  const [payload, setPayload] = useState<BranchCounterTodayPayload>(EMPTY);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reloadInFlight = useRef(false);
  const payloadRef = useRef(payload);
  payloadRef.current = payload;

  const reload = useCallback(async (): Promise<BranchCounterTodayPayload> => {
    if (!branchId) return EMPTY;
    if (reloadInFlight.current) {
      return payloadRef.current;
    }
    reloadInFlight.current = true;
    setLoading(true);
    setError(null);
    try {
      const res = await manufacturingApi.branchCounterToday(branchId);
      const data = unwrapData<Record<string, unknown>>(res.data);
      const mapped = sanitizeCounterPayload(mapPayload(data));
      setPayload(mapped);
      return mapped;
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Could not sync counter status';
      setError(message);
      const failed: BranchCounterTodayPayload = {
        ...EMPTY,
        todayCalendarDate: todayIso(),
        displayDate: 'Today',
      };
      setPayload(failed);
      return failed;
    } finally {
      reloadInFlight.current = false;
      setLoading(false);
    }
  }, [branchId]);

  const approveSettlement = useCallback(
    async (settlementId: string, approved: boolean, remarks?: string) => {
      if (!branchId) throw new Error('No branch');
      const res = await manufacturingApi.branchCounterApproveSettlement(branchId, settlementId, {
        approved,
        remarks,
      });
      const data = unwrapData<Record<string, unknown>>(res.data);
      await reload();
      return data;
    },
    [branchId, reload],
  );

  const openCounter = useCallback(
    async (openingCash: number) => {
      if (!branchId) throw new Error('No branch');
      let raw: Record<string, unknown>;
      try {
        const res = await manufacturingApi.branchCounterOpen(branchId, {
          openingCash,
          businessDate: todayIso(),
        });
        raw = unwrapData<Record<string, unknown>>(res.data);
      } catch (e) {
        const alreadyOpen =
          e instanceof ApiError &&
          (e.message.includes('COUNTER_ALREADY_OPEN') || /already open/i.test(e.message));
        if (!alreadyOpen) throw e;
        const todayRes = await manufacturingApi.branchCounterToday(branchId);
        raw = unwrapData<Record<string, unknown>>(todayRes.data);
      }

      const mapped = applyOpenResponse(raw);
      if (counterIsOpenForBilling(mapped)) {
        setPayload(mapped);
        return mapped;
      }

      if (mapped.billingStatus === 'CLOSED_PENDING') {
        const pendingDay =
          mapped.pendingHandoverDates?.[0] ??
          mapped.pendingSettlementDate ??
          mapped.blockingSessionDate;
        throw new Error(
          pendingDay
            ? `Handover for ${pendingDay} is waiting for manager approval (Biller counters → Pending).`
            : 'Manager must approve your last cash handover before today’s counter can open.',
        );
      }
      if (mapped.billingStatus === 'OPEN_STALE') {
        throw new Error(
          `Close ${mapped.blockingSessionDate ?? 'the previous'} shift handover first, then open today.`,
        );
      }
      throw new Error(
        mapped.billingStatus === 'NOT_OPENED'
          ? 'Could not open counter. Pull down to refresh, then try Start today again.'
          : `Counter status: ${mapped.billingStatus}. Pull down to refresh and try again.`,
      );
    },
    [branchId],
  );

  const closeCounter = useCallback(
    async (actualCash: number, notes?: string, handoverManagerEmployeeId?: string) => {
      if (!branchId) throw new Error('No branch');
      const res = await manufacturingApi.branchCounterClose(branchId, {
        actualCash,
        notes,
        businessDate: counterShiftBusinessDate(payload) || undefined,
        handoverManagerEmployeeId,
      });
      const data = unwrapData<Record<string, unknown>>(res.data);
      const closedStatus = String(data.billingStatus ?? '');
      if (closedStatus && closedStatus !== 'OPEN') {
        setPayload((prev) =>
          sanitizeCounterPayload({
            ...prev,
            billingStatus: closedStatus as BranchCounterTodayPayload['billingStatus'],
            billingOpen: false,
            session: null,
            deskAction: prev.permissions.canBillWithoutCounterOpen ? 'MANAGER_BILL' : 'OPEN_COUNTER',
          }),
        );
      }
      await reload();
      return data;
    },
    [branchId, payload, reload],
  );

  return useMemo(
    () => ({
      payload,
      loading,
      error,
      reload,
      openCounter,
      closeCounter,
      approveSettlement,
    }),
    [payload, loading, error, reload, openCounter, closeCounter, approveSettlement],
  );
}
