import { useCallback, useState } from 'react';
import { manufacturingApi } from '../../../lib/api';
import { unwrapData } from '../../../lib/unwrap';
import { todayIso } from '../../../lib/format';
import { buildHrThisWeekItems, type HrThisWeekItem } from './hr-this-week';

export type HrInboxCounts = {
  face: number;
  flags: number;
  corrections: number;
  leave: number;
  movements: number;
  staff: number;
  exit: number;
  total: number;
};

export type HrTodayStats = {
  staff: number;
  present: number;
  onLeave: number;
  absent: number;
};

export type HrBranchPresentRow = {
  id: string;
  name: string;
  present: number;
  total: number;
};

export type HrPayrollHighlight = {
  id: string;
  periodTitle: string;
  runLabel: string;
  status: string;
  step: 0 | 1 | 2;
  hint?: string;
};

function inboxDetailLine(c: HrInboxCounts): string {
  const parts: string[] = [];
  if (c.face) parts.push(`${c.face} face`);
  if (c.corrections) parts.push(`${c.corrections} correction${c.corrections === 1 ? '' : 's'}`);
  if (c.leave) parts.push(`${c.leave} leave`);
  if (c.flags) parts.push(`${c.flags} flag${c.flags === 1 ? '' : 's'}`);
  if (c.movements) parts.push(`${c.movements} movement${c.movements === 1 ? '' : 's'}`);
  if (c.exit) parts.push(`${c.exit} exit`);
  if (c.staff) parts.push(`${c.staff} new staff`);
  return parts.join(' · ');
}

function payrollStep(status: string): 0 | 1 | 2 {
  const s = status.toUpperCase();
  if (s === 'PAID') return 2;
  if (s === 'APPROVED') return 1;
  return 0;
}

function formatRunPeriod(from: string, to: string): { runLabel: string; periodTitle: string } {
  const f = from.slice(0, 10);
  const t = to.slice(0, 10);
  if (!f || !t) return { runLabel: 'Payroll run', periodTitle: 'Payroll' };
  const fd = new Date(`${f}T12:00:00+05:30`);
  const td = new Date(`${t}T12:00:00+05:30`);
  const mon = fd.toLocaleDateString('en-IN', { month: 'short', timeZone: 'Asia/Kolkata' });
  const dayFrom = fd.getDate();
  const dayTo = td.getDate();
  return {
    periodTitle: mon,
    runLabel: `${mon} ${dayFrom}–${dayTo} run`,
  };
}

function classifyTodayStatus(raw: string | undefined): 'present' | 'leave' | 'absent' | 'none' {
  const s = (raw ?? '').toUpperCase();
  if (s === 'PRESENT' || s === 'ON_DUTY' || s === 'HALF_DAY') return 'present';
  if (s === 'LEAVE' || s === 'HOLIDAY') return 'leave';
  if (s === 'ABSENT') return 'absent';
  return 'none';
}

