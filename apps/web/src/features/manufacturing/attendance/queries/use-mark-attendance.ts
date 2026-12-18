'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { attendanceErrorMessage } from '../attendance.utils';

export type MarkAttendanceInput = {
  employeeId: string;
  workDate: string;
  status: string;
  shiftId?: string;
  checkIn?: string;
  checkOut?: string;
  notes?: string;
};

export function useMarkAttendance() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (body: MarkAttendanceInput) => manufacturingApi.markHrmAttendance(body),
    onSuccess: () => {
      toast.success('Attendance saved');
      qc.invalidateQueries({ queryKey: ['mfg-hrm-att'] });
      qc.invalidateQueries({ queryKey: ['mfg-hrm-att-today'] });
    },
    onError: (error) => {
      toast.error(attendanceErrorMessage(error instanceof ApiError ? error : error));
    },
  });
}
