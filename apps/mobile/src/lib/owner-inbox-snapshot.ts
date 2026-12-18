import { manufacturingApi } from './api';
import type { BranchSummary } from './branch-context';
import { monthStart, todayIso } from './format';
import { unwrapData } from './unwrap';
import type { OwnerInboxItem } from '../hooks/use-owner-inbox';
import { loadOwnerSalesReport } from '../screens/manufacturing/sales/owner-sales-report-load';

export type OwnerInboxSnapshot = {
  items: OwnerInboxItem[];
  totalPending: number;
  counts: {
    expenses: number;
    stockRequests: number;
    icPos: number;
    todayBills: number;
    todaySales: number;
    handovers: number;
    returns: number;
    leave: number;
    payments: number;
    inbound: number;
  };
};

type PoRow = { status?: string };

function countIcPosPending(orders: PoRow[]): number {
  return orders.filter((o) => {
    const s = String(o.status ?? '').toUpperCase();
    return s === 'PENDING_L1' || s === 'PENDING_L2' || s === 'DRAFT';
  }).length;
}

function mapRetailBranch(b: Record<string, unknown>): BranchSummary {
  return {
    id: String(b.id),
    name: String(b.name ?? b.displayName ?? 'Branch'),
    code: String(b.code ?? ''),
    legalEntityId: b.legalEntityId != null ? String(b.legalEntityId) : null,
  };
}

