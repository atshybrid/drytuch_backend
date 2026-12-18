'use client';

import { useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { WebFilterToolbar } from '@/components/web/WebFilterToolbar';
import { WebPagination } from '@/components/web/WebPagination';
import { WebTableEmpty } from '@/components/web/WebTableEmpty';
import { WebTableError } from '@/components/web/WebTableError';
import { WebTableSkeleton } from '@/components/web/WebTableSkeleton';
import { WebSearchSelect } from '@/components/web/forms/WebSearchSelect';
import { formSelectClass } from '@/lib/forms/input-classes';
import type { SelectOption } from '@/lib/forms/form-types';
import { ATTENDANCE_STATUS_OPTIONS } from './attendance.types';
import type { AttendanceRecord } from './attendance.types';
import {
  formatAttendanceTime,
  formatWorkDate,
  formatWorkingHours,
  istToday,
  monthStart,
} from './attendance.utils';
import { MfgResponsiveTable } from '@/components/manufacturing/manufacturing-ui';
import { useAttendanceRecords } from './queries/use-attendance-records';

type SortKey = 'employee' | 'workDate' | 'shift' | 'checkIn' | 'checkOut' | 'hours' | 'status';

function sortValue(row: AttendanceRecord, key: SortKey): string {
  if (key === 'employee') return row.employee?.fullName ?? '';
  if (key === 'shift') return row.shift?.name ?? '';
  if (key === 'checkIn') return row.checkIn ?? '';
  if (key === 'checkOut') return row.checkOut ?? '';
  if (key === 'hours') return String(row.hoursWorked ?? 0);
  return String(row[key] ?? '');
}

const COLUMNS: Array<{ key: SortKey; label: string; className?: string }> = [
  { key: 'employee', label: 'Employee', className: 'min-w-[180px]' },
  { key: 'workDate', label: 'Date', className: 'w-32' },
  { key: 'shift', label: 'Shift', className: 'w-28' },
  { key: 'checkIn', label: 'Check in', className: 'w-24' },
  { key: 'checkOut', label: 'Check out', className: 'w-24' },
  { key: 'hours', label: 'Hours', className: 'w-20' },
  { key: 'status', label: 'Status', className: 'w-28' },
];

export function AttendanceWebTable({
  canManage,
  onEdit,
  employeeOptions = [],
}: {
  canManage: boolean;
  onEdit?: (record: AttendanceRecord) => void;
  employeeOptions?: SelectOption[];
}) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const from = searchParams.get('from') ?? monthStart();
  const to = searchParams.get('to') ?? istToday();
  const employeeId = searchParams.get('employeeId') ?? '';
  const status = searchParams.get('status') ?? 'all';
  const search = searchParams.get('search') ?? '';
  const page = Math.max(1, Number(searchParams.get('page') ?? '1') || 1);
  const pageSize = Math.max(10, Number(searchParams.get('pageSize') ?? '25') || 25);
  const sortBy = (searchParams.get('sortBy') as SortKey) || 'workDate';
  const sortOrder = searchParams.get('sortOrder') === 'asc' ? 'asc' : 'desc';

  const { records, isLoading, isError, error, refetch, canRead } = useAttendanceRecords({
    from,
    to,
    employeeId: employeeId || undefined,
    status,
    search,
  });

  const [sorting, setSorting] = useState<{ key: SortKey; desc: boolean }>({
    key: sortBy,
    desc: sortOrder === 'desc',
  });

  const sorted = useMemo(() => {
    const dir = sorting.desc ? -1 : 1;
    return [...records].sort((a, b) => sortValue(a, sorting.key).localeCompare(sortValue(b, sorting.key)) * dir);
  }, [records, sorting]);

  const total = sorted.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const pageIndex = Math.min(page - 1, totalPages - 1);
  const pageRows = sorted.slice(pageIndex * pageSize, pageIndex * pageSize + pageSize);

  const patchParams = (patch: Record<string, string | null>) => {
    const params = new URLSearchParams(searchParams.toString());
    Object.entries(patch).forEach(([k, v]) => {
      if (v == null || v === '') params.delete(k);
      else params.set(k, v);
    });
    router.replace(`?${params.toString()}`);
  };

  const toggleSort = (key: SortKey) => {
    const next = sorting.key === key ? { key, desc: !sorting.desc } : { key, desc: key === 'workDate' };
    setSorting(next);
    patchParams({
      sortBy: next.key,
      sortOrder: next.desc ? 'desc' : 'asc',
      page: '1',
    });
  };

  if (!canRead) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        You need HR read permission to view team attendance.
      </div>
    );
  }

  if (isLoading) return <WebTableSkeleton cols={8} />;
  if (isError) {
    return (
      <WebTableError
        message={error instanceof Error ? error.message : 'Failed to load attendance'}
        onRetry={() => refetch()}
      />
    );
  }

  return (
    <div className="space-y-3">
      <WebFilterToolbar
        search={search}
        onSearchChange={(v) => patchParams({ search: v || null, page: '1' })}
        searchPlaceholder="Search employee name or code…"
      >
        <input
          type="date"
          value={from}
          onChange={(e) => patchParams({ from: e.target.value, page: '1' })}
          className={formSelectClass()}
          aria-label="From date"
        />
        <input
          type="date"
          value={to}
          onChange={(e) => patchParams({ to: e.target.value, page: '1' })}
          className={formSelectClass()}
          aria-label="To date"
        />
        <WebSearchSelect
          id="attEmployeeFilter"
          value={employeeId}
          onChange={(v) => patchParams({ employeeId: v || null, page: '1' })}
          options={[{ value: '', label: 'All employees' }, ...employeeOptions]}
          placeholder="All employees"
          searchPlaceholder="Filter employee…"
        />
        <select
          value={status}
          onChange={(e) => patchParams({ status: e.target.value === 'all' ? null : e.target.value, page: '1' })}
          className={formSelectClass()}
          aria-label="Status filter"
        >
          <option value="all">All status</option>
          {ATTENDANCE_STATUS_OPTIONS.map((s) => (
            <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
          ))}
        </select>
      </WebFilterToolbar>

      {!pageRows.length ? (
        <WebTableEmpty title="No attendance records" description="Adjust filters or mark attendance for this period." />
      ) : (
        <MfgResponsiveTable>
          <table className="w-full min-w-full text-sm">
            <thead className="sticky top-0 z-10 bg-emerald-50/95 backdrop-blur-sm">
              <tr className="border-b border-emerald-100">
                {COLUMNS.map((col) => (
                  <th
                    key={col.key}
                    scope="col"
                    className={`px-3 py-2.5 text-left text-xs font-bold uppercase tracking-wide text-emerald-900 ${col.className ?? ''}`}
                  >
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 cursor-pointer select-none hover:text-emerald-950"
                      onClick={() => toggleSort(col.key)}
                    >
                      {col.label}
                      {sorting.key === col.key ? (sorting.desc ? ' ↓' : ' ↑') : null}
                    </button>
                  </th>
                ))}
                {canManage ? (
                  <th
                    scope="col"
                    className="px-3 py-2.5 text-left text-xs font-bold uppercase tracking-wide text-emerald-900 w-24"
                  >
                    Actions
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {pageRows.map((record) => (
                <tr key={record.id} className="border-b border-stone-100 last:border-0 hover:bg-stone-50/60">
                  <td className="px-3 py-2.5 text-stone-800">
                    <p className="font-semibold text-stone-900">{record.employee?.fullName ?? '—'}</p>
                    <p className="text-xs text-stone-500">{record.employee?.employeeCode ?? ''}</p>
                  </td>
                  <td className="px-3 py-2.5 tabular-nums text-stone-800">{formatWorkDate(record.workDate)}</td>
                  <td className="px-3 py-2.5 text-stone-800">{record.shift?.name ?? '—'}</td>
                  <td className="px-3 py-2.5 tabular-nums text-stone-800">{formatAttendanceTime(record.checkIn)}</td>
                  <td className="px-3 py-2.5 tabular-nums text-stone-800">{formatAttendanceTime(record.checkOut)}</td>
                  <td className="px-3 py-2.5 tabular-nums text-stone-800">
                    {formatWorkingHours(record.hoursWorked, record.checkIn, record.checkOut)}
                  </td>
                  <td className="px-3 py-2.5 text-xs font-semibold uppercase text-stone-700">
                    {String(record.status).replace(/_/g, ' ')}
                  </td>
                  {canManage ? (
                    <td className="px-3 py-2.5">
                      <button
                        type="button"
                        onClick={() => onEdit?.(record)}
                        className="text-sm font-semibold text-emerald-800 hover:underline"
                      >
                        Edit
                      </button>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </MfgResponsiveTable>
      )}

      <WebPagination
        page={pageIndex + 1}
        pageSize={pageSize}
        total={total}
        totalPages={totalPages}
        onPageChange={(p) => patchParams({ page: String(p) })}
        onPageSizeChange={(size) => patchParams({ pageSize: String(size), page: '1' })}
      />
    </div>
  );
}
