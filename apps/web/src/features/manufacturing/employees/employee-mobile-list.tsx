'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, UserRound } from 'lucide-react';
import { mfgCanManageHrm } from '@/lib/mfg-permissions';
import { MobileDataCard } from '@/components/mobile/MobileDataCard';
import { MobileDataList } from '@/components/mobile/MobileDataList';
import { MobileFilterBar } from '@/components/mobile/MobileFilterBar';
import { MobileBottomSheet } from '@/components/mobile/MobileBottomSheet';
import { employeeMobileFields, employeeStatusChip } from './employee-mobile-fields';
import { useEmployees } from './queries/use-employees';
import type { EmployeeFilters } from './employee.types';

export function EmployeeMobileList() {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<EmployeeFilters['status']>('all');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [draftStatus, setDraftStatus] = useState<EmployeeFilters['status']>('all');

  const filters = useMemo(() => ({ search, status }), [search, status]);
  const { employees, isLoading, isError, error, refetch } = useEmployees(filters);

  const canManage = mfgCanManageHrm();

  return (
    <div className="space-y-4">
      {canManage ? (
        <Link
          href="/m/manufacturing/hrm/employees/new"
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-800 px-4 text-sm font-semibold text-white"
        >
          <Plus size={16} /> Add employee
        </Link>
      ) : null}
      <MobileFilterBar
        search={search}
        onSearchChange={setSearch}
        onFilterPress={() => {
          setDraftStatus(status);
          setFiltersOpen(true);
        }}
        placeholder="Search employees"
      />

      <MobileDataList
        loading={isLoading}
        error={isError ? (error instanceof Error ? error.message : 'Failed to load employees') : null}
        onRetry={() => refetch()}
        emptyTitle="No employees"
        emptyDescription="Try a different search or filter."
      >
        {employees.map((employee) => (
          <MobileDataCard
            key={employee.id}
            title={employee.fullName}
            subtitle={employee.employeeCode}
            status={employeeStatusChip(employee)}
            leading={
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-100 text-emerald-800">
                <UserRound size={20} />
              </div>
            }
            fields={[
              { label: 'Department', value: employee.departmentName ?? '—' },
              ...employeeMobileFields(employee),
            ]}
            footer={
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => router.push(`/m/manufacturing/hrm/employees/${employee.id}`)}
                  className="min-h-11 flex-1 rounded-xl bg-emerald-800 px-4 text-sm font-semibold text-white"
                >
                  View
                </button>
              </div>
            }
            onPress={() => router.push(`/m/manufacturing/hrm/employees/${employee.id}`)}
          />
        ))}
      </MobileDataList>

      <MobileBottomSheet
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="Filters"
        footer={
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setDraftStatus('all');
                setStatus('all');
                setFiltersOpen(false);
              }}
              className="min-h-11 flex-1 rounded-xl border border-stone-200 px-4 text-sm font-semibold"
            >
              Reset
            </button>
            <button
              type="button"
              onClick={() => {
                setStatus(draftStatus);
                setFiltersOpen(false);
              }}
              className="min-h-11 flex-1 rounded-xl bg-emerald-800 px-4 text-sm font-semibold text-white"
            >
              Apply
            </button>
          </div>
        }
      >
        <label className="block text-sm font-medium text-stone-700">Status</label>
        <select
          value={draftStatus}
          onChange={(e) => setDraftStatus(e.target.value as EmployeeFilters['status'])}
          className="mt-2 min-h-11 w-full rounded-xl border border-stone-200 px-3 text-sm"
        >
          <option value="all">All</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </MobileBottomSheet>
    </div>
  );
}
