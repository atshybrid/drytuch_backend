import type { PrismaService } from '../../common/prisma/prisma.service';
import {
  addIstCalendarDays,
  dbDateFromIstCalendar,
  istCalendarDate,
} from './manufacturing-date.util';
import { round2 } from './manufacturing-branch-incentive.util';
import {
  loadActiveBranches,
  matchBranchFromText,
  periodFromCashExamText,
  type BranchRow,
} from './manufacturing-agent-cash-examination.util';

export type BranchPaymentSalesSession = {
  step?: 'branch' | 'period';
  branchId?: string;
  branchCode?: string;
  branchName?: string;
  from?: string;
  to?: string;
};

const INTENT_RE =
  /branch.*(cash|upi|card|sales)|date.?wise.*sales|(cash|upi|card)\s+sales|payment.*(mode|wise)|sales.*(cash|upi|card)|బ్రాంచ్.*అమ్మక|నగదు.*యుపిఐ|from today.*sales|today.*(cash|upi|card).*(sales|list)/i;

export function isBranchPaymentSalesIntent(
  q: string,
  session?: { branchPaymentSales?: BranchPaymentSalesSession; pendingSlot?: string },
) {
  if (session?.branchPaymentSales?.step) return true;
  if (session?.pendingSlot === 'branch_sales_pay') return true;
  if (isCashExaminationOnly(q)) return false;
  if (INTENT_RE.test(q)) return true;
  if (
    /\b(20\d{2,4}[-\w]*|kesava|RB-)\b/i.test(q) &&
    /\b(today|month|sales|cash|upi|card|bills|list|అమ్మక)\b/i.test(q)
  ) {
    return true;
  }
  return false;
}

/** Avoid stealing "cash examination" queries. */
function isCashExaminationOnly(q: string) {
  return /cash exam|examination|physical|dispute|పరిశీలన|physical\s+\d/i.test(q);
}

export type BranchPaymentDayRow = {
  date: string;
  cash: number;
  upi: number;
  card: number;
  other: number;
  total: number;
  billCount: number;
};

export type AgentBranchPaymentSalesPayload = {
  branchId: string;
  branchCode: string;
  branchName: string;
  from: string;
  to: string;
  totals: { cash: number; upi: number; card: number; other: number; total: number; billCount: number };
  byDate: BranchPaymentDayRow[];
};

function bucketMode(mode: string): 'cash' | 'upi' | 'card' | 'other' {
  const m = mode.toUpperCase();
  if (m === 'CASH') return 'cash';
  if (m === 'UPI') return 'upi';
  if (m === 'BANK' || m === 'CARD') return 'card';
  return 'other';
}

function addToDay(
  map: Map<string, BranchPaymentDayRow>,
  dateStr: string,
  bucket: 'cash' | 'upi' | 'card' | 'other',
  amount: number,
  countBill: boolean,
) {
  const key = dateStr.slice(0, 10);
  let row = map.get(key);
  if (!row) {
    row = { date: key, cash: 0, upi: 0, card: 0, other: 0, total: 0, billCount: 0 };
    map.set(key, row);
  }
  if (countBill) row.billCount += 1;
  row[bucket] = round2(row[bucket] + amount);
  row.total = round2(row.total + amount);
}

export async function runBranchPaymentSalesReport(
  prisma: PrismaService,
  tenantId: string,
  branchId: string,
  from: string,
  to: string,
): Promise<AgentBranchPaymentSalesPayload> {
  const branch = await prisma.manufactureRetailBranch.findFirst({
    where: { id: branchId, tenantId },
    select: { id: true, code: true, name: true, branchProfile: true },
  });
  if (!branch) throw new Error('Branch not found');
  const profile = branch.branchProfile as { displayName?: string } | null;

  const bills = await prisma.manufactureSupplyBill.findMany({
    where: {
      tenantId,
      retailBranchId: branchId,
      billDate: {
        gte: dbDateFromIstCalendar(from),
        lt: dbDateFromIstCalendar(addIstCalendarDays(to, 1)),
      },
      status: { not: 'CANCELLED' },
    },
    select: {
      billDate: true,
      paymentMode: true,
      grandTotal: true,
      amountPaid: true,
      payments: {
        where: { status: 'APPROVED' },
        select: { paymentMode: true, amount: true },
      },
    },
    orderBy: { billDate: 'asc' },
  });

  const byDate = new Map<string, BranchPaymentDayRow>();

  for (const b of bills) {
    const dateStr = b.billDate.toISOString().slice(0, 10);
    const payments = b.payments ?? [];
    if (payments.length > 0) {
      let first = true;
      for (const p of payments) {
        const amt = Number(p.amount);
        if (amt <= 0) continue;
        addToDay(byDate, dateStr, bucketMode(String(p.paymentMode ?? 'CASH')), amt, first);
        first = false;
      }
    } else {
      const amt = round2(Number(b.amountPaid ?? b.grandTotal ?? 0));
      addToDay(byDate, dateStr, bucketMode(String(b.paymentMode ?? 'CASH')), amt, true);
    }
  }

  const rows = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  const totals = { cash: 0, upi: 0, card: 0, other: 0, total: 0, billCount: bills.length };
  for (const r of rows) {
    totals.cash = round2(totals.cash + r.cash);
    totals.upi = round2(totals.upi + r.upi);
    totals.card = round2(totals.card + r.card);
    totals.other = round2(totals.other + r.other);
    totals.total = round2(totals.total + r.total);
  }

  return {
    branchId: branch.id,
    branchCode: branch.code,
    branchName: profile?.displayName ?? branch.name ?? branch.code,
    from,
    to,
    totals,
    byDate: rows,
  };
}

export function formatBranchListForPaymentSales(branches: BranchRow[]) {
  return [
    '**Branch sales (Cash / UPI / Card)** — which branch?',
    '',
    ...branches.slice(0, 20).map((b, i) => `${i + 1}. ${b.name} (${b.code})`),
    '',
    'Reply with branch code or name. Period defaults to **today** — or say "this month", dates.',
  ].join('\n');
}

export function resolveBranchPaymentSalesPeriod(q: string, state: BranchPaymentSalesSession) {
  return (
    periodFromCashExamText(q) ??
    (state.from && state.to ? { from: state.from, to: state.to } : null) ?? {
      from: istCalendarDate(),
      to: istCalendarDate(),
    }
  );
}

export async function resolveBranchForPaymentSales(
  prisma: PrismaService,
  tenantId: string,
  q: string,
  state: BranchPaymentSalesSession,
) {
  const branches = await loadActiveBranches(prisma, tenantId);
  if (state.branchId) {
    const known = branches.find((b) => b.id === state.branchId);
    if (known) return { branch: known, branches };
  }
  const hit = matchBranchFromText(q, branches);
  return { branch: hit, branches };
}