/** Tenant-wide owner inbox + branch desk items for the active branch. */
export async function fetchOwnerInboxSnapshot(branchId?: string): Promise<OwnerInboxSnapshot> {
  const from = monthStart();
  const to = todayIso();
  const today = todayIso();

  const [expRes, stockRes, icRes, branchesRes, deskRes, handoverRes, returnsRes, leaveRes, paymentsRes] =
    await Promise.all([
      manufacturingApi.listExpenses({ from, to }).catch(() => null),
      manufacturingApi.listRetailBranchStockRequests({ status: 'PENDING' }).catch(() => null),
      manufacturingApi.listInterCompanyPurchaseOrders({ role: 'all' }).catch(() => null),
      manufacturingApi.myRetailBranches().catch(() => null),
      branchId ? manufacturingApi.branchDeskDashboard(branchId).catch(() => null) : Promise.resolve(null),
      branchId ? manufacturingApi.branchCounterPendingSettlements(branchId).catch(() => null) : Promise.resolve(null),
      branchId ? manufacturingApi.listRetailSaleReturns(branchId, 'PENDING_REFUND').catch(() => null) : Promise.resolve(null),
      branchId ? manufacturingApi.hrmLeaveRequests('PENDING', branchId).catch(() => null) : Promise.resolve(null),
      manufacturingApi.pendingSalePayments().catch(() => null),
    ]);

  const expData = expRes
    ? unwrapData<{ pendingCount?: number }>(expRes.data)
    : { pendingCount: 0 };
  const expenseCount = Number(expData.pendingCount ?? 0);

  const stockData = stockRes
    ? unwrapData<{ requests?: unknown[] }>(stockRes.data)
    : { requests: [] };
  const stockCount = (stockData.requests ?? []).length;

  const icData = icRes
    ? unwrapData<{ purchaseOrders?: PoRow[] }>(icRes.data)
    : { purchaseOrders: [] };
  const icCount = countIcPosPending(icData.purchaseOrders ?? []);

  const branches = branchesRes
    ? (unwrapData<{ branches?: Array<Record<string, unknown>> }>(branchesRes.data).branches ?? []).map(
        mapRetailBranch,
      )
    : [];
  let todayBills = 0;
  let todaySales = 0;
  if (branches.length) {
    try {
      const salesToday = await loadOwnerSalesReport({
        period: { from: today, to: today },
        scopeMode: 'all',
        selectedCompanyId: null,
        selectedBranchId: null,
        branches,
      });
      todayBills = salesToday.summary.billCount;
      todaySales = salesToday.summary.grandTotal;
    } catch {
      todayBills = 0;
      todaySales = 0;
    }
  }

  const desk = deskRes
    ? unwrapData<{ summary?: { pendingExpenseCount?: number; pendingReceipts?: number } }>(deskRes.data)
    : null;
  const handover = handoverRes
    ? unwrapData<{ pendingCount?: number; settlements?: unknown[] }>(handoverRes.data)
    : null;
  const returns = returnsRes ? unwrapData<{ returns?: unknown[] }>(returnsRes.data) : null;
  const leave = leaveRes ? unwrapData<{ requests?: unknown[] }>(leaveRes.data) : null;
  const payments = paymentsRes ? unwrapData<{ payments?: unknown[] }>(paymentsRes.data) : null;

  const inboundCount = Number(desk?.summary?.pendingReceipts ?? 0);
  const handoverCount = Number(
    handover?.pendingCount ?? (handover?.settlements as unknown[] | undefined)?.length ?? 0,
  );
  const returnCount = (returns?.returns ?? []).length;
  const leaveCount = (leave?.requests ?? []).length;
  const paymentCount = (payments?.payments ?? []).length;

  const items: OwnerInboxItem[] = [];

  if (expenseCount > 0) {
    items.push({
      id: 'expenses',
      title: 'Branch expenses',
      subtitle: 'Approve or reject across all outlets',
      count: expenseCount,
      tone: 'warning',
      icon: 'cash',
      route: 'OwnerExpenseReport',
    });
  }
  if (stockCount > 0) {
    items.push({
      id: 'stock-requests',
      title: 'Branch stock requests',
      subtitle: 'Outlets waiting for plant / depot approval',
      count: stockCount,
      tone: 'danger',
      icon: 'inventory',
      route: 'OwnerStockRequests',
    });
  }
  if (icCount > 0) {
    items.push({
      id: 'ic-po',
      title: 'Inter-company POs',
      subtitle: 'Child company ordered from factory',
      count: icCount,
      tone: 'warning',
      icon: 'business',
      route: 'OwnerInterCompanyPo',
    });
  }
  if (todayBills > 0) {
    items.push({
      id: 'sales-today',
      title: "Today's sales",
      subtitle: `${todayBills} bill${todayBills === 1 ? '' : 's'} across branches`,
      count: todayBills,
      tone: 'info',
      icon: 'chart',
      route: 'OwnerSalesReport',
    });
  }
  if (handoverCount > 0) {
    items.push({
      id: 'handovers',
      title: 'Biller cash handovers',
      subtitle: 'Counter close — verify cash in drawer',
      count: handoverCount,
      tone: 'danger',
      icon: 'wallet',
      openCounters: true,
    });
  }
  if (returnCount > 0) {
    items.push({
      id: 'returns',
      title: 'Sale returns',
      subtitle: 'Refund after customer return',
      count: returnCount,
      tone: 'warning',
      icon: 'receipt',
      route: 'BranchSaleReturns',
    });
  }
  if (leaveCount > 0) {
    items.push({
      id: 'leave',
      title: 'Leave requests',
      subtitle: 'Team leave awaiting approval',
      count: leaveCount,
      tone: 'info',
      icon: 'people',
      route: 'BranchLeaveApprovals',
    });
  }
  if (paymentCount > 0) {
    items.push({
      id: 'payments',
      title: 'Customer payments',
      subtitle: 'Payment proofs — accounts desk',
      count: paymentCount,
      tone: 'info',
      icon: 'bank',
      route: 'BranchReceipts',
    });
  }
  if (inboundCount > 0) {
    items.push({
      id: 'inbound',
      title: 'Stock to receive',
      subtitle: 'Confirm plant / transfer deliveries',
      count: inboundCount,
      tone: 'info',
      icon: 'truck',
      route: 'BranchStockInbound',
    });
  }

  const actionPending =
    expenseCount + stockCount + icCount + handoverCount + returnCount + leaveCount + paymentCount + inboundCount;

  return {
    items,
    totalPending: actionPending,
    counts: {
      expenses: expenseCount,
      stockRequests: stockCount,
      icPos: icCount,
      todayBills,
      todaySales,
      handovers: handoverCount,
      returns: returnCount,
      leave: leaveCount,
      payments: paymentCount,
      inbound: inboundCount,
    },
  };
}
