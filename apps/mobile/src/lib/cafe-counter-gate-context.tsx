import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { AppState } from 'react-native';
import { cafeApi } from './api';
import { unwrapData } from './unwrap';
import { todayIst } from './cafe-date-ist';
import {
  resolveCafeBillingFromDesk,
  resolveCafeBillingStatus,
  type CounterSessionStatus,
} from './cafe-counter-status';
import {
  cafeCanBilling,
  cafeCanOperateCounterCash,
  cafeCanSelfAttendance,
  cafeCanViewCounterLedger,
} from './cafe-permissions';
import { useAuth } from './auth-context';
import { clearLocalSettlementPending, readLocalSettlementPending } from './cafe-settlement-pending-store';
import type { CafeWorkStateCode, CafeWorkStateSnapshot } from './cafe-work-state-types';
import { workStateHasBlocker, workStateOpenSessionDate } from './cafe-work-state-types';

type GateState = {
  loading: boolean;
  /** Prior business day still OPEN — must close before billing/desk. */
  locked: boolean;
  needsPriorSettlement: boolean;
  awaitingManagerApproval: boolean;
  shiftBusinessDate: string;
  calendarToday: string;
  sessionStatus: string;
  workState: CafeWorkStateSnapshot | null;
  counterUiLabel: string;
  attendanceStatus: string;
  billingAllowed: boolean;
  primaryBlocker: { code: CafeWorkStateCode; message: string } | null;
  refresh: () => Promise<CounterSessionStatus>;
};

const GateCtx = createContext<GateState | null>(null);

const INITIAL_GATE = {
  loading: true,
  locked: false,
  needsPriorSettlement: false,
  awaitingManagerApproval: false,
  shiftBusinessDate: '',
  sessionStatus: 'NOT_OPENED',
  workState: null as CafeWorkStateSnapshot | null,
  counterUiLabel: '',
  attendanceStatus: 'NOT_LINKED',
  billingAllowed: false,
  primaryBlocker: null as { code: CafeWorkStateCode; message: string } | null,
};

function sessionFromWorkState(ws: CafeWorkStateSnapshot): CounterSessionStatus {
  if (ws.counter?.billingOpen) return 'OPEN';
  if (ws.counter?.awaitingManagerApproval || workStateHasBlocker(ws, 'SETTLEMENT_PENDING_APPROVAL')) {
    return 'CLOSED_PENDING';
  }
  const st = ws.counter?.status;
  if (st === 'OPEN' || st === 'CLOSED_PENDING' || st === 'APPROVED' || st === 'REJECTED') {
    return st;
  }
  if (workStateHasBlocker(ws, 'OPEN_SESSION_MUST_CLOSE')) return 'NOT_OPENED';
  return 'NOT_OPENED';
}

function applyWorkStateToGate(
  ws: CafeWorkStateSnapshot,
  localPendingDate: string | null,
  userId: string,
  setters: {
    setWorkState: (v: CafeWorkStateSnapshot) => void;
    setCounterUiLabel: (v: string) => void;
    setAttendanceStatus: (v: string) => void;
    setBillingAllowed: (v: boolean) => void;
    setPrimaryBlocker: (v: { code: CafeWorkStateCode; message: string } | null) => void;
    setSessionStatus: (v: string) => void;
    setShiftBusinessDate: (v: string) => void;
    setNeedsPriorSettlement: (v: boolean) => void;
    setAwaitingManagerApproval: (v: boolean) => void;
    setLocked: (v: boolean) => void;
  },
): CounterSessionStatus {
  const openMustClose = workStateHasBlocker(ws, 'OPEN_SESSION_MUST_CLOSE');
  const settlementPending =
    workStateHasBlocker(ws, 'SETTLEMENT_PENDING_APPROVAL') || Boolean(ws.counter?.awaitingManagerApproval);
  let resolved = sessionFromWorkState(ws);
  const awaiting = settlementPending || Boolean(localPendingDate);
  if (awaiting && resolved !== 'CLOSED_PENDING') resolved = 'CLOSED_PENDING';

  const shiftDate = workStateOpenSessionDate(ws);
  const billingOpen = Boolean(ws.counter?.billingOpen);
  const blockers = ws.blockers ?? [];
  const primary = blockers[0] ?? null;

  setters.setWorkState(ws);
  setters.setCounterUiLabel(ws.labels?.counterUi ?? '');
  setters.setAttendanceStatus(ws.attendance?.status ?? 'NOT_LINKED');
  setters.setBillingAllowed(Boolean(ws.billing?.allowed));
  setters.setPrimaryBlocker(primary);
  setters.setSessionStatus(resolved);
  setters.setShiftBusinessDate(shiftDate);
  setters.setNeedsPriorSettlement(openMustClose && !awaiting);
  setters.setAwaitingManagerApproval(awaiting);
  setters.setLocked(openMustClose && !billingOpen && !awaiting);

  if (!awaiting && !openMustClose && userId) {
    void clearLocalSettlementPending(userId);
  }
  return resolved;
}

