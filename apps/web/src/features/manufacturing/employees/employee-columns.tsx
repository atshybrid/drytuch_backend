'use client';

import type { ColumnDef } from '@tanstack/react-table';
import Link from 'next/link';
import { MapPin } from 'lucide-react';
import { formatInr } from '@/lib/utils';
import type { Employee } from './employee.types';

function payLabel(e: Employee | undefined) {
  if (!e) return '—';
  if (e.wageType === 'MONTHLY' && e.monthlySalary != null) return formatInr(e.monthlySalary);
  if (e.dailyWage != null) return `${formatInr(e.dailyWage)}/day`;
  return '—';
}

export function createEmployeeColumns(opts?: {
  onEditHref?: (id: string) => string;
}): ColumnDef<Employee, unknown>[] {
  return [
    {
      id: 'employeeCode',
      header: 'Employee ID',
      accessorFn: (row) => row?.employeeCode ?? '',
      size: 120,
      cell: ({ row }) => (
        <span className="font-mono text-xs font-bold">{row.original?.employeeCode ?? '—'}</span>
      ),
    },
    {
      id: 'fullName',
      header: 'Name',
      accessorFn: (row) => row?.fullName ?? '',
      size: 180,
      cell: ({ row }) => (
        <div>
          <p className="font-semibold text-stone-900">
            {row.original?.fullName ?? '—'}
            {row.original?.isFieldStaff ? <MapPin size={12} className="inline ml-1 text-amber-600" /> : null}
          </p>
          <p className="text-xs text-stone-500">{row.original?.mobile ?? row.original?.email ?? '—'}</p>
        </div>
      ),
    },
    {
      id: 'department',
      header: 'Department',
      accessorFn: (row) => row?.departmentName ?? '',
      size: 140,
      cell: ({ row }) => row.original?.departmentName ?? '—',
    },
    {
      id: 'designation',
      header: 'Designation',
      accessorFn: (row) => row?.designationName ?? '',
      size: 140,
      cell: ({ row }) => row.original?.designationName ?? '—',
    },
    {
      id: 'employeeType',
      header: 'Type',
      accessorFn: (row) => row?.employeeType ?? '',
      size: 110,
      cell: ({ row }) => (
        <span className="text-xs">{row.original?.employeeType?.replace(/_/g, ' ') ?? '—'}</span>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      accessorFn: (row) => (row?.isActive ? 'Active' : 'Inactive'),
      size: 90,
      cell: ({ row }) => (
        <span className={row.original?.isActive ? 'text-emerald-700 font-medium' : 'text-stone-400'}>
          {row.original?.isActive ? 'Active' : 'Inactive'}
        </span>
      ),
    },
    {
      id: 'joinedAt',
      header: 'Joining date',
      accessorFn: (row) => row?.joinedAt ?? '',
      size: 120,
      cell: ({ row }) => (
        <span className="text-xs tabular-nums">
          {row.original?.joinedAt ? String(row.original.joinedAt).slice(0, 10) : '—'}
        </span>
      ),
    },
    {
      id: 'pay',
      header: 'Pay',
      accessorFn: (row) => payLabel(row),
      size: 120,
      cell: ({ row }) => <span className="text-xs tabular-nums">{payLabel(row.original)}</span>,
    },
    {
      id: 'actions',
      header: 'Actions',
      enableSorting: false,
      enableHiding: false,
      size: 100,
      cell: ({ row }) => (
        <Link
          href={opts?.onEditHref?.(row.original?.id ?? '') ?? `/manufacturing/hrm/employees/${row.original?.id ?? ''}/edit`}
          className="text-sm font-semibold text-emerald-800 hover:underline"
        >
          Edit
        </Link>
      ),
    },
  ];
}
