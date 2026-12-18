import { useCallback, useEffect, useState } from 'react';
import { manufacturingApi } from '../lib/api';
import { useBranch } from '../lib/branch-context';
import { todayIso } from '../lib/format';
import { unwrapData } from '../lib/unwrap';

export type BillerAttendanceSummary = {
  loading: boolean;
  linked: boolean;
  employeeId: string | null;
  employeeCode: string | null;
  employeeName: string | null;
  checkInAt: string | null;
  checkOutAt: string | null;
  nextPunch: 'CHECK_IN' | 'CHECK_OUT' | 'DONE' | null;
  faceReady: boolean;
  facePending: boolean;
  /** HR/manager rejected last enrollment — biller may submit a new face only then. */
  faceRejected: boolean;
  isFieldStaff: boolean;
  error: string | null;
};

const EMPTY: BillerAttendanceSummary = {
  loading: true,
  linked: false,
  employeeId: null,
  employeeCode: null,
  employeeName: null,
  checkInAt: null,
  checkOutAt: null,
  nextPunch: null,
  faceReady: false,
  facePending: false,
  faceRejected: false,
  isFieldStaff: false,
  error: null,
};

function formatPunchTime(iso: string) {
  try {
    return new Date(iso).toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Kolkata',
    });
  } catch {
    return '—';
  }
}

export function useBillerSelfAttendanceSummary() {
  const { branch } = useBranch();
  const [summary, setSummary] = useState<BillerAttendanceSummary>(EMPTY);

  const reload = useCallback(async (): Promise<BillerAttendanceSummary> => {
    setSummary((s) => ({ ...s, loading: true, error: null }));
    try {
      const meRes = await manufacturingApi.hrmMyEmployee();
      const me = unwrapData<{ employee?: Record<string, unknown> }>(meRes.data).employee;
      if (!me) {
        const unlinked = {
          ...EMPTY,
          loading: false,
          linked: false,
          error: 'HR has not linked your mobile to employee profile',
        };
        setSummary(unlinked);
        return unlinked;
      }
      const empId = String(me.id);
      const employeeName = String(me.fullName ?? 'You');
      const employeeCode = String(me.employeeCode ?? '');

      let punches: Array<{ punchType: string; punchedAt: string }> = [];
      try {
        const punchRes = await manufacturingApi.hrmAttendancePunches(todayIso(), todayIso(), empId);
        const punchData = unwrapData<{ punches?: Array<{ punchType: string; punchedAt: string }> }>(punchRes.data);
        punches = punchData.punches ?? [];
      } catch {
        punches = [];
      }

      const ins = punches.filter((p) => p.punchType === 'CHECK_IN');
      const outs = punches.filter((p) => p.punchType === 'CHECK_OUT');
      const checkInAt = ins.length ? formatPunchTime(ins[ins.length - 1].punchedAt) : null;
      const checkOutAt = outs.length ? formatPunchTime(outs[outs.length - 1].punchedAt) : null;

      let nextPunch: BillerAttendanceSummary['nextPunch'] = 'CHECK_IN';
      if (!ins.length) nextPunch = 'CHECK_IN';
      else if (!outs.length) nextPunch = 'CHECK_OUT';
      else nextPunch = 'DONE';

      let faceReady = false;
      let facePending = false;
      let faceRejected = false;
      try {
        const faceRes = await manufacturingApi.hrmFaceEnrollment(empId);
        const face = unwrapData<{ punchReady?: boolean; enrollment?: { status?: string } | null }>(faceRes.data);
        const status = String(face.enrollment?.status ?? '').toUpperCase();
        faceReady = status === 'ACTIVE' || Boolean(face.punchReady);
        facePending = status === 'PENDING';
        faceRejected = status === 'REJECTED';
      } catch {
        faceReady = false;
      }

      const isFieldStaff =
        me.isFieldStaff === true ||
        String(me.workPlacement ?? '').toUpperCase() === 'FIELD' ||
        String(me.employeeType ?? '').toUpperCase() === 'FIELD_SALES';

      const next = {
        loading: false,
        linked: true,
        employeeId: empId,
        employeeCode,
        employeeName,
        checkInAt,
        checkOutAt,
        nextPunch,
        faceReady,
        facePending,
        faceRejected,
        isFieldStaff,
        error: null,
      };
      setSummary(next);
      return next;
    } catch (e) {
      const failed = {
        ...EMPTY,
        loading: false,
        error: e instanceof Error ? e.message : 'Could not load attendance',
      };
      setSummary(failed);
      return failed;
    }
  }, [branch?.id]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { summary, reload };
}