export function CafeCounterGateProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const enforce =
    cafeCanBilling(user) || cafeCanOperateCounterCash(user) || cafeCanSelfAttendance(user);
  const [loading, setLoading] = useState(INITIAL_GATE.loading);
  const [locked, setLocked] = useState(INITIAL_GATE.locked);
  const [needsPriorSettlement, setNeedsPriorSettlement] = useState(INITIAL_GATE.needsPriorSettlement);
  const [awaitingManagerApproval, setAwaitingManagerApproval] = useState(
    INITIAL_GATE.awaitingManagerApproval,
  );
  const [shiftBusinessDate, setShiftBusinessDate] = useState(INITIAL_GATE.shiftBusinessDate);
  const [sessionStatus, setSessionStatus] = useState(INITIAL_GATE.sessionStatus);
  const [workState, setWorkState] = useState<CafeWorkStateSnapshot | null>(INITIAL_GATE.workState);
  const [counterUiLabel, setCounterUiLabel] = useState(INITIAL_GATE.counterUiLabel);
  const [attendanceStatus, setAttendanceStatus] = useState(INITIAL_GATE.attendanceStatus);
  const [billingAllowed, setBillingAllowed] = useState(INITIAL_GATE.billingAllowed);
  const [primaryBlocker, setPrimaryBlocker] = useState<{ code: CafeWorkStateCode; message: string } | null>(
    INITIAL_GATE.primaryBlocker,
  );

  useEffect(() => {
    setLoading(true);
    setLocked(false);
    setNeedsPriorSettlement(false);
    setAwaitingManagerApproval(false);
    setShiftBusinessDate('');
    setSessionStatus('NOT_OPENED');
    setWorkState(null);
    setCounterUiLabel('');
    setAttendanceStatus('NOT_LINKED');
    setBillingAllowed(false);
    setPrimaryBlocker(null);
  }, [userId]);

  const refresh = useCallback(async (): Promise<CounterSessionStatus> => {
    if (!enforce) {
      setLocked(false);
      setNeedsPriorSettlement(false);
      setAwaitingManagerApproval(false);
      setWorkState(null);
      setLoading(false);
      return 'NOT_OPENED';
    }
    let resolved: CounterSessionStatus = 'NOT_OPENED';
    const localPendingDate = userId ? await readLocalSettlementPending(userId) : null;
    const setters = {
      setWorkState,
      setCounterUiLabel,
      setAttendanceStatus,
      setBillingAllowed,
      setPrimaryBlocker,
      setSessionStatus,
      setShiftBusinessDate,
      setNeedsPriorSettlement,
      setAwaitingManagerApproval,
      setLocked,
    };
    try {
      try {
        const wsRes = await cafeApi.workStateMe();
        const ws = unwrapData<CafeWorkStateSnapshot>(wsRes.data);
        if (ws && ws.role !== 'owner') {
          return applyWorkStateToGate(ws, localPendingDate, userId, setters);
        }
      } catch {
        /* fallback to desk/today */
      }

      if (!cafeCanViewCounterLedger(user)) {
        const res = await cafeApi.counterToday();
        const today = unwrapData<{
          carryover?: boolean;
          requiresPriorSettlement?: boolean;
          billingStatus?: string;
          billingOpen?: boolean;
          shiftBusinessDate?: string;
          session?: { status?: string } | null;
        }>(res.data);
        const billingOpen = Boolean(today.billingOpen);
        const needsPrior = Boolean(today.requiresPriorSettlement);
        const pendingDate = (today as { pendingSettlementDate?: string | null }).pendingSettlementDate;
        const awaitingApproval = Boolean(
          (today as { awaitingManagerApproval?: boolean }).awaitingManagerApproval ||
            pendingDate,
        );
        resolved = awaitingApproval
          ? 'CLOSED_PENDING'
          : resolveCafeBillingFromDesk({
              billingStatus: today.billingStatus,
              billingOpen: today.billingOpen,
              requiresPriorSettlement: awaitingApproval ? false : today.requiresPriorSettlement,
              session: today.session,
              todaySession: today.session,
            });
        setSessionStatus(resolved);
        setShiftBusinessDate(String(today.shiftBusinessDate ?? ''));
        const awaiting = awaitingApproval || Boolean(localPendingDate);
        if (awaiting && resolved !== 'CLOSED_PENDING') {
          resolved = 'CLOSED_PENDING';
        }
        setNeedsPriorSettlement(needsPrior && !awaiting);
        setAwaitingManagerApproval(awaiting);
        setLocked(needsPrior && !billingOpen && !awaiting);
        if (!awaiting && !needsPrior && userId) {
          void clearLocalSettlementPending(userId);
        }
        return resolved;
      }
      const res = await cafeApi.counterDeskSummary();
      const desk = unwrapData<{
        carryover?: boolean;
        requiresPriorSettlement?: boolean;
        billingStatus?: string;
        billingOpen?: boolean;
        shiftBusinessDate?: string;
        session?: { status?: string } | null;
        todaySession?: { status?: string } | null;
        sales?: { billCount?: number; totalSales?: number };
      }>(res.data);
      const billingOpen = Boolean(desk.billingOpen);
      const needsPrior = Boolean(desk.requiresPriorSettlement);
      const pendingDate = (desk as { pendingSettlementDate?: string | null }).pendingSettlementDate;
      const awaitingApproval = Boolean(
        (desk as { awaitingManagerApproval?: boolean }).awaitingManagerApproval || pendingDate,
      );
      resolved = resolveCafeBillingFromDesk(desk);
      setSessionStatus(resolved);
      setShiftBusinessDate(String(desk.shiftBusinessDate ?? ''));
      const awaiting = awaitingApproval || Boolean(localPendingDate);
      if (awaiting && resolved !== 'CLOSED_PENDING') {
        resolved = 'CLOSED_PENDING';
      }
      setNeedsPriorSettlement(needsPrior && !awaiting);
      setAwaitingManagerApproval(awaiting);
      setLocked(needsPrior && !billingOpen && !awaiting);
      if (!awaiting && !needsPrior && userId) {
        void clearLocalSettlementPending(userId);
      }
      return resolved;
    } catch {
      setLocked(false);
      return resolved;
    } finally {
      setLoading(false);
    }
  }, [enforce, userId, user]);

  useEffect(() => {
    if (!userId) return;
    void refresh();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void refresh();
    });
    const t = setInterval(() => void refresh(), 45_000);
    return () => {
      sub.remove();
      clearInterval(t);
    };
  }, [refresh]);

  const value = useMemo(
    () => ({
      loading,
      locked,
      needsPriorSettlement,
      awaitingManagerApproval,
      shiftBusinessDate,
      calendarToday: todayIst(),
      sessionStatus,
      workState,
      counterUiLabel,
      attendanceStatus,
      billingAllowed,
      primaryBlocker,
      refresh,
    }),
    [
      loading,
      locked,
      needsPriorSettlement,
      awaitingManagerApproval,
      shiftBusinessDate,
      sessionStatus,
      workState,
      counterUiLabel,
      attendanceStatus,
      billingAllowed,
      primaryBlocker,
      refresh,
    ],
  );

  return <GateCtx.Provider value={value}>{children}</GateCtx.Provider>;
}

export function useCafeCounterGate() {
  const ctx = useContext(GateCtx);
  if (!ctx) {
    throw new Error('useCafeCounterGate must be used within CafeCounterGateProvider');
  }
  return ctx;
}
