import type { AttendanceStatus } from './types';
import { imageSourceUri } from '../../lib/media-url';

/** One cell in the 7-day strip on employee cards (oldest → newest). */
export type WeekDayPresence = 'present' | 'half' | 'absent' | 'leave' | 'none' | 'future';

export type AttendanceRosterRow = {
  employeeId: string;
  fullName: string;
  employeeCode: string;
  photoUrl?: string;
  outlet?: string;
  placement?: string;
  faceStatus: 'ACTIVE' | 'PENDING' | 'NONE';
  pendingFaceEnrollmentId?: string;
  status: AttendanceStatus | 'NOT_MARKED';
  checkInLabel?: string;
  checkOutLabel?: string;
  punchPhotoUrl?: string;
  punchSource?: string;
  notes?: string;
  /** Last 7 days ending on selected work date (includes selected day). */
  weekPresence?: WeekDayPresence[];
};

export function shiftIstDay(ymd: string, delta: number): string {
  const d = new Date(`${ymd.slice(0, 10)}T12:00:00+05:30`);
  d.setTime(d.getTime() + delta * 86_400_000);
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

/** Seven calendar days ending on `endYmd` (inclusive), oldest first. */
export function last7DaysEnding(endYmd: string): string[] {
  const end = endYmd.slice(0, 10);
  return Array.from({ length: 7 }, (_, i) => shiftIstDay(end, i - 6));
}

function istDateKey(iso: unknown): string {
  if (!iso || typeof iso !== 'string') return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

const PLACEMENT_SHORT: Record<string, string> = {
  PLANT: 'Factory',
  UNIT_ADMIN: 'Child co.',
  TRADE_BRANCH: 'Outlet',
  HQ_GROUP: 'HQ',
  FIELD: 'Field',
  WAREHOUSE: 'WH',
};

function punchTimeLabel(iso: unknown): string | undefined {
  if (!iso || typeof iso !== 'string') return undefined;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return undefined;
  return d.toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  });
}

function workDateKey(raw: unknown): string {
  if (!raw) return '';
  const s = String(raw);
  return s.length >= 10 ? s.slice(0, 10) : s;
}

function presenceFromStatus(
  status: string | undefined,
  hasCheckIn: boolean,
  ymd: string,
  todayYmd: string,
): WeekDayPresence {
  if (ymd > todayYmd) return 'future';
  if (status === 'PRESENT' || status === 'ON_DUTY') return 'present';
  if (status === 'HALF_DAY') return 'half';
  if (status === 'ABSENT') return 'absent';
  if (status === 'LEAVE' || status === 'HOLIDAY') return 'leave';
  if (hasCheckIn) return 'present';
  return 'none';
}

function indexAttendanceByEmpDate(
  attendance: Array<Record<string, unknown>>,
): Map<string, Map<string, Record<string, unknown>>> {
  const byEmp = new Map<string, Map<string, Record<string, unknown>>>();
  for (const a of attendance) {
    const empId = String((a.employee as { id?: string } | undefined)?.id ?? a.employeeId ?? '');
    const wd = workDateKey(a.workDate ?? a.date);
    if (!empId || !wd) continue;
    const dates = byEmp.get(empId) ?? new Map();
    dates.set(wd, a);
    byEmp.set(empId, dates);
  }
  return byEmp;
}

function indexPunchesByEmpDate(
  punches: Array<Record<string, unknown>>,
): Map<string, Map<string, Array<Record<string, unknown>>>> {
  const byEmp = new Map<string, Map<string, Array<Record<string, unknown>>>>();
  for (const p of punches) {
    const empId = String((p.employee as { id?: string } | undefined)?.id ?? p.employeeId ?? '');
    const wd = istDateKey(p.punchedAt);
    if (!empId || !wd) continue;
    const dates = byEmp.get(empId) ?? new Map();
    const list = dates.get(wd) ?? [];
    list.push(p);
    dates.set(wd, list);
    byEmp.set(empId, dates);
  }
  return byEmp;
}

function weekPresenceForEmployee(
  empId: string,
  weekDates: string[],
  todayYmd: string,
  attByEmpDate: Map<string, Map<string, Record<string, unknown>>>,
  punchByEmpDate: Map<string, Map<string, Array<Record<string, unknown>>>>,
): WeekDayPresence[] {
  const attDates = attByEmpDate.get(empId);
  const punchDates = punchByEmpDate.get(empId);
  return weekDates.map((ymd) => {
    const att = attDates?.get(ymd);
    const dayPunches = punchDates?.get(ymd) ?? [];
    const hasCheckIn = dayPunches.some((p) => String(p.punchType) === 'CHECK_IN');
    const status = att?.status ? String(att.status) : undefined;
    return presenceFromStatus(status, hasCheckIn, ymd, todayYmd);
  });
}

