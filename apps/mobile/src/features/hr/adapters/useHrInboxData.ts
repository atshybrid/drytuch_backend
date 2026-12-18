import { useCallback, useState } from 'react';
import { manufacturingApi } from '../../../lib/api';
import { unwrapData } from '../../../lib/unwrap';
import type { HrInboxCounts } from './useHrHomeSnapshot';

export function useHrInboxData(branchId?: string) {
  const [loading, setLoading] = useState(true);
  const [counts, setCounts] = useState<HrInboxCounts>({
    face: 0,
    flags: 0,
    corrections: 0,
    leave: 0,
    movements: 0,
    staff: 0,
    exit: 0,
    total: 0,
  });
  const [leaveRows, setLeaveRows] = useState<Array<Record<string, unknown>>>([]);
  const [faceRows, setFaceRows] = useState<Array<Record<string, unknown>>>([]);
  const [correctionRows, setCorrectionRows] = useState<Array<Record<string, unknown>>>([]);
  const [flagRows, setFlagRows] = useState<Array<Record<string, unknown>>>([]);
  const [movementRows, setMovementRows] = useState<Array<Record<string, unknown>>>([]);
  const [staffRows, setStaffRows] = useState<Array<Record<string, unknown>>>([]);
  const [exitRows, setExitRows] = useState<Array<Record<string, unknown>>>([]);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [leaveRes, faceRes, corrRes, flagRes, moveRes, staffRes, exitRes] = await Promise.all([
        manufacturingApi.hrmLeaveRequests('PENDING', branchId).catch(() => null),
        manufacturingApi.hrmPendingFaceEnrollments().catch(() => null),
        manufacturingApi.hrmAttendanceCorrections('PENDING').catch(() => null),
        manufacturingApi.hrmAttendanceFlags(false).catch(() => null),
        manufacturingApi.hrmEmployeeMovements('PENDING').catch(() => null),
        manufacturingApi.hrmPendingBranchStaff(branchId).catch(() => null),
        manufacturingApi.hrmExitList('IN_PROGRESS').catch(() => null),
      ]);
      const leave = unwrapData<{ requests?: Array<Record<string, unknown>> }>(leaveRes?.data)?.requests ?? [];
      const face = unwrapData<{ enrollments?: Array<Record<string, unknown>> }>(faceRes?.data)?.enrollments ?? [];
      const corrections =
        unwrapData<{ corrections?: Array<Record<string, unknown>> }>(corrRes?.data)?.corrections ?? [];
      const flags = unwrapData<{ flags?: Array<Record<string, unknown>> }>(flagRes?.data)?.flags ?? [];
      const movements =
        unwrapData<{ movements?: Array<Record<string, unknown>> }>(moveRes?.data)?.movements ?? [];
      const staff = unwrapData<{ pending?: Array<Record<string, unknown>> }>(staffRes?.data)?.pending ?? [];
      const exit = unwrapData<{ clearances?: Array<Record<string, unknown>> }>(exitRes?.data)?.clearances ?? [];
      setLeaveRows(leave);
      setFaceRows(face);
      setCorrectionRows(corrections);
      setFlagRows(flags);
      setMovementRows(movements);
      setStaffRows(staff);
      setExitRows(exit);
      const total =
        leave.length +
        face.length +
        corrections.length +
        flags.length +
        movements.length +
        staff.length +
        exit.length;
      setCounts({
        leave: leave.length,
        face: face.length,
        corrections: corrections.length,
        flags: flags.length,
        movements: movements.length,
        staff: staff.length,
        exit: exit.length,
        total,
      });
    } finally {
      setLoading(false);
    }
  }, [branchId]);

  return {
    loading,
    counts,
    leaveRows,
    faceRows,
    correctionRows,
    flagRows,
    movementRows,
    staffRows,
    exitRows,
    refresh,
    setLeaveRows,
    setFaceRows,
    setCorrectionRows,
    setFlagRows,
    setMovementRows,
    setStaffRows,
    setExitRows,
  };
}
