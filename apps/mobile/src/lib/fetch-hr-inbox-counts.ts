import { manufacturingApi } from './api';
import { unwrapData } from './unwrap';
import type { HrInboxCounts } from '../features/hr/adapters/useHrHomeSnapshot';

const EMPTY: HrInboxCounts = {
  face: 0,
  flags: 0,
  corrections: 0,
  leave: 0,
  movements: 0,
  staff: 0,
  exit: 0,
  total: 0,
};

export async function fetchHrInboxCounts(branchId?: string): Promise<HrInboxCounts> {
  const [leaveRes, faceRes, corrRes, flagRes, moveRes, staffRes, exitRes] = await Promise.all([
    manufacturingApi.hrmLeaveRequests('PENDING', branchId).catch(() => null),
    manufacturingApi.hrmPendingFaceEnrollments().catch(() => null),
    manufacturingApi.hrmAttendanceCorrections('PENDING').catch(() => null),
    manufacturingApi.hrmAttendanceFlags(false).catch(() => null),
    manufacturingApi.hrmEmployeeMovements('PENDING').catch(() => null),
    manufacturingApi.hrmPendingBranchStaff(branchId).catch(() => null),
    manufacturingApi.hrmExitList('IN_PROGRESS').catch(() => null),
  ]);

  const leave =
    unwrapData<{ requests?: unknown[] }>(leaveRes?.data)?.requests?.length ?? 0;
  const face =
    unwrapData<{ enrollments?: unknown[] }>(faceRes?.data)?.enrollments?.length ?? 0;
  const corrections =
    unwrapData<{ corrections?: unknown[] }>(corrRes?.data)?.corrections?.length ?? 0;
  const flags = unwrapData<{ flags?: unknown[] }>(flagRes?.data)?.flags?.length ?? 0;
  const movements =
    unwrapData<{ movements?: unknown[] }>(moveRes?.data)?.movements?.length ?? 0;
  const staff = unwrapData<{ pending?: unknown[] }>(staffRes?.data)?.pending?.length ?? 0;
  const exit =
    unwrapData<{ clearances?: unknown[] }>(exitRes?.data)?.clearances?.length ?? 0;

  const total = leave + face + corrections + flags + movements + staff + exit;
  if (!total) return { ...EMPTY };

  return {
    leave,
    face,
    corrections,
    flags,
    movements,
    staff,
    exit,
    total,
  };
}
