'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Building2, ChevronDown, MapPin, Store, UserRound } from 'lucide-react';
import { WebFilterToolbar } from '@/components/web/WebFilterToolbar';
import { WebPagination } from '@/components/web/WebPagination';
import { WebTableEmpty } from '@/components/web/WebTableEmpty';
import { WebTableError } from '@/components/web/WebTableError';
import { WebTableSkeleton } from '@/components/web/WebTableSkeleton';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { formatInr } from '@/lib/utils';
import { useEmployees } from './queries/use-employees';
import { WORK_PLACEMENTS, placementLabel } from './employee-placement';
import { EmployeeAvatar } from './employee-avatar';
import { EmployeeRowActions } from './employee-row-actions';
import { mfgCanEnrollEmployeeFace, mfgCanReviewFaceEnrollment } from '@/lib/mfg-permissions';
import { EmployeeBenefitsBadges } from './employee-benefits-badges';
import { EmployeeFaceIdButton } from './employee-face-id-button';
import { formatRoleCode } from '../hrm/designation-compensation-presets';
import type { Employee, EmployeeFilters } from './employee.types';
import { cn } from '@/lib/utils';
import { hrmGlass } from '../hrm/hrm-glass-ui';

type SortKey =
  | 'employeeCode'
  | 'fullName'
  | 'departmentName'
  | 'designationName'
  | 'employeeType'
  | 'isActive'
  | 'joinedAt';

type WorkforceScope = '' | 'branch' | 'company';

function payLabel(e: Employee) {
  if (e.wageType === 'MONTHLY' && e.monthlySalary != null) {
    return (
      <span>
        <span className="font-semibold tabular-nums">{formatInr(e.monthlySalary)}</span>
        <span className="block text-2xs font-normal text-stone-400">CTC / mo</span>
      </span>
    );
  }
  if (e.dailyWage != null) return `${formatInr(e.dailyWage)}/day`;
  return '—';
}

function sortValue(row: Employee, key: SortKey): string {
  if (key === 'isActive') return row.isActive ? 'Active' : 'Inactive';
  const value = row[key];
  return value == null ? '' : String(value);
}

function ScopeTab({
  active,
  label,
  count,
  icon,
  onClick,
}: {
  active: boolean;
  label: string;
  count?: number;
  icon: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex items-center gap-2 rounded-2xl px-4 py-2.5 text-left text-sm font-semibold transition-[transform,box-shadow,background] duration-200',
        active ? hrmGlass.scopeTabActive : hrmGlass.scopeTabIdle,
        !active && 'hover:-translate-y-px',
      )}
    >
      <span className={active ? 'text-white/90' : 'text-emerald-700'}>{icon}</span>
      <span>
        {label}
        {count != null ? (
          <span className={cn('ml-1.5 text-xs font-bold', active ? 'text-emerald-100' : 'text-stone-500')}>
            ({count})
          </span>
        ) : null}
      </span>
    </button>
  );
}

