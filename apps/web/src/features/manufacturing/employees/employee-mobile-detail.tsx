'use client';

import Link from 'next/link';
import { Phone, Mail, MapPin } from 'lucide-react';
import { MobileDataList } from '@/components/mobile/MobileDataList';
import { employeeStatusChip } from './employee-mobile-fields';
import { useEmployee } from './queries/use-employee';

export function EmployeeMobileDetail({ id }: { id: string }) {
  const { data: employee, isLoading, isError, error, refetch } = useEmployee(id);

  return (
    <MobileDataList
      loading={isLoading}
      error={isError ? (error instanceof Error ? error.message : 'Employee not found') : null}
      onRetry={() => refetch()}
      emptyTitle="Employee not found"
    >
      {employee ? (
        <div className="space-y-4">
          <section className="rounded-2xl border border-stone-200 bg-white p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-stone-900">{employee.fullName}</h2>
                <p className="font-mono text-sm text-stone-500">{employee.employeeCode}</p>
              </div>
              {employeeStatusChip(employee)}
            </div>
            <p className="mt-2 text-sm text-stone-600">
              {employee.departmentName ?? 'No department'}
              {employee.designationName ? ` · ${employee.designationName}` : ''}
            </p>
          </section>

          <section className="rounded-2xl border border-stone-200 bg-white p-4 space-y-3">
            <h3 className="text-sm font-bold uppercase tracking-wide text-stone-500">Contact</h3>
            {employee.mobile ? (
              <p className="flex items-center gap-2 text-sm"><Phone size={16} /> {employee.mobile}</p>
            ) : null}
            {employee.email ? (
              <p className="flex items-center gap-2 text-sm"><Mail size={16} /> {employee.email}</p>
            ) : null}
            {employee.workLocation || employee.territory ? (
              <p className="flex items-center gap-2 text-sm">
                <MapPin size={16} /> {employee.workLocation ?? employee.territory}
              </p>
            ) : null}
          </section>

          <section className="rounded-2xl border border-stone-200 bg-white p-4">
            <h3 className="text-sm font-bold uppercase tracking-wide text-stone-500">Employment</h3>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between gap-3"><dt className="text-stone-500">Type</dt><dd>{employee.employeeType?.replace(/_/g, ' ') ?? '—'}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-stone-500">Shift</dt><dd>{employee.shift?.name ?? '—'}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-stone-500">Joined</dt><dd>{employee.joinedAt ? String(employee.joinedAt).slice(0, 10) : '—'}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-stone-500">System role</dt><dd>{employee.roleCode ?? '—'}</dd></div>
            </dl>
          </section>

          <section className="rounded-2xl border border-stone-200 bg-white p-4">
            <h3 className="text-sm font-bold uppercase tracking-wide text-stone-500">Attendance summary</h3>
            <p className="mt-2 text-sm text-stone-600">Detailed attendance is available in the HR desk.</p>
            <Link
              href="/m/manufacturing/attendance"
              className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-emerald-800 px-4 text-sm font-semibold text-white"
            >
              Open attendance
            </Link>
          </section>

          <div className="grid gap-2">
            <Link
              href={`/m/manufacturing/hrm/employees/${id}/edit`}
              className="block min-h-11 rounded-xl bg-emerald-800 px-4 py-3 text-center text-sm font-semibold text-white"
            >
              Edit employee
            </Link>
            <Link
              href="/manufacturing/hrm"
              className="block min-h-11 rounded-xl border border-stone-200 bg-white px-4 py-3 text-center text-sm font-semibold text-stone-700"
            >
              Full HR desk (desktop)
            </Link>
          </div>
        </div>
      ) : null}
    </MobileDataList>
  );
}
