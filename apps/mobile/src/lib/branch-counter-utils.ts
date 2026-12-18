import type { BranchCounterTodayPayload } from './branch-counter-types';
import { todayIso } from './format';

/** API may return YYYY-MM-DD or ISO datetime — compare calendar day only. */
export function normalizeIstDateStr(value: string | null | undefined): string {
  if (!value) return '';
  const m = value.match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : value.slice(0, 10);
}

/** Biller may bill when counter is open for today's IST business date. */
export function isCounterOpenForToday(p: BranchCounterTodayPayload): boolean {
  if (p.billingStatus !== 'OPEN') return false;
  const biz = normalizeIstDateStr(p.businessDate);
  const today = normalizeIstDateStr(p.todayCalendarDate) || todayIso();
  return biz === today;
}

/** Prior business day left OPEN with no sales — can roll to today via open counter. */
export function isQuietStaleCounter(p: BranchCounterTodayPayload): boolean {
  if (p.billingStatus !== 'OPEN_STALE') return false;
  const t = p.shiftTotals;
  return (t?.billCount ?? 0) === 0 && (t?.totalSales ?? 0) === 0 && (t?.cashExpenses ?? 0) === 0;
}

/** Business date used for shift totals, settlement, and sales merge (incl. stale OPEN). */
export function counterShiftBusinessDate(p: BranchCounterTodayPayload): string {
  return (
    normalizeIstDateStr(p.blockingSessionDate ?? '') ||
    normalizeIstDateStr(p.staleSession?.businessDate ?? '') ||
    normalizeIstDateStr(p.session?.businessDate ?? '') ||
    normalizeIstDateStr(p.businessDate) ||
    normalizeIstDateStr(p.todayCalendarDate) ||
    todayIso()
  );
}

export function counterOpeningCash(p: BranchCounterTodayPayload): number {
  const session = p.staleSession ?? p.session;
  return Number(session?.openingCash ?? 0);
}

/** Biller may submit shift settlement (close / handover). */
export function canSubmitCounterHandover(p: BranchCounterTodayPayload): boolean {
  if (p.billingStatus === 'OPEN') return true;
  if (p.billingStatus === 'OPEN_STALE' && (p.staleSession || p.blockingSessionDate)) return true;
  return false;
}

export function canProceedToBilling(p: BranchCounterTodayPayload): boolean {
  if (p.permissions.canBillWithoutCounterOpen) return true;
  if (p.billingStatus === 'OPEN_STALE' || p.billingStatus === 'CLOSED_PENDING') return false;
  if (isCounterOpenForToday(p)) return true;
  if (p.billingStatus === 'NOT_OPENED' && p.permissions.mustOpenCounterToBill) return false;
  return p.billingStatus === 'OPEN';
}
