import type {
  BranchCounterBillingStatus,
  BranchCounterTodayPayload,
} from './branch-counter-types';

/**
 * UI-only mock until backend counter APIs are approved & wired.
 * Change `MOCK_COUNTER_SCENARIO` to preview flows in the app.
 */
export let MOCK_COUNTER_SCENARIO: BranchCounterBillingStatus = 'NOT_OPENED';

const TODAY = '2025-09-22';
const YESTERDAY = '2025-09-21';

const baseTotals = {
  cashSales: 32400,
  upiSales: 46800,
  cardSales: 5300,
  otherSales: 0,
  totalSales: 84500,
  billCount: 42,
  cashExpenses: 3450,
  returns: 1250,
  expectedCashInDrawer: 28950,
  netHandoverCash: 28950,
};

function permissionsFor(role: 'biller' | 'manager'): BranchCounterTodayPayload['permissions'] {
  if (role === 'manager') {
    return {
      mustOpenCounterToBill: false,
      canOpenCounter: true,
      canCloseCounter: true,
      canBillWithoutCounterOpen: true,
      canApproveCounterSettlement: true,
    };
  }
  return {
    mustOpenCounterToBill: true,
    canOpenCounter: true,
    canCloseCounter: true,
    canBillWithoutCounterOpen: false,
    canApproveCounterSettlement: false,
  };
}

export function buildMockCounterPayload(
  scenario: BranchCounterBillingStatus,
  role: 'biller' | 'manager' = 'biller',
): BranchCounterTodayPayload {
  const perms = permissionsFor(role);
  const sessionOpen: BranchCounterTodayPayload['session'] = {
    id: 'mock-session-1',
    retailBranchId: 'branch-1',
    employeeUserId: 'user-1',
    employeeName: 'Ravi Kumar',
    businessDate: TODAY,
    status: 'OPEN',
    openedAt: `${TODAY}T09:04:00+05:30`,
    openingCash: 5000,
    runningMinutes: 72,
  };
  const staleSession: BranchCounterTodayPayload['staleSession'] = {
    id: 'mock-session-stale',
    retailBranchId: 'branch-1',
    employeeUserId: 'user-1',
    employeeName: 'Ravi Kumar',
    businessDate: YESTERDAY,
    status: 'OPEN',
    openedAt: `${YESTERDAY}T09:00:00+05:30`,
    openingCash: 3000,
  };

  switch (scenario) {
    case 'OPEN':
      return {
        billingStatus: 'OPEN',
        billingOpen: true,
        businessDate: TODAY,
        todayCalendarDate: TODAY,
        requiresPriorSettlement: false,
        pendingSettlementDate: null,
        awaitingManagerApproval: false,
        permissions: perms,
        session: sessionOpen,
        staleSession: null,
        shiftTotals: { ...baseTotals, expectedCashInDrawer: 5000 + 32400 - 3450, netHandoverCash: 33950 },
        salesTrend: { totalSalesPctVsYesterday: 12, billCountPctVsYesterday: 8 },
      };
    case 'OPEN_STALE':
      return {
        billingStatus: 'OPEN_STALE',
        billingOpen: true,
        businessDate: YESTERDAY,
        todayCalendarDate: TODAY,
        requiresPriorSettlement: true,
        pendingSettlementDate: null,
        awaitingManagerApproval: false,
        permissions: perms,
        session: null,
        staleSession,
        shiftTotals: baseTotals,
        salesTrend: undefined,
      };
    case 'CLOSED_PENDING':
      return {
        billingStatus: 'CLOSED_PENDING',
        billingOpen: false,
        businessDate: YESTERDAY,
        todayCalendarDate: TODAY,
        requiresPriorSettlement: true,
        pendingSettlementDate: YESTERDAY,
        awaitingManagerApproval: true,
        permissions: { ...perms, canOpenCounter: false },
        session: null,
        staleSession: null,
        shiftTotals: baseTotals,
      };
    case 'CLOSED':
      return {
        billingStatus: 'CLOSED',
        billingOpen: false,
        businessDate: TODAY,
        todayCalendarDate: TODAY,
        requiresPriorSettlement: false,
        pendingSettlementDate: null,
        awaitingManagerApproval: false,
        permissions: perms,
        session: null,
        staleSession: null,
        shiftTotals: {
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
        },
        salesTrend: { totalSalesPctVsYesterday: 0, billCountPctVsYesterday: 0 },
      };
    case 'NOT_OPENED':
    default:
      return {
        billingStatus: 'NOT_OPENED',
        billingOpen: false,
        businessDate: TODAY,
        todayCalendarDate: TODAY,
        requiresPriorSettlement: false,
        pendingSettlementDate: null,
        awaitingManagerApproval: false,
        permissions: perms,
        session: null,
        staleSession: null,
        shiftTotals: {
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
        },
        salesTrend: { totalSalesPctVsYesterday: null, billCountPctVsYesterday: null },
      };
  }
}

/** Simulate open counter — UI preview only */
export function mockOpenCounter(openingCash: number): BranchCounterTodayPayload {
  MOCK_COUNTER_SCENARIO = 'OPEN';
  const p = buildMockCounterPayload('OPEN');
  if (p.session) p.session.openingCash = openingCash;
  p.shiftTotals.expectedCashInDrawer = openingCash;
  return p;
}

export function mockCloseCounterHandover(): void {
  MOCK_COUNTER_SCENARIO = 'CLOSED_PENDING';
}

export function getMockCounterPayload(isManager: boolean): BranchCounterTodayPayload {
  return buildMockCounterPayload(MOCK_COUNTER_SCENARIO, isManager ? 'manager' : 'biller');
}
