'use client';

import type { ColumnDef } from '@tanstack/react-table';
import type { AttendanceRecord } from './attendance.types';
import { formatAttendanceTime, formatWorkDate, formatWorkingHours } from './attendance.utils';

export function createAttendanceColumns(opts?: {
  onEdit?: (record: AttendanceRecord) => void;
  canManage?: boolean;
}): ColumnDef<AttendanceRecord, unknown>[] {
  const cols: ColumnDef<AttendanceRecord, unknown>[] = [
    {
      id: 'employee',
      header: 'Employee',
      accessorFn: (row) => row?.employee?.fullName ?? '',
      cell: ({ row }) => (
        <div>
          <p className="font-semibold text-stone-900">{row.original.employee?.fullName ?? '—'}</p>
          <p className="text-xs text-stone-500">{row.original.employee?.employeeCode ?? ''}</p>
        </div>
      ),
      size: 180,
    },
    {
      id: 'workDate',
      header: 'Date',
      accessorFn: (row) => row?.workDate ?? '',
      cell: ({ row }) => <span className="tabular-nums">{formatWorkDate(row.original.workDate)}</span>,
      size: 120,
    },
    {
      id: 'shift',
      header: 'Shift',
      accessorFn: (row) => row?.shift?.name ?? '',
      cell: ({ row }) => row.original.shift?.name ?? '—',
      size: 110,
    },
    {
      id: 'checkIn',
      header: 'Check in',
      accessorFn: (row) => row?.checkIn ?? '',
      cell: ({ row }) => <span className="tabular-nums">{formatAttendanceTime(row.original.checkIn)}</span>,
      size: 100,
    },
    {
      id: 'checkOut',
      header: 'Check out',
      accessorFn: (row) => row?.checkOut ?? '',
      cell: ({ row }) => <span className="tabular-nums">{formatAttendanceTime(row.original.checkOut)}</span>,
      size: 100,
    },
    {
      id: 'hours',
      header: 'Hours',
      accessorFn: (row) => row?.hoursWorked ?? 0,
      cell: ({ row }) => (
        <span className="tabular-nums">
          {formatWorkingHours(row.original.hoursWorked, row.original.checkIn, row.original.checkOut)}
        </span>
      ),
      size: 90,
    },
    {
      id: 'status',
      header: 'Status',
      accessorFn: (row) => row?.status ?? '',
      cell: ({ row }) => (
        <span className="text-xs font-semibold uppercase text-stone-700">
          {String(row.original.status).replace(/_/g, ' ')}
        </span>
      ),
      size: 110,
    },
  ];

  if (opts?.canManage) {
    cols.push({
      id: 'actions',
      header: 'Actions',
      enableSorting: false,
      size: 90,
      cell: ({ row }) => (
        <button
          type="button"
          onClick={() => opts.onEdit?.(row.original)}
          className="text-sm font-semibold text-emerald-800 hover:underline"
        >
          Edit
        </button>
      ),
    });
  }

  return cols;
}
