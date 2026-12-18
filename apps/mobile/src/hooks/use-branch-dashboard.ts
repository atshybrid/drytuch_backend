import { useCallback, useMemo, useState } from 'react';
import { manufacturingApi } from '../lib/api';
import { ApiError } from '@gumasta/mobile-api';
import { unwrapData } from '../lib/unwrap';
import { formatInr, monthStart, todayIso, yesterdayIso } from '../lib/format';
import {
  getUserPermissions,
  mfgCanBranchAttendance,
  mfgCanBranchExpenses,
  mfgCanBranchFinance,
  mfgCanBranchSales,
  mfgCanBranchStock,
} from '../lib/branch-permissions';
import { useAuth } from '../lib/auth-context';
import type { BranchSummary } from '../lib/branch-context';
import { aggregateRetailPayments } from '../screens/manufacturing/sales/split-payment-utils';

export type AttentionItem = {
  id: string;
  title: string;
  message: string;
  actionLabel?: string;
  tone: 'danger' | 'warning' | 'info';
  screen: string;
};

export type ActivityItem = {
  id: string;
  type: 'sale' | 'payment' | 'stock' | 'expense';
  title: string;
  subtitle: string;
  amount?: string;
  meta?: string;
  at: string;
  /** Supply bill UUID when type is sale (from activity id `sale-<uuid>`). */
  supplyBillId?: string;
};

export function supplyBillIdFromActivity(item: ActivityItem): string | undefined {
  if (item.supplyBillId) return item.supplyBillId;
  if (item.type !== 'sale') return undefined;
  if (item.id.startsWith('sale-')) return item.id.slice(5);
  return undefined;
}

export type PaymentBreakdown = {
  cash: number;
  upi: number;
  card: number;
  others: number;
};

export type SalesChartPoint = {
  date: string;
  label: string;
  total: number;
};

export type StaffSalesRow = {
  staffKey: string;
  staffName: string;
  employeeCode?: string;
  billCount: number;
  grandTotal: number;
};

export type BranchDashboardData = {
  displayDate: string;
  kpis: {
    todaySales: number;
    collections: number;
    outstanding: number;
    lowStock: number;
    salesTrend?: number | null;
    billCount: number;
    billCountTrend?: number | null;
    cashCollected: number;
    cashCollectedTrend?: number | null;
  };
  sales: {
    billCount: number;
    grossSales: number;
    returns: number;
    netSales: number;
    trend?: number | null;
  };
  stock: {
    lowStock: number;
    outOfStock: number;
    pendingIn: number;
    pendingOut: number;
  };
  finance: {
    cash: number;
    bank: number;
    receivables: number;
    expenses: number;
    pendingExpenseCount?: number;
  } | null;
  attendance: {
    staff: number;
    present: number;
    absent: number;
    late: number;
  } | null;
  attention: AttentionItem[];
  activity: ActivityItem[];
  payments: PaymentBreakdown;
  salesChart: SalesChartPoint[];
  mtdSales: number;
  salesByStaff: StaffSalesRow[];
};

const EMPTY: BranchDashboardData = {
  displayDate: '',
  kpis: {
    todaySales: 0,
    collections: 0,
    outstanding: 0,
    lowStock: 0,
    billCount: 0,
    cashCollected: 0,
  },
  sales: { billCount: 0, grossSales: 0, returns: 0, netSales: 0 },
  stock: { lowStock: 0, outOfStock: 0, pendingIn: 0, pendingOut: 0 },
  finance: null,
  attendance: null,
  attention: [],
  activity: [],
  payments: { cash: 0, upi: 0, card: 0, others: 0 },
  salesChart: [],
  mtdSales: 0,
  salesByStaff: [],
};

type BillRow = {
  id: string;
  billNo?: string;
  billDate?: string;
  createdAt?: string;
  customerName?: string;
  paymentMode?: string;
  grandTotal?: number;
  amountPaid?: number;
  balanceDue?: number;
  status?: string;
  payments?: Array<{ paymentMode?: string; amount?: number }>;
};

function sumBills(bills: BillRow[], pick: (b: BillRow) => number) {
  return bills.reduce((s, b) => s + pick(b), 0);
}

