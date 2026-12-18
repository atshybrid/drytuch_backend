'use client';

import Link from 'next/link';
import { mfgCanReadHrm, mfgCanSelfAttendance } from '@/lib/mfg-permissions';
import { AttendanceActionCard } from './attendance-action-card';
import { AttendanceFacePunch } from './attendance-face-punch';
import { AttendanceMobileLeave } from './attendance-mobile-leave';
import { AttendanceRecentList } from './attendance-recent-list';
import { istToday, monthStart } from './attendance.utils';
import { useAttendancePunch } from './queries/use-attendance-punch';
import { useAttendanceRecords, useTodayAttendance } from './queries/use-attendance-records';
import { useSelfEmployee } from './queries/use-self-employee';

export function AttendanceMobileHome() {
  const perms = { self: mfgCanSelfAttendance(), read: mfgCanReadHrm() };
  const { employee, isLoading: empLoading, needsLink } = useSelfEmployee();
  const todayQ = useTodayAttendance(employee?.id);
  const recentQ = useAttendanceRecords({
    from: monthStart(),
    to: istToday(),
    employeeId: employee?.id,
  });
  const punch = useAttendancePunch(employee?.id);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  if (!perms.self && !perms.read) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        You do not have permission to access attendance.
      </div>
    );
  }

  if (needsLink) {
    return (
      <div className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5">
        <h2 className="text-lg font-bold text-stone-900">Employee profile not linked</h2>
        <p className="text-sm text-stone-600">
          Your login is not linked to an employee record. Ask HR to link your system access from the HR desk.
        </p>
        {perms.read ? (
          <Link href="/manufacturing/hrm/attendance" className="inline-flex min-h-11 items-center text-sm font-semibold text-emerald-800">
            Open HR attendance desk
          </Link>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section>
        <p className="text-sm text-stone-500">{greeting}</p>
        <h1 className="text-xl font-bold text-stone-900">{employee?.fullName ?? 'Attendance'}</h1>
        {employee?.employeeCode ? (
          <p className="text-sm text-stone-500">{employee.employeeCode}</p>
        ) : null}
      </section>

      {employee ? (
        <div className="space-y-3">
          <AttendanceActionCard
            employeeName={employee.fullName}
            shiftName={employee.shift?.name ?? todayQ.record?.shift?.name}
            record={todayQ.record}
            loading={empLoading || todayQ.isLoading}
            punching={punch.isPending}
            canPunch={perms.self}
            onCheckIn={() => punch.mutate('CHECK_IN')}
            onCheckOut={() => punch.mutate('CHECK_OUT')}
          />
          {perms.self ? (
            <AttendanceFacePunch
              employeeId={employee.id}
              punchType={todayQ.record?.checkIn && !todayQ.record?.checkOut ? 'CHECK_OUT' : 'CHECK_IN'}
              onSuccess={() => {
                todayQ.refetch();
                recentQ.refetch();
              }}
            />
          ) : null}
        </div>
      ) : null}

      <AttendanceMobileLeave />

      {employee && perms.read ? (
        <AttendanceRecentList
          records={recentQ.records.slice(0, 10)}
          loading={recentQ.isLoading}
          error={recentQ.isError ? 'Could not load recent attendance' : null}
          onRetry={() => recentQ.refetch()}
        />
      ) : employee && !perms.read ? (
        <p className="text-xs text-stone-500">
          Recent history is available after HR enables read access. Today&apos;s status updates after each punch.
        </p>
      ) : null}

      {perms.read ? (
        <Link
          href="/manufacturing/hrm/attendance"
          className="block min-h-11 rounded-xl border border-stone-200 bg-white px-4 py-3 text-center text-sm font-semibold text-stone-700"
        >
          Team attendance (desktop desk)
        </Link>
      ) : null}
    </div>
  );
}