export function EmployeeWebTable() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const search = searchParams.get('search') ?? '';
  const status = (searchParams.get('status') as EmployeeFilters['status']) ?? 'all';
  const legalEntityId = searchParams.get('legalEntityId') ?? '';
  const workPlacement = searchParams.get('workPlacement') ?? '';
  const workforceScope = (searchParams.get('scope') as WorkforceScope) ?? '';
  const retailBranchId = searchParams.get('retailBranchId') ?? '';
  const page = Math.max(1, Number(searchParams.get('page') ?? '1') || 1);
  const pageSize = Math.max(10, Number(searchParams.get('pageSize') ?? '15') || 15);
  const sortBy = (searchParams.get('sortBy') as SortKey) || 'fullName';
  const sortOrder = searchParams.get('sortOrder') === 'desc' ? 'desc' : 'asc';

  const filters: EmployeeFilters = {
    search,
    status,
    legalEntityId,
    workPlacement,
    workforceScope,
    retailBranchId: workforceScope === 'branch' || workforceScope === '' ? retailBranchId : '',
  };
  const { employees, isLoading, isFetching, isError, error, refetch } = useEmployees(filters);

  const statsQ = useQuery({
    queryKey: ['mfg-employees-all-stats'],
    queryFn: () => manufacturingApi.employees(false),
  });

  const scopeCounts = useMemo(() => {
    const rows = (statsQ.data as { employees?: Array<{ primaryRetailBranch?: { id: string } | null }> })
      ?.employees ?? [];
    let branch = 0;
    let company = 0;
    for (const e of rows) {
      if (e.primaryRetailBranch?.id) branch += 1;
      else company += 1;
    }
    return { all: rows.length, branch, company };
  }, [statsQ.data]);

  const companiesQ = useQuery({
    queryKey: ['mfg-org-legal-entities'],
    queryFn: manufacturingApi.orgLegalEntities,
  });
  const companyOptions = (companiesQ.data?.legalEntities ?? []) as Array<{ id: string; legalName: string }>;

  const branchesQ = useQuery({
    queryKey: ['mfg-retail-branches-list'],
    queryFn: () => manufacturingApi.retailBranches('ACTIVE'),
  });
  const branchOptions = (branchesQ.data?.branches ?? []) as Array<{ id: string; name: string; code: string }>;

  const [sorting, setSorting] = useState<{ key: SortKey; desc: boolean }>({
    key: sortBy,
    desc: sortOrder === 'desc',
  });
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const canEnrollFace = mfgCanEnrollEmployeeFace();
  const canReviewFace = mfgCanReviewFaceEnrollment();

  const sorted = useMemo(() => {
    const dir = sorting.desc ? -1 : 1;
    return [...employees].sort((a, b) => sortValue(a, sorting.key).localeCompare(sortValue(b, sorting.key)) * dir);
  }, [employees, sorting]);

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

  useEffect(() => {
    if (page > totalPages) {
      patchParams({ page: String(Math.max(1, totalPages)) });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only clamp invalid page from URL
  }, [page, totalPages]);

  useEffect(() => {
    if (page <= 1) return;
    document.getElementById('mfg-employees-table')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [page]);

  if (isLoading) return <WebTableSkeleton cols={10} />;
  if (isError) {
    return (
      <WebTableError
        message={error instanceof Error ? error.message : 'Failed to load employees'}
        onRetry={() => refetch()}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-2 sm:grid-cols-3">
        <ScopeTab
          active={workforceScope === ''}
          label="All staff"
          count={scopeCounts.all}
          icon={<Building2 className="h-4 w-4" />}
          onClick={() => patchParams({ scope: null, page: '1' })}
        />
        <ScopeTab
          active={workforceScope === 'branch'}
          label="Branch outlet"
          count={scopeCounts.branch}
          icon={<Store className="h-4 w-4" />}
          onClick={() => patchParams({ scope: 'branch', page: '1' })}
        />
        <ScopeTab
          active={workforceScope === 'company'}
          label="Company / HQ"
          count={scopeCounts.company}
          icon={<MapPin className="h-4 w-4" />}
          onClick={() => patchParams({ scope: 'company', retailBranchId: null, page: '1' })}
        />
      </div>

      <div className="rounded-xl border border-stone-200 bg-white p-3 md:p-4 space-y-3">
      <WebFilterToolbar
        search={search}
        onSearchChange={(v) => patchParams({ search: v || null, page: '1' })}
        searchPlaceholder="Search name, code, mobile, department…"
        searchClassName={cn(hrmGlass.filterSelect, 'pl-9')}
      >
        {(workforceScope === '' || workforceScope === 'branch') && (
          <select
            value={retailBranchId}
            onChange={(e) => patchParams({ retailBranchId: e.target.value || null, page: '1' })}
            className={cn(hrmGlass.filterSelect, 'max-w-[220px]')}
          >
            <option value="">All outlets</option>
            {branchOptions.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.code})
              </option>
            ))}
          </select>
        )}
        <select
          value={workPlacement}
          onChange={(e) => patchParams({ workPlacement: e.target.value || null, page: '1' })}
          className={hrmGlass.filterSelect}
        >
          <option value="">All categories</option>
          {WORK_PLACEMENTS.map((p) => (
            <option key={p.value} value={p.value}>{p.label}</option>
          ))}
        </select>
        <select
          value={legalEntityId}
          onChange={(e) => patchParams({ legalEntityId: e.target.value || null, page: '1' })}
          className={cn(hrmGlass.filterSelect, 'max-w-[200px]')}
        >
          <option value="">All companies</option>
          {companyOptions.map((c) => (
            <option key={c.id} value={c.id}>{c.legalName}</option>
          ))}
        </select>
        <select
          value={status}
          onChange={(e) => patchParams({ status: e.target.value === 'all' ? null : e.target.value, page: '1' })}
          className={hrmGlass.filterSelect}
        >
          <option value="all">All status</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </WebFilterToolbar>
        <label className="flex items-center gap-2 text-sm text-stone-600 shrink-0">
          <span className="text-xs font-semibold uppercase tracking-wide text-stone-500">Sort</span>
          <select
            value={`${sorting.key}:${sorting.desc ? 'desc' : 'asc'}`}
            onChange={(e) => {
              const [key, ord] = e.target.value.split(':');
              const next = { key: key as SortKey, desc: ord === 'desc' };
              setSorting(next);
              patchParams({
                sortBy: next.key,
                sortOrder: next.desc ? 'desc' : 'asc',
                page: '1',
              });
            }}
            className={cn(hrmGlass.filterSelect, 'min-w-[10rem]')}
          >
            <option value="fullName:asc">Name A–Z</option>
            <option value="fullName:desc">Name Z–A</option>
            <option value="employeeCode:asc">Code</option>
            <option value="designationName:asc">Designation</option>
            <option value="isActive:desc">Active first</option>
          </select>
        </label>
      </div>

      <p className="text-xs text-stone-500 px-1">
        {total} in view · Tap a card for details · <strong>ID card</strong> opens the latest print layout (print or Save as PDF).
      </p>

      {!pageRows.length ? (
        <WebTableEmpty title="No employees found" description="Try another filter or add staff from Add employee." />
      ) : (
        <div
          id="mfg-employees-table"
          className="w-full min-w-0 flex flex-col overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm"
        >
          {isFetching && !isLoading ? (
            <div className="h-0.5 w-full bg-emerald-100 overflow-hidden shrink-0">
              <div className="h-full w-1/3 animate-pulse bg-emerald-600" />
            </div>
          ) : null}
          <ul
            className={cn(
              'flex flex-col gap-3 p-3 sm:p-4',
              isFetching && !isLoading && 'opacity-60 pointer-events-none',
            )}
          >
            {pageRows.map((employee) => {
              const open = expandedId === employee.id;
              return (
                <li key={employee.id}>
                  <article
                    className={cn(
                      'rounded-xl border border-stone-200 bg-white transition-shadow hover:border-emerald-200/80 hover:shadow-sm',
                      !employee.isActive && 'opacity-60',
                      open && 'border-emerald-300/80 ring-1 ring-emerald-100',
                    )}
                  >
                    <div className="flex w-full flex-col gap-3 p-4 lg:flex-row lg:items-center lg:gap-4">
                      <button
                        type="button"
                        className="flex min-w-0 flex-1 flex-col gap-3 text-left sm:flex-row sm:items-center sm:gap-4"
                        onClick={() => setExpandedId((id) => (id === employee.id ? null : employee.id))}
                      >
                        <div className="flex min-w-0 flex-1 items-start gap-3">
                        <EmployeeAvatar
                          name={employee.fullName}
                          photoUrl={employee.facePhotoUrl}
                          size="lg"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-bold text-stone-900 leading-tight">{employee.fullName}</p>
                            <span className="font-mono text-[10px] font-bold text-stone-500 bg-stone-100 px-1.5 py-0.5 rounded">
                              {employee.employeeCode || '—'}
                            </span>
                            {employee.isFieldStaff ? (
                              <MapPin size={12} className="text-amber-600 shrink-0" aria-label="Field" />
                            ) : null}
                          </div>
                          <p className="text-xs text-stone-500 mt-1 tabular-nums">
                            {employee.mobile ?? employee.email ?? '—'}
                          </p>
                          <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                            <span className="rounded-md bg-stone-100 px-2 py-0.5 font-medium text-stone-800">
                              {employee.designationName ?? 'No designation'}
                            </span>
                            <span className="rounded-md bg-stone-50 border border-stone-200 px-2 py-0.5 font-semibold uppercase tracking-wide text-stone-600">
                              {formatRoleCode(employee.roleCode)}
                            </span>
                            {employee.primaryRetailBranch?.name ? (
                              <span className="inline-flex items-center gap-1 rounded-md border border-emerald-100 bg-emerald-50/80 px-2 py-0.5 text-emerald-950">
                                <Store className="h-3 w-3 shrink-0" />
                                <span className="truncate max-w-[12rem]">{employee.primaryRetailBranch.name}</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-stone-400 px-1">
                                <UserRound className="h-3 w-3" />
                                HQ
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                        <EmployeeBenefitsBadges
                          compact
                          designationName={employee.designationName}
                          departmentName={employee.departmentName}
                          retailBranchId={employee.primaryRetailBranch?.id}
                          workPlacement={employee.workPlacement}
                        />
                        <span
                          className={employee.isActive ? hrmGlass.statusActive : hrmGlass.statusInactive}
                        >
                          {employee.isActive ? 'Active' : 'Inactive'}
                        </span>
                        <div className="text-right tabular-nums text-sm font-semibold text-stone-800 min-w-[5rem]">
                          {payLabel(employee)}
                        </div>
                        <ChevronDown
                          className={cn(
                            'h-5 w-5 text-stone-400 transition-transform shrink-0',
                            open && 'rotate-180',
                          )}
                          aria-hidden
                        />
                      </div>
                      </button>

                      <EmployeeRowActions
                        employee={employee}
                        canEnrollFace={canEnrollFace}
                        canReviewFace={canReviewFace}
                        className="w-full lg:w-auto lg:shrink-0"
                      />
                    </div>

                    {open ? (
                      <div className="border-t border-stone-100 bg-stone-50/90 px-4 py-4">
                        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 text-sm">
                          <div>
                            <p className="text-xs font-bold text-stone-500 uppercase">Type</p>
                            <p className="mt-1 text-stone-800">
                              {placementLabel(employee.workPlacement ?? undefined)}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs font-bold text-stone-500 uppercase">Pay</p>
                            <p className="mt-1">{payLabel(employee)}</p>
                          </div>
                          <div className="sm:col-span-2 lg:col-span-1">
                            <p className="text-xs font-bold text-stone-500 uppercase mb-1">Package</p>
                            <EmployeeBenefitsBadges
                              designationName={employee.designationName}
                              departmentName={employee.departmentName}
                              retailBranchId={employee.primaryRetailBranch?.id}
                              workPlacement={employee.workPlacement}
                            />
                          </div>
                          {canEnrollFace && employee.isActive ? (
                            <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap items-center gap-3 rounded-lg border border-stone-200 bg-white px-3 py-2">
                              <p className="text-xs text-stone-600">
                                Face:{' '}
                                <strong className="text-emerald-800">
                                  {employee.faceEnrollmentStatus === 'ACTIVE'
                                    ? 'Active'
                                    : employee.faceEnrollmentStatus === 'PENDING'
                                      ? 'Pending approval'
                                      : 'Not enrolled'}
                                </strong>
                              </p>
                              <EmployeeFaceIdButton
                                employeeId={employee.id}
                                employeeName={employee.fullName}
                                hasActiveFace={employee.faceEnrollmentStatus === 'ACTIVE'}
                              />
                            </div>
                          ) : null}
                        </div>
                      </div>
                    ) : null}
                  </article>
                </li>
              );
            })}
          </ul>
          <div className="border-t border-stone-200 bg-[#13251B] px-4 py-3 text-stone-100 shrink-0">
            <WebPagination
              page={pageIndex + 1}
              pageSize={pageSize}
              total={total}
              totalPages={totalPages}
              onPageChange={(p) => patchParams({ page: String(p) })}
              onPageSizeChange={(size) => patchParams({ pageSize: String(size), page: '1' })}
              pageSizeOptions={[10, 15, 25, 50]}
              className="[&_p]:text-emerald-100/90 [&_span]:text-emerald-100/80 [&_label]:text-emerald-100/80 [&_select]:border-stone-600 [&_select]:bg-stone-900/40 [&_select]:text-white [&_button]:border-stone-600 [&_button]:text-emerald-50 [&_button:hover]:bg-stone-800/80 [&_button:disabled]:opacity-30"
            />
          </div>
        </div>
      )}
    </div>
  );
}
