import { useMemo } from 'react';
import type { BillerAttendanceSummary } from './use-biller-self-attendance-summary';
import type { BranchCounterTodayPayload } from '../lib/branch-counter-types';
import type { BillerCounterBlockReason } from './use-biller-counter-gate';
import { isQuietStaleCounter } from '../lib/branch-counter-utils';

/** Ordered gates before the biller can use the catalog. */
export type BillerShiftStep =
  | 'loading'
  | 'ready'
  | 'pending_approval'
  | 'handover'
  | 'check_in'
  | 'face_setup'
  | 'open_counter';

export function resolveBillerShiftStep(
  counterLoading: boolean,
  attendance: BillerAttendanceSummary,
  blockReason: BillerCounterBlockReason,
  canBill: boolean,
  deskAction?: BranchCounterTodayPayload['deskAction'],
  payload?: BranchCounterTodayPayload,
): BillerShiftStep {
  if (counterLoading || attendance.loading) return 'loading';
  if (deskAction === 'WAIT_MANAGER_APPROVAL' || blockReason === 'pending_approval') {
    return 'pending_approval';
  }
  const quietStale = payload ? isQuietStaleCounter(payload) : false;
  if (
    (deskAction === 'CLOSE_HANDOVER' || blockReason === 'stale_shift' || blockReason === 'wrong_date') &&
    !quietStale
  ) {
    return 'handover';
  }
  if (canBill) return 'ready';
  if (attendance.linked && attendance.nextPunch === 'CHECK_IN') {
    if (attendance.faceRejected || attendance.facePending) return 'face_setup';
    if (!attendance.faceReady) return 'face_setup';
    return 'check_in';
  }
  return 'open_counter';
}

export function useBillerShiftFlow(
  counterLoading: boolean,
  attendance: BillerAttendanceSummary,
  payload: BranchCounterTodayPayload,
  blockReason: BillerCounterBlockReason,
  canBill: boolean,
) {
  const step = useMemo(
    () => resolveBillerShiftStep(counterLoading, attendance, blockReason, canBill, payload.deskAction, payload),
    [counterLoading, attendance, blockReason, canBill, payload],
  );

  const needsAttendanceForShift =
    attendance.linked && attendance.nextPunch === 'CHECK_IN' && blockReason !== 'pending_approval';

  const canEndShift =
    canBill &&
    attendance.linked &&
    attendance.nextPunch === 'CHECK_OUT' &&
    (payload.billingStatus === 'OPEN' || payload.billingStatus === 'OPEN_STALE');

  return { step, needsAttendanceForShift, canEndShift };
}