/** Present share per day (0–100) for the week strip header dots. */
export function weekDayPresentPct(
  weekDates: string[],
  employees: Array<Record<string, unknown>>,
  attendance: Array<Record<string, unknown>>,
  punches: Array<Record<string, unknown>>,
  todayYmd: string,
): number[] {
  if (!employees.length) return weekDates.map(() => 0);
  const attByEmp = indexAttendanceByEmpDate(attendance);
  const punchByEmp = indexPunchesByEmpDate(punches);
  return weekDates.map((ymd) => {
    if (ymd > todayYmd) return -1;
    let present = 0;
    for (const e of employees) {
      const empId = String(e.id);
      const wp = weekPresenceForEmployee(empId, [ymd], todayYmd, attByEmp, punchByEmp)[0];
      if (wp === 'present' || wp === 'half') present += 1;
    }
    return Math.round((present / employees.length) * 100);
  });
}

export function mergeAttendanceRoster(
  employees: Array<Record<string, unknown>>,
  attendance: Array<Record<string, unknown>>,
  punches: Array<Record<string, unknown>>,
  workDate: string,
  weekDates?: string[],
  todayYmd?: string,
): AttendanceRosterRow[] {
  const attByEmpDate = indexAttendanceByEmpDate(attendance);
  const punchByEmpDate = indexPunchesByEmpDate(punches);
  const attByEmp = new Map<string, Record<string, unknown>>();
  for (const a of attendance) {
    const empId = String((a.employee as { id?: string } | undefined)?.id ?? a.employeeId ?? '');
    const wd = workDateKey(a.workDate ?? a.date);
    if (empId && (!wd || wd === workDate)) attByEmp.set(empId, a);
  }

  const punchesByEmp = new Map<string, Array<Record<string, unknown>>>();
  const dayPunchList = punchByEmpDate;
  for (const [empId, dates] of dayPunchList) {
    punchesByEmp.set(empId, dates.get(workDate) ?? []);
  }

  return employees.map((e) => {
    const employeeId = String(e.id);
    const att = attByEmp.get(employeeId);
    const dayPunches = punchesByEmp.get(employeeId) ?? [];
    dayPunches.sort(
      (a, b) => new Date(String(a.punchedAt)).getTime() - new Date(String(b.punchedAt)).getTime(),
    );
    const checkIn = dayPunches.find((p) => String(p.punchType) === 'CHECK_IN');
    const checkOut = [...dayPunches].reverse().find((p) => String(p.punchType) === 'CHECK_OUT');
    const facePhoto = dayPunches.find((p) => p.photoUrl)?.photoUrl as string | undefined;
    const fs = e.faceEnrollmentStatus;
    const faceStatus =
      fs === 'ACTIVE' ? 'ACTIVE' : fs === 'PENDING' ? 'PENDING' : ('NONE' as const);
    const branch = e.primaryRetailBranch as { name?: string } | null | undefined;
    const wp = e.workPlacement ? String(e.workPlacement) : '';
    let status: AttendanceStatus | 'NOT_MARKED' = 'NOT_MARKED';
    if (att?.status) status = String(att.status) as AttendanceStatus;
    else if (checkIn) status = checkOut ? 'PRESENT' : 'ON_DUTY';

    const week =
      weekDates && weekDates.length === 7
        ? weekPresenceForEmployee(
            employeeId,
            weekDates,
            todayYmd ?? workDate,
            attByEmpDate,
            punchByEmpDate,
          )
        : undefined;

    return {
      employeeId,
      fullName: String(e.fullName ?? 'Employee'),
      employeeCode: String(e.employeeCode ?? '—'),
      photoUrl: imageSourceUri(
        e.profilePhotoUrl as string | undefined,
        e.facePhotoUrl as string | undefined,
      ),
      outlet: branch?.name ? String(branch.name) : undefined,
      placement: wp ? PLACEMENT_SHORT[wp] ?? wp : undefined,
      faceStatus,
      pendingFaceEnrollmentId: e.pendingFaceEnrollmentId
        ? String(e.pendingFaceEnrollmentId)
        : undefined,
      status,
      checkInLabel: punchTimeLabel(checkIn?.punchedAt ?? att?.checkIn),
      checkOutLabel: punchTimeLabel(checkOut?.punchedAt ?? att?.checkOut),
      punchPhotoUrl: facePhoto ? imageSourceUri(facePhoto) : undefined,
      punchSource: checkIn?.punchSource ? String(checkIn.punchSource) : undefined,
      notes: att?.notes ? String(att.notes) : undefined,
      weekPresence: week,
    };
  });
}

export function rosterSummary(rows: AttendanceRosterRow[]) {
  let present = 0;
  let absent = 0;
  let leave = 0;
  let notMarked = 0;
  let facePending = 0;
  for (const r of rows) {
    if (r.faceStatus === 'PENDING') facePending += 1;
    if (r.status === 'NOT_MARKED') {
      notMarked += 1;
      continue;
    }
    if (r.status === 'PRESENT' || r.status === 'ON_DUTY' || r.status === 'HALF_DAY') present += 1;
    else if (r.status === 'ABSENT') absent += 1;
    else if (r.status === 'LEAVE' || r.status === 'HOLIDAY') leave += 1;
  }
  return { present, absent, leave, notMarked, facePending, total: rows.length };
}
