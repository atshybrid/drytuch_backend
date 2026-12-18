import type { BranchAttendanceRow } from '../hooks/use-branch-attendance-desk';

export type PunchType = 'CHECK_IN' | 'CHECK_OUT';
export type NextPunch = PunchType | 'DONE';

export function resolveNextPunch(row: {
  checkInAt?: string;
  checkOutAt?: string;
  status: string;
}): NextPunch {
  if (row.status === 'leave') return 'DONE';
  const hasIn = Boolean(row.checkInAt && row.checkInAt !== '—');
  const hasOut = Boolean(row.checkOutAt && row.checkOutAt !== '—');
  if (!hasIn) return 'CHECK_IN';
  if (!hasOut) return 'CHECK_OUT';
  return 'DONE';
}

export function punchActionLabel(next: NextPunch): string {
  if (next === 'CHECK_IN') return 'Check in';
  if (next === 'CHECK_OUT') return 'Check out';
  return 'Done today';
}

export function rowFromDesk(r: BranchAttendanceRow) {
  return resolveNextPunch(r);
}
