import { cafeApi } from './api';
import {
  resolveCafeBillingFromDesk,
  resolveCafeBillingStatus,
  type CounterSessionStatus,
} from './cafe-counter-status';
import { unwrapData } from './unwrap';

/** Authoritative billing gate for biller / Bill tab (counter/today + dashboard). */
export async function fetchCafeBillingStatusForApp(): Promise<CounterSessionStatus> {
  try {
    const res = await cafeApi.counterToday();
    const today = unwrapData<{
      billingStatus?: string;
      billingOpen?: boolean;
      requiresPriorSettlement?: boolean;
      session?: { status?: string } | null;
    }>(res.data);
    return resolveCafeBillingFromDesk({
      billingStatus: today.billingStatus,
      billingOpen: today.billingOpen,
      requiresPriorSettlement: today.requiresPriorSettlement,
      session: today.session,
      todaySession: today.session,
    });
  } catch {
    /* dashboard fallback */
  }
  try {
    const dashRes = await cafeApi.dashboard();
    const dash = unwrapData<{
      counter?: {
        billingOpen?: boolean;
        billingStatus?: string;
        session?: { status?: string } | null;
      };
      stats?: { counterOpen?: boolean; counterStatus?: string };
    }>(dashRes.data);
    return resolveCafeBillingStatus(
      dash.counter?.billingStatus ?? dash.stats?.counterStatus,
      dash.counter?.session?.status,
      false,
      dash.counter?.billingOpen ?? dash.stats?.counterOpen,
    );
  } catch {
    return 'NOT_OPENED';
  }
}

export type CafeCounterDeskPayload = {
  carryover?: boolean;
  requiresPriorSettlement?: boolean;
  shiftBusinessDate?: string;
  businessDate?: string;
  session?: Record<string, unknown> | null;
  todaySession?: Record<string, unknown> | null;
  balances?: { counter?: number; cash?: number; bank?: number; ledgerReady?: boolean };
  shift?: {
    openingCash?: number;
    cashSales?: number;
    cashExpenses?: number;
    expectedInDrawer?: number;
  };
  sales?: {
    billCount?: number;
    totalSales?: number;
    byPayment?: Record<string, number>;
    topItems?: Array<{ name: string; qty: number; amount: number }>;
  };
  billingStatus?: string;
  billingOpen?: boolean;
  pendingSettlementDate?: string | null;
  awaitingManagerApproval?: boolean;
  closingShiftBusinessDate?: string;
  requiresLateCloseReason?: boolean;
};

/** Desk summary with counter/today fallback when summary fails (network / treasury). */
export async function fetchCafeCounterDesk(): Promise<{
  desk: CafeCounterDeskPayload;
  source: 'desk-summary' | 'counter-today';
}> {
  try {
    const res = await cafeApi.counterDeskSummary();
    const desk = unwrapData<CafeCounterDeskPayload>(res.data);
    if (desk) {
      return { desk, source: 'desk-summary' };
    }
  } catch {
    /* fall through */
  }
  const res = await cafeApi.counterToday();
  const today = unwrapData<CafeCounterDeskPayload>(res.data);
  return {
    desk: {
      session: today.session,
      todaySession: today.session,
      billingStatus: today.billingStatus,
      billingOpen: today.billingOpen,
      requiresPriorSettlement: today.requiresPriorSettlement,
      shiftBusinessDate: today.shiftBusinessDate,
      businessDate: today.businessDate,
      carryover: today.carryover,
      shift: today.shift,
      sales: today.sales,
    },
    source: 'counter-today',
  };
}
