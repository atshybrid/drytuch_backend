import type { PrismaService } from '../../common/prisma/prisma.service';
import type { ManufacturingTreasuryService } from './manufacturing-treasury.service';
import {
  addIstCalendarDays,
  dbDateFromIstCalendar,
  istCalendarDate,
} from './manufacturing-date.util';
import { round2 } from './manufacturing-branch-incentive.util';

export type AgentCashExamState = {
  step?: 'branch' | 'employee' | 'physical';
  branchId?: string;
  branchLabel?: string;
  branchCode?: string;
  branchName?: string;
  employeeId?: string;
  employeeName?: string;
  employeeMobile?: string;
  employeeCode?: string;
  physicalCash?: number;
  from?: string;
  to?: string;
};

const CASH_EXAM_INTENT_RE =
  /cash exam|examination|physical cash|cash dispute|cash mismatch|ledger.*physical|safe cash|employee.*mistake|wrong count|నగదు పరిశీలన|కాష్ ఎగ్జామినేషన్|ఫిజికల్|లెడ్జర్.*తేడా|చేతిలో నగదు|employee cash/i;

export function isCashExaminationIntent(q: string, session?: { cashExam?: AgentCashExamState }) {
  if (session?.cashExam?.step) return true;
  return CASH_EXAM_INTENT_RE.test(q);
}