export function useHrHomeSnapshot() {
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
  const [inboxDetail, setInboxDetail] = useState('');
  const [staffCount, setStaffCount] = useState(0);
  const [todayStats, setTodayStats] = useState<HrTodayStats>({
    staff: 0,
    present: 0,
    onLeave: 0,
    absent: 0,
  });
  const [branchPresent, setBranchPresent] = useState<HrBranchPresentRow[]>([]);
  const [payrollHighlight, setPayrollHighlight] = useState<HrPayrollHighlight | null>(null);
  const [thisWeek, setThisWeek] = useState<HrThisWeekItem[]>([]);
  /** @deprecated use todayStats — kept for callers that only need ratio */
  const [presentToday, setPresentToday] = useState({ present: 0, total: 0 });
  const [payrollLabel, setPayrollLabel] = useState<string>('No run this month');
  const [myProfile, setMyProfile] = useState<{ fullName: string; photoUrl: string | null }>({
    fullName: '',
    photoUrl: null,
  });

  const refresh = useCallback(async () => {
    setLoading(true);
    const today = todayIso();
    try {
      const [faceRes, flagsRes, corrRes, leaveRes, moveRes, staffRes, exitRes, attRes, runsRes, empRes, meRes] =
        await Promise.all([
          manufacturingApi.hrmPendingFaceEnrollments().catch(() => null),
          manufacturingApi.hrmAttendanceFlags(false).catch(() => null),
          manufacturingApi.hrmAttendanceCorrections('PENDING').catch(() => null),
          manufacturingApi.hrmLeaveRequests('PENDING').catch(() => null),
          manufacturingApi.hrmEmployeeMovements('PENDING').catch(() => null),
          manufacturingApi.hrmPendingBranchStaff().catch(() => null),
          manufacturingApi.hrmExitList('IN_PROGRESS').catch(() => null),
          manufacturingApi.hrmAttendance(today, today).catch(() => null),
          manufacturingApi.hrmPayrollRuns().catch(() => null),
          manufacturingApi.hrmEmployees({ activeOnly: true }).catch(() => null),
          manufacturingApi.hrmMyEmployee().catch(() => null),
        ]);

      const meEmp = unwrapData<{ employee?: Record<string, unknown> }>(meRes?.data)?.employee;
      if (meEmp) {
        const fullName = String(meEmp.fullName ?? '').trim();
        const rawPhoto = meEmp.profilePhotoUrl;
        setMyProfile({
          fullName,
          photoUrl: rawPhoto != null && String(rawPhoto).length ? String(rawPhoto) : null,
        });
      }

      const face = unwrapData<{ enrollments?: unknown[] }>(faceRes?.data)?.enrollments?.length ?? 0;
      const flags = unwrapData<{ flags?: unknown[] }>(flagsRes?.data)?.flags?.length ?? 0;
      const corrections = unwrapData<{ corrections?: unknown[] }>(corrRes?.data)?.corrections?.length ?? 0;
      const leave = unwrapData<{ requests?: unknown[] }>(leaveRes?.data)?.requests?.length ?? 0;
      const movements = unwrapData<{ movements?: unknown[] }>(moveRes?.data)?.movements?.length ?? 0;
      const staffPending = unwrapData<{ pending?: unknown[] }>(staffRes?.data)?.pending?.length ?? 0;
      const exit = unwrapData<{ clearances?: unknown[] }>(exitRes?.data)?.clearances?.length ?? 0;
      const nextCounts = {
        face,
        flags,
        corrections,
        leave,
        movements,
        staff: staffPending,
        exit,
        total: face + flags + corrections + leave + movements + staffPending + exit,
      };
      setCounts(nextCounts);
      setInboxDetail(inboxDetailLine(nextCounts));

      const employees =
        unwrapData<{ employees?: Array<Record<string, unknown>> }>(empRes?.data)?.employees ?? [];
      setStaffCount(employees.length);
      setThisWeek(buildHrThisWeekItems(employees));

      const attData = unwrapData<{
        attendance?: Array<{ status?: string; employeeId?: string }>;
        records?: Array<{ status?: string; employeeId?: string }>;
      }>(attRes?.data);
      const records = attData?.attendance ?? attData?.records ?? [];
      const statusByEmployee = new Map<string, string>();
      for (const r of records) {
        const id = r.employeeId ? String(r.employeeId) : '';
        if (id) statusByEmployee.set(id, String(r.status ?? ''));
      }

      let present = 0;
      let onLeave = 0;
      let absent = 0;
      let notIn = 0;
      const branchMap = new Map<string, { name: string; present: number; total: number }>();

      for (const e of employees) {
        const id = String(e.id ?? '');
        const branch = e.primaryRetailBranch as { id?: string; name?: string } | null | undefined;
        const branchId = branch?.id ? String(branch.id) : 'hq';
        const branchName = branch?.name ? String(branch.name) : 'HQ / no outlet';
        const bucket = branchMap.get(branchId) ?? { name: branchName, present: 0, total: 0 };
        bucket.total += 1;
        const kind = classifyTodayStatus(statusByEmployee.get(id));
        if (kind === 'present') {
          present += 1;
          bucket.present += 1;
        } else if (kind === 'leave') onLeave += 1;
        else if (kind === 'absent') absent += 1;
        else notIn += 1;
        branchMap.set(branchId, bucket);
      }

      const stats: HrTodayStats = {
        staff: employees.length,
        present,
        onLeave,
        absent: absent + notIn,
      };
      setTodayStats(stats);
      setPresentToday({ present, total: employees.length });
      setBranchPresent(
        [...branchMap.entries()]
          .map(([id, b]) => ({ id, name: b.name, present: b.present, total: b.total }))
          .sort((a, b) => b.total - a.total)
          .slice(0, 8),
      );

      const runs = unwrapData<{ runs?: Array<Record<string, unknown>> }>(runsRes?.data)?.runs ?? [];
      const latest = runs[0];
      if (latest) {
        const status = String(latest.status ?? 'DRAFT');
        const from = String(latest.periodFrom ?? latest.from ?? '');
        const to = String(latest.periodTo ?? latest.to ?? '');
        const { runLabel, periodTitle } = formatRunPeriod(from, to);
        setPayrollHighlight({
          id: String(latest.id ?? ''),
          periodTitle,
          runLabel,
          status,
          step: payrollStep(status),
          hint: runs.length <= 1 && status === 'PAID' ? 'Create this month’s run from Payroll when ready.' : undefined,
        });
        setPayrollLabel(status === 'PAID' ? `${periodTitle} paid` : `${periodTitle} · ${status.toLowerCase()}`);
      } else {
        setPayrollHighlight(null);
        setPayrollLabel('No run this month');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  return {
    loading,
    counts,
    inboxDetail,
    staffCount,
    todayStats,
    branchPresent,
    payrollHighlight,
    thisWeek,
    presentToday,
    payrollLabel,
    myProfile,
    refresh,
  };
}
