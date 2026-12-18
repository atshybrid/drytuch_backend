import { useCallback, useState } from 'react';
import { manufacturingApi } from '../lib/api';
import { unwrapData } from '../lib/unwrap';

export type PendingFaceEnrollment = {
  id: string;
  employeeId: string;
  photoUrl: string | null;
  employeeName: string;
  employeeCode: string;
  mobile: string | null;
};

export function usePendingFaceEnrollments() {
  const [rows, setRows] = useState<PendingFaceEnrollment[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await manufacturingApi.hrmPendingFaceEnrollments();
      const data = unwrapData<{ enrollments?: Array<Record<string, unknown>> }>(res.data);
      const list = (data.enrollments ?? []).map((row) => {
        const emp = row.employee as Record<string, unknown> | undefined;
        return {
          id: String(row.id),
          employeeId: String(emp?.id ?? row.employeeId ?? ''),
          photoUrl: row.photoUrl != null ? String(row.photoUrl) : null,
          employeeName: String(emp?.fullName ?? 'Employee'),
          employeeCode: String(emp?.employeeCode ?? ''),
          mobile: emp?.mobile != null ? String(emp.mobile) : null,
        };
      });
      setRows(list);
      return list;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load face approvals');
      setRows([]);
      return [];
    } finally {
      setLoading(false);
    }
  }, []);

  const review = useCallback(async (enrollmentId: string, decision: 'APPROVED' | 'REJECTED') => {
    await manufacturingApi.hrmReviewFaceEnrollment(enrollmentId, decision);
    await reload();
  }, [reload]);

  return { rows, loading, error, reload, review };
}