export function parseInrAmountFromText(q: string): number | null {
  const m =
    q.match(/(?:physical|safe|declared|count|చేతిలో|నా\s*దగ్గర|amount)\s*[:\-]?\s*₹?\s*([\d,]+(?:\.\d{1,2})?)/i) ??
    q.match(/₹\s*([\d,]+(?:\.\d{1,2})?)/) ??
    q.match(/\b([\d]{4,7})(?:\.\d{1,2})?\s*(?:rs|rupees|రూపాయలు)?\b/i);
  if (!m) return null;
  const n = Number(String(m[1]).replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
}

export function parseMobileFromText(q: string): string | null {
  const m = q.match(/\b([6-9]\d{9})\b/);
  return m ? m[1] : null;
}

export function periodFromCashExamText(q: string): { from: string; to: string } | null {
  const today = istCalendarDate();
  if (/today|eeroju|ee roju|ఈరోజు/i.test(q)) return { from: today, to: today };
  if (/yesterday|ninna|నిన్న/i.test(q)) {
    const y = addIstCalendarDays(today, -1);
    return { from: y, to: y };
  }
  if (/this month|month|నెల/i.test(q)) {
    return { from: `${today.slice(0, 7)}-01`, to: today };
  }
  const iso = q.match(/\b(20\d{2}-\d{2}-\d{2})\b/g);
  if (iso?.length === 2) return { from: iso[0], to: iso[1] };
  if (iso?.length === 1) return { from: iso[0], to: iso[0] };
  const range = q.match(/(\d{1,2})[/-](\d{1,2})(?:[/-](20\d{2}))?\s*(?:to|–|-)\s*(\d{1,2})[/-](\d{1,2})(?:[/-](20\d{2}))?/i);
  if (range) {
    const y = range[3] ?? range[6] ?? today.slice(0, 4);
    const from = `${y}-${String(range[1]).padStart(2, '0')}-${String(range[2]).padStart(2, '0')}`;
    const to = `${range[6] ?? y}-${String(range[4]).padStart(2, '0')}-${String(range[5]).padStart(2, '0')}`;
    return { from, to };
  }
  return null;
}

export type BranchRow = { id: string; code: string; name: string };
type StaffRow = {
  id: string;
  fullName: string;
  employeeCode: string;
  mobile: string | null;
  staffRole: string;
};

export async function loadActiveBranches(prisma: PrismaService, tenantId: string): Promise<BranchRow[]> {
  const rows = await prisma.manufactureRetailBranch.findMany({
    where: { tenantId, status: 'ACTIVE' },
    select: { id: true, code: true, name: true, branchProfile: true },
    orderBy: { code: 'asc' },
    take: 80,
  });
  return rows.map((r) => {
    const profile = r.branchProfile as { displayName?: string } | null;
    return {
      id: r.id,
      code: r.code,
      name: profile?.displayName ?? r.name ?? r.code,
    };
  });
}

export function matchBranchFromText(q: string, branches: BranchRow[]): BranchRow | null {
  const n = q.toLowerCase();
  for (const b of branches) {
    if (n.includes(b.code.toLowerCase()) || n.includes(b.name.toLowerCase())) return b;
  }
  return null;
}

export async function loadBranchStaff(
  prisma: PrismaService,
  tenantId: string,
  branchId: string,
): Promise<StaffRow[]> {
  const rows = await prisma.manufactureRetailBranchStaff.findMany({
    where: { tenantId, retailBranchId: branchId, approvalStatus: 'ACTIVE' },
    include: {
      employee: {
        select: { id: true, fullName: true, employeeCode: true, mobile: true },
      },
    },
    orderBy: { staffRole: 'asc' },
  });
  return rows
    .filter((r) => r.employee)
    .map((r) => ({
      id: r.employee.id,
      fullName: r.employee.fullName,
      employeeCode: r.employee.employeeCode,
      mobile: r.employee.mobile,
      staffRole: r.staffRole,
    }));
}

export function matchStaffFromText(q: string, staff: StaffRow[]): StaffRow | null {
  const mobile = parseMobileFromText(q);
  if (mobile) {
    const hit = staff.find((s) => s.mobile?.includes(mobile));
    if (hit) return hit;
  }
  const n = q.toLowerCase();
  const byName = staff.find((s) => n.includes(s.fullName.toLowerCase()));
  if (byName) return byName;
  const idx = q.match(/^\s*(\d{1,2})\s*$/);
  if (idx) {
    const i = Number(idx[1]) - 1;
    if (i >= 0 && i < staff.length) return staff[i];
  }
  return null;
}

function cashFromBill(bill: {
  paymentMode?: string | null;
  amountPaid?: unknown;
  grandTotal?: unknown;
  payments?: Array<{ paymentMode?: string | null; amount: unknown }>;
}): number {
  const payments = bill.payments ?? [];
  if (payments.length) {
    return round2(
      payments
        .filter((p) => String(p.paymentMode ?? '').toUpperCase() === 'CASH')
        .reduce((s, p) => s + Number(p.amount), 0),
    );
  }
  if (String(bill.paymentMode ?? '').toUpperCase() === 'CASH') {
    return round2(Number(bill.amountPaid ?? bill.grandTotal ?? 0));
  }
  return 0;
}

export type CashExamLedgerRow = {
  entryDate: string;
  direction: string;
  amount: number;
  balanceAfter: number;
  refNo?: string;
  sourceType: string;
  narration?: string;
};

/** JSON for web agent UI (table + ledger PDF). */
export type AgentCashExamPayload = {
  branchId: string;
  branchCode: string;
  branchName: string;
  from: string;
  to: string;
  employeeId?: string;
  employeeName?: string;
  employeeMobile?: string;
  periodSalesTotal: number;
  periodBillCount: number;
  cashInSafe: number;
  ledgerBookBalance: number;
  periodCashIn: number;
  periodCashOut: number;
  periodCashNet: number;
  cashBillsTotal: number;
  cashBillCount: number;
  physicalDeclared: number | null;
  gapVsPhysical: number | null;
  withBillers: number;
  verdict: 'employee_reconcile' | 'match' | 'employee_over' | 'biller_split' | 'incomplete';
  verdictTe: string;
  verdictEn: string;
  ledgerRows: CashExamLedgerRow[];
  pdfPath: string;
};

export type CashExamResult = AgentCashExamPayload & { branchLabel: string };

const GAP_TOLERANCE = 50;

export async function runCashExamination(
  prisma: PrismaService,
  treasury: ManufacturingTreasuryService,
  tenantId: string,
  input: {
    branchId: string;
    branchLabel: string;
    branchCode: string;
    branchName: string;
    from: string;
    to: string;
    employeeId?: string;
    employeeName?: string;
    employeeMobile?: string;
    physicalCash?: number | null;
  },
): Promise<CashExamResult> {
  const { branchId, from, to } = input;
  const [position, ledger, bills] = await Promise.all([
    treasury.cashPosition(tenantId, branchId),
    treasury.cashLedger(tenantId, 'CASH', from, to, branchId),
    prisma.manufactureSupplyBill.findMany({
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
        paymentMode: true,
        amountPaid: true,
        grandTotal: true,
        payments: {
          where: { status: 'APPROVED' },
          select: { paymentMode: true, amount: true },
        },
      },
    }),
  ]);

  const cashInSafe = round2(Number(position.ledgerCashBalance ?? 0));
  const ledgerBookBalance = round2(Number(ledger.balance ?? 0));
  const periodCashIn = round2(Number(ledger.periodIn ?? 0));
  const periodCashOut = round2(Number(ledger.periodOut ?? 0));
  const withBillers = round2(Number(position.cashSummary?.withBillers ?? 0));
  let cashBillsTotal = 0;
  let cashBillCount = 0;
  let periodSalesTotal = 0;
  for (const b of bills) {
    periodSalesTotal = round2(periodSalesTotal + Number(b.grandTotal ?? b.amountPaid ?? 0));
    const c = cashFromBill(b);
    if (c > 0) {
      cashBillCount += 1;
      cashBillsTotal = round2(cashBillsTotal + c);
    }
  }

  const ledgerRows: CashExamLedgerRow[] = (ledger.entries ?? []).map((e) => ({
    entryDate: String(e.entryDate).slice(0, 10),
    direction: String(e.direction),
    amount: round2(Number(e.amount)),
    balanceAfter: round2(Number(e.balanceAfter)),
    refNo: e.refNo ?? undefined,
    sourceType: String(e.sourceType),
    narration: e.narration ?? undefined,
  }));

  const physical = input.physicalCash;
  const gapVsPhysical =
    physical != null && physical >= 0 ? round2(cashInSafe - physical) : null;

  let verdict: CashExamResult['verdict'] = 'incomplete';
  let verdictEn = 'Enter physical cash count to conclude employee vs app.';
  let verdictTe = 'ఫిజికల్ నగదు మొత్తం చెప్పండి — app vs employee నిర్ణయం చేస్తాను.';

  if (gapVsPhysical != null) {
    if (withBillers > GAP_TOLERANCE && gapVsPhysical > GAP_TOLERANCE) {
      verdict = 'biller_split';
      verdictEn = `App safe ${inr(cashInSafe)} but ${inr(withBillers)} may still be with biller counters — not only employee mistake.`;
      verdictTe = `App safe ${inr(cashInSafe)} — ${inr(withBillers)} biller drawers లో ఉండవచ్చు. మొత్తం employee mistake కాదు.`;
    } else if (Math.abs(gapVsPhysical) <= GAP_TOLERANCE) {
      verdict = 'match';
      verdictEn = 'Physical count matches app cash in safe (within ₹50). No employee mistake indicated.';
      verdictTe = 'చేతి నగదు app “cash in safe” కి దగ్గరగా ఉంది — employee mistake అనిపించదు.';
    } else if (gapVsPhysical > GAP_TOLERANCE) {
      verdict = 'employee_reconcile';
      verdictEn =
        `Books show ${inr(gapVsPhysical)} MORE than physical declared — reconcile receipts; custody/count issue (employee side), not random app inflation.`;
      verdictTe =
        `App లెడ్జర్ physical కంటే ${inr(gapVsPhysical)} ఎక్కువ — employee receipts match చేయాలి; సాధారణంగా app bug కాదు.`;
    } else {
      verdict = 'employee_over';
      verdictEn = `Physical declared HIGHER than app by ${inr(-gapVsPhysical)} — recheck count or unposted deposits.`;
      verdictTe = `చేతి నగదు app కంటే ఎక్కువ చెప్పారు ${inr(-gapVsPhysical)} — count మళ్లీ చూడండి.`;
    }
  }

  const q = new URLSearchParams({ branch: branchId });
  if (input.employeeId) q.set('employee', input.employeeId);

  return {
    branchLabel: input.branchLabel,
    branchId,
    branchCode: input.branchCode,
    branchName: input.branchName,
    from,
    to,
    employeeId: input.employeeId,
    employeeName: input.employeeName,
    employeeMobile: input.employeeMobile,
    periodSalesTotal,
    periodBillCount: bills.length,
    cashInSafe,
    ledgerBookBalance,
    periodCashIn,
    periodCashOut,
    periodCashNet: round2(periodCashIn - periodCashOut),
    withBillers,
    cashBillCount,
    cashBillsTotal,
    gapVsPhysical,
    physicalDeclared: physical ?? null,
    verdict,
    verdictEn,
    verdictTe,
    ledgerRows,
    pdfPath: `/manufacturing/accounts/cash-examination?${q.toString()}`,
  };
}

