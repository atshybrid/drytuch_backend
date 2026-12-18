'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import type { AttendanceRecord } from '../attendance.types';
import {
  attendanceErrorMessage,
  istToday,
  normalizeAttendance,
  readAttendanceCache,
  writeAttendanceCache,
} from '../attendance.utils';

type PunchType = 'CHECK_IN' | 'CHECK_OUT';

function mergePunchIntoRecord(
  employeeId: string,
  punchType: PunchType,
  punchedAt: string,
  existing?: AttendanceRecord | null,
): AttendanceRecord {
  const workDate = istToday();
  const base: AttendanceRecord = existing ?? {
    id: `local-${employeeId}-${workDate}`,
    employeeId,
    workDate,
    status: 'PRESENT',
    checkIn: null,
    checkOut: null,
    hoursWorked: null,
  };

  if (punchType === 'CHECK_IN') {
    return { ...base, checkIn: punchedAt, checkOut: base.checkOut ?? null, status: 'PRESENT' };
  }
  return { ...base, checkOut: punchedAt };
}

export function useAttendancePunch(employeeId?: string) {
  const qc = useQueryClient();
  const today = istToday();

  return useMutation({
    mutationFn: async (punchType: PunchType) => {
      if (!employeeId) throw new Error('Employee profile not linked');
      return manufacturingApi.hrmAttendancePunch({
        employeeId,
        punchType,
        punchSource: 'MOBILE',
      });
    },
    onSuccess: (data, punchType) => {
      const punch = (data as { punch?: { punchedAt?: string; duplicate?: boolean } })?.punch;
      const duplicate = Boolean((data as { duplicate?: boolean })?.duplicate);
      const punchedAt = punch?.punchedAt ?? new Date().toISOString();

      const existing = readAttendanceCache(employeeId!, today);
      const merged = mergePunchIntoRecord(employeeId!, punchType, punchedAt, existing);
      writeAttendanceCache(employeeId!, today, merged);

      qc.invalidateQueries({ queryKey: ['mfg-hrm-att'] });
      qc.invalidateQueries({ queryKey: ['mfg-hrm-att-today', employeeId] });
      qc.invalidateQueries({ queryKey: ['mfg-hrm-punches'] });

      if (duplicate) {
        toast.message(punchType === 'CHECK_IN' ? 'Already checked in' : 'Already checked out');
        return;
      }

      toast.success(punchType === 'CHECK_IN' ? 'Checked in successfully' : 'Checked out successfully');
    },
    onError: (error) => {
      toast.error(attendanceErrorMessage(error instanceof ApiError ? error : error));
    },
  });
}
