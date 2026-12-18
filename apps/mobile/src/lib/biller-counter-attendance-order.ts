import type { BranchCounterTodayPayload } from './branch-counter-types';
import type { BillerAttendanceSummary } from '../hooks/use-biller-self-attendance-summary';

export type BillerCheckoutGate = 'handover' | 'pending' | 'manager';

export function billerCheckoutGate(payload: BranchCounterTodayPayload): BillerCheckoutGate | null {
  if (payload.billingStatus === 'OPEN' || payload.billingStatus === 'OPEN_STALE') return 'handover';
  if (payload.billingStatus === 'CLOSED_PENDING') return 'pending';
  if (payload.permissions.canBillWithoutCounterOpen) return null;
  const bills = payload.shiftTotals?.billCount ?? 0;
  if (bills > 0) return 'manager';
  return null;
}

/** Branch biller must settle counter before face check-out. */
export function billerCheckoutBlockedMessage(
  payload: BranchCounterTodayPayload,
): string | null {
  if (payload.billingStatus === 'OPEN' || payload.billingStatus === 'OPEN_STALE') {
    return 'Close your counter and submit cash handover before attendance check-out.';
  }
  if (payload.billingStatus === 'CLOSED_PENDING') {
    return 'Your handover is waiting for manager approval. You cannot check out until it is approved.';
  }
  if (payload.permissions.canBillWithoutCounterOpen) return null;
  const bills = payload.shiftTotals?.billCount ?? 0;
  if (bills > 0) {
    return 'Today’s sales need manager settlement on the counter. Ask your branch manager to approve handover in Biller counters.';
  }
  return null;
}

/** Counter open only after check-in and before check-out for the day. */
export function billerOpenCounterBlockedByAttendance(
  attendance: Pick<BillerAttendanceSummary, 'linked' | 'nextPunch'>,
): string | null {
  if (!attendance.linked) return null;
  if (attendance.nextPunch === 'DONE') {
    return 'You already checked out for today. Open counter again tomorrow after check-in.';
  }
  if (attendance.nextPunch === 'CHECK_IN') {
    return 'Face check-in first, then open today’s counter.';
  }
  return null;
}
