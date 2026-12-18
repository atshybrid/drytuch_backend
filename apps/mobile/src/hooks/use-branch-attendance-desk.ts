import { useCallback, useMemo, useState } from 'react';
import { resolveNextPunch } from '../lib/attendance-punch-logic';
import { manufacturingApi } from '../lib/api';
import { formatIstTime } from '../lib/format';
import { unwrapData } from '../lib/unwrap';

export type AttendanceStatus = 'present' | 'absent' | 'leave';
export type FaceStatus = 'ACTIVE' | 'PENDING' | 'NONE';

export type NextPunchType = 'CHECK_IN' | 'CHECK_OUT' | 'DONE';

export type BranchAttendanceRow = {
  employeeId: string;
  fullName: string;
  employeeCode: string;
  department: string;
  staffRole: string;
  mobile?: string;
  status: AttendanceStatus;
  checkInAt?: string;
  checkOutAt?: string;
  faceStatus: FaceStatus;
  punchReady: boolean;
  nextPunch: NextPunchType;
};

export type AttendanceDeskSummary = {
  total: number;
  present: number;
  absent: number;
  onLeave: number;
};

export type BranchAttendanceGeo = {
  enabled: boolean;
  latitude: number | null;
  longitude: number | null;
  radiusM: number;
  faceRequired: boolean;
  quickPunch: boolean;
};

export function useBranchAttendanceDesk(branchId: string | undefined, workDate: string) {
  const [rows, setRows] = useState<BranchAttendanceRow[]>([]);
  const [geo, setGeo] = useState<BranchAttendanceGeo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!branchId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await manufacturingApi.branchAttendanceDesk(branchId, workDate);
      const data = unwrapData<{
        rows?: Array<Record<string, unknown>>;
        summary?: AttendanceDeskSummary;
        geo?: Record<string, unknown>;
      }>(res.data);

      const mapped: BranchAttendanceRow[] = (data.rows ?? []).map((r) => {
        const checkInAt = r.checkInAt ? formatIstTime(String(r.checkInAt)) : undefined;
        const checkOutAt = r.checkOutAt ? formatIstTime(String(r.checkOutAt)) : undefined;
        const status = String(r.status) as AttendanceStatus;
        const nextFromApi = r.nextPunch ? String(r.nextPunch) : null;
        const nextPunch = (
          nextFromApi === 'CHECK_IN' || nextFromApi === 'CHECK_OUT' || nextFromApi === 'DONE'
            ? nextFromApi
            : resolveNextPunch({ status, checkInAt, checkOutAt })
        ) as NextPunchType;
        return {
          employeeId: String(r.employeeId),
          fullName: String(r.fullName ?? 'Employee'),
          employeeCode: String(r.employeeCode ?? '—'),
          department: String(r.department ?? r.staffRole ?? 'Branch'),
          staffRole: String(r.staffRole ?? 'SALES'),
          mobile: r.mobile ? String(r.mobile) : undefined,
          status,
          checkInAt,
          checkOutAt,
          faceStatus: (String(r.faceStatus ?? 'NONE') as FaceStatus) || 'NONE',
          punchReady: r.punchReady === true,
          nextPunch,
        };
      });

      setRows(mapped);
      const g = data.geo;
      if (g) {
        setGeo({
          enabled: g.enabled === true,
          latitude: g.latitude != null ? Number(g.latitude) : null,
          longitude: g.longitude != null ? Number(g.longitude) : null,
          radiusM: Number(g.radiusM ?? 100),
          faceRequired: g.faceRequired === true,
          quickPunch: g.quickPunch !== false,
        });
      } else {
        setGeo(null);
      }
    } catch (e) {
      setRows([]);
      setGeo(null);
      setError(e instanceof Error ? e.message : 'Could not load attendance');
    } finally {
      setLoading(false);
    }
  }, [branchId, workDate]);

  const summary = useMemo((): AttendanceDeskSummary => {
    const total = rows.length;
    const present = rows.filter((r) => r.status === 'present').length;
    const onLeave = rows.filter((r) => r.status === 'leave').length;
    const absent = rows.filter((r) => r.status === 'absent').length;
    return { total, present, absent, onLeave };
  }, [rows]);

  return { rows, summary, geo, loading, error, reload };
}