function pctChange(current: number, previous: number) {
  if (previous <= 0) return undefined;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

function mapDeskPayload(raw: Record<string, unknown>): BranchDashboardData {
  const glance = (raw.glance as Record<string, unknown>) ?? {};
  const summary = (raw.summary as Record<string, unknown>) ?? {};
  const payments = (raw.payments as PaymentBreakdown) ?? EMPTY.payments;
  const salesChart = (raw.salesChart as SalesChartPoint[]) ?? [];
  const attention = (raw.attention as AttentionItem[]) ?? [];
  const activityRaw = (raw.activity as Array<Record<string, unknown>>) ?? [];

  const todaySales = Number(glance.todaySales ?? 0);
  const mtdSales = Number(glance.mtdSales ?? 0);
  const billCount = Number(glance.billCount ?? 0);
  const salesByStaff = (raw.salesByStaff as StaffSalesRow[]) ?? [];
  const cashCollected = Number(glance.cashCollected ?? 0);
  const lowStock = Number(glance.stockAlerts ?? 0);
  const outstanding = Number(summary.outstanding ?? 0);
  const pendingReceipts = Number(summary.pendingReceipts ?? 0);

  const activity: ActivityItem[] = activityRaw.map((row) => {
    const id = String(row.id);
    const type = (row.type as ActivityItem['type']) ?? 'sale';
    return {
      id,
      type,
      title: String(row.title ?? ''),
      subtitle: String(row.subtitle ?? ''),
      amount: row.amount != null ? formatInr(Number(row.amount)) : undefined,
      meta: row.meta != null ? String(row.meta) : undefined,
      at: String(row.at ?? ''),
      supplyBillId: type === 'sale' && id.startsWith('sale-') ? id.slice(5) : undefined,
    };
  });

  return {
    displayDate: String(raw.displayDate ?? ''),
    kpis: {
      todaySales,
      collections: cashCollected,
      outstanding,
      lowStock,
      salesTrend: glance.todaySalesTrend as number | null | undefined,
      billCount,
      billCountTrend: glance.billCountTrend as number | null | undefined,
      cashCollected,
      cashCollectedTrend: glance.cashCollectedTrend as number | null | undefined,
    },
    sales: {
      billCount,
      grossSales: todaySales,
      returns: 0,
      netSales: todaySales,
      trend: glance.todaySalesTrend as number | null | undefined,
    },
    stock: {
      lowStock,
      outOfStock: 0,
      pendingIn: pendingReceipts,
      pendingOut: 0,
    },
    finance: {
      cash: payments.cash,
      bank: payments.card + payments.upi,
      receivables: outstanding,
      expenses: Number(summary.pendingExpenseTotal ?? 0),
      pendingExpenseCount: Number(summary.pendingExpenseCount ?? 0),
    },
    attendance: (raw.attendance as BranchDashboardData['attendance']) ?? null,
    attention,
    activity,
    payments,
    salesChart,
    mtdSales,
    salesByStaff,
  };
}

export function useBranchDashboard(branch: BranchSummary | null) {
  const { user } = useAuth();
  const permissions = useMemo(() => getUserPermissions(user), [user]);
  const [data, setData] = useState<BranchDashboardData>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLegacy = useCallback(async () => {
    if (!branch) return;
    const today = todayIso();
    const yesterday = yesterdayIso();

    const canSales = mfgCanBranchSales(permissions);
    const canStock = mfgCanBranchStock(permissions);
    const canExpenses = mfgCanBranchExpenses(permissions);
    const canFinance = mfgCanBranchFinance(permissions);
    const canAttendance = mfgCanBranchAttendance(permissions);

    const [branchRes, stockRes, todaySalesRes, yesterdaySalesRes, openSalesRes, requestsRes, expensesRes, punchesRes] =
      await Promise.all([
        manufacturingApi.getRetailBranch(branch.id),
        canStock ? manufacturingApi.branchStock(branch.id) : Promise.resolve(null),
        canSales ? manufacturingApi.retailBranchSalesReport(branch.id, { from: today, to: today }) : Promise.resolve(null),
        canSales ? manufacturingApi.retailBranchSalesReport(branch.id, { from: yesterday, to: yesterday }) : Promise.resolve(null),
        canSales ? manufacturingApi.retailBranchSalesReport(branch.id, { from: monthStart(), to: today }) : Promise.resolve(null),
        canStock ? manufacturingApi.listBranchStockRequests(branch.id) : Promise.resolve(null),
        canExpenses ? manufacturingApi.branchExpenses(branch.id, { from: today, to: today }) : Promise.resolve(null),
        canAttendance ? manufacturingApi.hrmAttendancePunches(today, today).catch(() => null) : Promise.resolve(null),
      ]);

    const branchData = unwrapData<{ branch?: Record<string, unknown> }>(branchRes.data).branch ?? {};
    const staff = (branchData.staff as Array<Record<string, unknown>>) ?? [];
    const staffIds = new Set(
      staff.map((s) => String((s.employee as Record<string, unknown>)?.id ?? '')).filter(Boolean),
    );

    const todayBills = unwrapData<{ bills?: BillRow[]; summary?: { grandTotal?: number; billCount?: number } }>(
      todaySalesRes?.data ?? {},
    );
    const yesterdayBills = unwrapData<{ summary?: { grandTotal?: number } }>(yesterdaySalesRes?.data ?? {});
    const openBills = unwrapData<{ bills?: BillRow[]; summary?: { grandTotal?: number } }>(
      openSalesRes?.data ?? {},
    );
    const mtdFromMonth = Number(openBills.summary?.grandTotal ?? 0);
    const byStaffRaw = unwrapData<{ byStaff?: StaffSalesRow[] }>(todaySalesRes?.data ?? {}).byStaff ?? [];

    const billsToday = todayBills.bills ?? [];
    const grossToday = Number(todayBills.summary?.grandTotal ?? sumBills(billsToday, (b) => Number(b.grandTotal ?? 0)));
    const collections = sumBills(billsToday, (b) => {
      const mode = String(b.paymentMode ?? '').toUpperCase();
      if (mode === 'CREDIT') return Number(b.amountPaid ?? 0);
      return Number(b.grandTotal ?? 0);
    });
    const outstanding = (openBills.bills ?? [])
      .filter((b) => {
        const mode = String(b.paymentMode ?? '').toUpperCase();
        const status = String(b.status ?? '').toUpperCase();
        return mode === 'CREDIT' && ['OPEN', 'PARTIALLY_PAID'].includes(status) && Number(b.balanceDue ?? 0) > 0;
      })
      .reduce((s, b) => s + Number(b.balanceDue ?? 0), 0);

    const returns = billsToday
      .filter((b) => String(b.status ?? '').toUpperCase().includes('RETURN') || Number(b.grandTotal ?? 0) < 0)
      .reduce((s, b) => s + Math.abs(Number(b.grandTotal ?? 0)), 0);

    const stockPayload = stockRes
      ? unwrapData<{
          items?: Array<{ quantity?: number; lowStock?: boolean }>;
          summary?: { lowSkuCount?: number };
        }>(stockRes.data)
      : null;
    const items = stockPayload?.items ?? [];
    const lowStock = Number(stockPayload?.summary?.lowSkuCount ?? items.filter((i) => i.lowStock).length);
    const outOfStock = items.filter((i) => Number(i.quantity ?? 0) <= 0).length;

    const requests = requestsRes
      ? unwrapData<{ requests?: Array<{ status?: string }> }>(requestsRes.data).requests ?? []
      : [];
    const pendingIn = requests.filter((r) => ['PENDING', 'APPROVED', 'DISPATCHED'].includes(String(r.status ?? ''))).length;
    const pendingOut = requests.filter((r) => String(r.status ?? '') === 'PENDING').length;

    const expensesSummary = expensesRes
      ? unwrapData<{ summary?: { approvedTotal?: number; total?: number } }>(expensesRes.data).summary
      : null;
    const expensesToday = Number(expensesSummary?.approvedTotal ?? expensesSummary?.total ?? 0);

    const payToday = aggregateRetailPayments(billsToday);
    const cashToday = payToday.cash;
    const upiToday = payToday.upi;
    const bankToday = payToday.card;

    const punches = punchesRes
      ? unwrapData<{ punches?: Array<{ employeeId?: string; punchType?: string; punchedAt?: string }> }>(
          punchesRes.data,
        ).punches ?? []
      : [];
    const branchPunches = punches.filter((p) => staffIds.has(String(p.employeeId ?? '')));
    const checkedIn = new Set(
      branchPunches.filter((p) => String(p.punchType ?? '') === 'CHECK_IN').map((p) => String(p.employeeId)),
    );
    const present = checkedIn.size;
    const staffCount = staff.length;
    const absent = Math.max(staffCount - present, 0);

    const attention: AttentionItem[] = [];
    if (lowStock > 0) {
      attention.push({
        id: 'low-stock',
        title: 'Stock running low',
        message: `${lowStock} item${lowStock === 1 ? '' : 's'} — reorder soon`,
        actionLabel: 'View stock',
        tone: 'danger',
        screen: 'BranchLowStock',
      });
    }
    if (pendingOut > 0) {
      attention.push({
        id: 'stock-req',
        title: 'Stock requests pending',
        message: `${pendingOut} request${pendingOut === 1 ? '' : 's'} waiting for you`,
        actionLabel: 'Review',
        tone: 'warning',
        screen: 'BranchStock',
      });
    }
    if (outstanding > 0) {
      attention.push({
        id: 'receivables',
        title: 'Collections pending',
        message: `${formatInr(outstanding)} yet to collect`,
        actionLabel: 'View sales',
        tone: 'info',
        screen: 'BranchSale',
      });
    }
    if (staffCount > 0 && absent > 0 && branchPunches.length > 0) {
      attention.push({
        id: 'attendance',
        title: 'Attendance',
        message: `${absent} staff haven’t checked in`,
        actionLabel: 'View attendance',
        tone: 'warning',
        screen: 'BranchAttendance',
      });
    }

    const activity: ActivityItem[] = [];
    for (const b of billsToday.slice(0, 8)) {
      activity.push({
        id: `sale-${b.id}`,
        type: 'sale',
        title: `Invoice #${b.billNo ?? '—'}`,
        subtitle: String(b.customerName ?? 'Walk-in'),
        amount: formatInr(Number(b.grandTotal ?? 0)),
        at: String(b.createdAt ?? b.billDate ?? ''),
        supplyBillId: String(b.id),
      });
    }
    for (const r of requests.slice(0, 4)) {
      const req = r as Record<string, unknown>;
      activity.push({
        id: `req-${String(req.id)}`,
        type: 'stock',
        title: 'Stock request',
        subtitle: String(req.requestNo ?? 'Request'),
        meta: String(req.status ?? 'Pending'),
        at: String(req.createdAt ?? ''),
      });
    }
    activity.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

    const yesterdayTotal = Number(yesterdayBills.summary?.grandTotal ?? 0);
    const trend = pctChange(grossToday, yesterdayTotal);

    const chartDays: SalesChartPoint[] = [];
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const iso = d.toISOString().slice(0, 10);
      chartDays.push({
        date: iso,
        label: d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }),
        total: i === 0 ? grossToday : i === 1 ? yesterdayTotal : 0,
      });
    }
    const displayDate = new Date().toLocaleDateString('en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Kolkata',
    });

    setData({
      displayDate,
      kpis: {
        todaySales: grossToday,
        collections,
        outstanding,
        lowStock,
        salesTrend: trend,
        billCount: Number(todayBills.summary?.billCount ?? billsToday.length),
        cashCollected: cashToday,
        cashCollectedTrend: pctChange(cashToday, 0),
      },
      sales: {
        billCount: Number(todayBills.summary?.billCount ?? billsToday.length),
        grossSales: grossToday,
        returns,
        netSales: grossToday - returns,
        trend,
      },
      stock: { lowStock, outOfStock, pendingIn, pendingOut },
      finance: canFinance
        ? {
            cash: cashToday,
            bank: bankToday,
            receivables: outstanding,
            expenses: expensesToday,
            pendingExpenseCount: 0,
          }
        : null,
      attendance: staffCount > 0 ? { staff: staffCount, present, absent, late: 0 } : null,
      attention,
      activity: activity.slice(0, 6),
      payments: {
        cash: payToday.cash,
        upi: payToday.upi,
        card: payToday.card,
        others: payToday.others,
      },
      salesChart: chartDays,
      mtdSales: mtdFromMonth,
      salesByStaff: byStaffRaw.map((r) => ({
        staffKey: String(r.staffKey ?? ''),
        staffName: String(r.staffName ?? 'Staff'),
        employeeCode: r.employeeCode,
        billCount: Number(r.billCount ?? 0),
        grandTotal: Number(r.grandTotal ?? 0),
      })),
    });
  }, [branch, permissions]);

  const load = useCallback(async () => {
    if (!branch) return;
    setLoading(true);
    setError(null);

    try {
      const deskRes = await manufacturingApi.branchDeskDashboard(branch.id);
      const desk = unwrapData<Record<string, unknown>>(deskRes.data);
      if (desk.glance) {
        setData(mapDeskPayload(desk));
        setLoading(false);
        return;
      }
    } catch {
      // fall through to legacy compose
    }

    try {
      await loadLegacy();
    } catch (e) {
      const msg =
        e instanceof ApiError && e.message
          ? e.message
          : 'Unable to load branch dashboard';
      if (__DEV__) console.warn('[branch-dashboard] load failed', e);
      setError(msg);
      setData(EMPTY);
    }
    setLoading(false);
  }, [branch, loadLegacy]);

  return { data, loading, error, reload: load };
}
