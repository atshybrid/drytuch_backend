/** UI + future API contract for manufacturing trade branch counter (per employee shift). */

export type BranchCounterBillingStatus =
  | 'NOT_OPENED'
  | 'OPEN'
  | 'OPEN_STALE'
  | 'CLOSED_PENDING'
  | 'CLOSED';

export type BranchCounterDeskAction =
  | 'OPEN_COUNTER'
  | 'CLOSE_HANDOVER'
  | 'WAIT_MANAGER_APPROVAL'
  | 'BILL'
  | 'MANAGER_BILL';

export type BranchCounterPermissions = {
  /** Biller must open own counter before billing */
  mustOpenCounterToBill: boolean;
  /** Can POST open counter */
  canOpenCounter: boolean;
  /** Can close / submit handover */
  canCloseCounter: boolean;
  /** Manager: bill without personal counter open (branch counter treated as open) */
  canBillWithoutCounterOpen: boolean;
  /** Approve pending biller handover */
  canApproveCounterSettlement: boolean;
};

export type BranchCounterSession = {
  id: string;
  retailBranchId: string;
  employeeUserId: string;
  employeeName: string;
  businessDate: string;
  status: 'OPEN' | 'CLOSED' | 'PENDING_APPROVAL';
  openedAt: string;
  openingCash: number;
  runningMinutes?: number;
};

export type BranchCounterShiftTotals = {
  cashSales: number;
  upiSales: number;
  cardSales: number;
  otherSales: number;
  totalSales: number;
  billCount: number;
  cashExpenses: number;
  returns: number;
  saleReturnCashRefunds?: number;
  saleReturnRefunds?: Array<{
    id: string;
    returnNo: string;
    billNo: string;
    refundTotal: number;
    refundMode: string;
    refundedAt: string;
  }>;
  expectedCashInDrawer: number;
  netHandoverCash: number;
};

export type BranchCounterHandoverManager = {
  id: string;
  name: string;
  role: string;
  isPrimary?: boolean;
};

export type BranchCounterPendingHandover = {
  amount: number;
  managerEmployeeId: string | null;
  managerName: string | null;
  sentAt: string | null;
};

export type BranchCounterTodayPayload = {
  billingStatus: BranchCounterBillingStatus;
  billingOpen: boolean;
  businessDate: string;
  todayCalendarDate: string;
  displayDate?: string;
  /** Authoritative next step from API — prefer over client guesses. */
  deskAction?: BranchCounterDeskAction;
  /** Business date blocking open/bill (stale OPEN or pending handover). */
  blockingSessionDate?: string | null;
  requiresPriorSettlement: boolean;
  pendingSettlementDate: string | null;
  awaitingManagerApproval: boolean;
  pendingSettlement?: {
    id: string;
    businessDate: string;
    actualCash?: number | null;
    expectedCash?: number | null;
  } | null;
  /** All CLOSED_PENDING handovers for this biller (oldest blocks open). */
  pendingHandoverCount?: number;
  pendingHandoverDates?: string[];
  permissions: BranchCounterPermissions;
  session: BranchCounterSession | null;
  staleSession: BranchCounterSession | null;
  shiftTotals: BranchCounterShiftTotals;
  salesTrend?: {
    totalSalesPctVsYesterday?: number | null;
    billCountPctVsYesterday?: number | null;
  };
  handoverManagers?: BranchCounterHandoverManager[];
  defaultHandoverManagerEmployeeId?: string | null;
  pendingHandover?: BranchCounterPendingHandover | null;
};