function inr(n: number) {
  return `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

export function formatCashExamAnswer(result: CashExamResult, telugu: boolean): string {
  const lines: string[] = [];
  lines.push(
    telugu
      ? `**నగదు పరిశీలన** — ${result.branchLabel} (${result.from} → ${result.to})`
      : `**Cash examination** — ${result.branchLabel} (${result.from} → ${result.to})`,
  );
  if (result.employeeName) {
    lines.push(
      `Employee: ${result.employeeName}${result.employeeMobile ? ` · ${result.employeeMobile}` : ''}`,
    );
  }
  lines.push(
    `Cash in safe (app): ${inr(result.cashInSafe)} · Period IN/OUT: ${inr(result.periodCashIn)} / ${inr(result.periodCashOut)}`,
  );
  lines.push(
    `Cash bills in period: ${result.cashBillCount} · cash collected ${inr(result.cashBillsTotal)}`,
  );
  if (result.physicalDeclared != null && result.gapVsPhysical != null) {
    lines.push(
      `Physical declared: ${inr(result.physicalDeclared)} · Gap (app − physical): ${inr(result.gapVsPhysical)}`,
    );
  }
  lines.push('');
  lines.push(telugu ? `**నిర్ణయం:** ${result.verdictTe}` : `**Verdict:** ${result.verdictEn}`);
  lines.push(
    telugu
      ? `PDF: Manufacturing → Accounts → Cash examination (లేదా web path ${result.pdfPath})`
      : `Full PDF: Manufacturing → Accounts → Cash examination (${result.pdfPath})`,
  );
  return lines.join('\n');
}

export function formatStaffListForAgent(branchLabel: string, staff: StaffRow[]): string {
  const lines = [`Branch **${branchLabel}** — staff (pick by number, name, or mobile):`, ''];
  staff.forEach((s, i) => {
    lines.push(
      `${i + 1}. ${s.fullName} · ${s.employeeCode} · ${s.mobile ?? 'no mobile'} · ${s.staffRole}`,
    );
  });
  lines.push('');
  lines.push('Reply: employee **mobile** (10 digits) or **name**, then **physical cash ₹** and dates (e.g. this month).');
  return lines.join('\n');
}

export function formatBranchListForAgent(branches: BranchRow[]): string {
  const lines = [
    '**Cash examination** — which branch?',
    '',
    ...branches.slice(0, 20).map((b, i) => `${i + 1}. ${b.name} (${b.code})`),
  ];
  if (branches.length > 20) lines.push(`… +${branches.length - 20} more — type branch code in chat.`);
  lines.push('');
  lines.push('Reply with branch code or name (e.g. 20115-kesava).');
  return lines.join('\n');
}
