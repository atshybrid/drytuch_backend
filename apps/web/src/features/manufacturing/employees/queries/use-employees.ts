'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getManufacturingToken, manufacturingApi } from '@/lib/api/manufacturing';
import type { Employee, EmployeeFilters } from '../employee.types';

function extractEmployeeRows(data: unknown): unknown[] {
  if (Array.isArray(data)) return data;
  if (data != null && typeof data === 'object' && Array.isArray((data as { employees?: unknown }).employees)) {
    return (data as { employees: unknown[] }).employees;
  }
  return [];
}

function isEmployeeRecord(raw: unknown): raw is Record<string, unknown> {
  return raw != null && typeof raw === 'object' && 'id' in raw;
}

function normalizeEmployee(raw: Record<string, unknown>): Employee {
  const shift = raw.shift as Employee['shift'];
  return {
    id: String(raw.id),
    employeeCode: String(raw.employeeCode ?? ''),
    fullName: String(raw.fullName ?? ''),
    mobile: raw.mobile as string | null | undefined,
    email: raw.email as string | null | undefined,
    departmentName: (raw.departmentName as string | null | undefined) ?? null,
    designationName: (raw.designationName as string | null | undefined) ?? null,
    shift: shift ?? null,
    employeeType: raw.employeeType as string | null | undefined,
    wageType: raw.wageType as string | null | undefined,
    monthlySalary: raw.monthlySalary != null ? Number(raw.monthlySalary) : null,
    dailyWage: raw.dailyWage != null ? Number(raw.dailyWage) : null,
    isActive: Boolean(raw.isActive),
    isFieldStaff: Boolean(raw.isFieldStaff),
    joinedAt: raw.joinedAt as string | null | undefined,
    roleCode: raw.roleCode as string | null | undefined,
    workPlacement: raw.workPlacement as string | null | undefined,
    legalEntityId: raw.legalEntityId as string | null | undefined,
    legalEntityName: raw.legalEntityName as string | null | undefined,
    primaryRetailBranch: (raw.primaryRetailBranch as Employee['primaryRetailBranch']) ?? null,
    facePhotoUrl: (raw.facePhotoUrl as string | null | undefined) ?? null,
    faceEnrollmentStatus: (raw.faceEnrollmentStatus as Employee['faceEnrollmentStatus']) ?? null,
    pendingFaceEnrollmentId: (raw.pendingFaceEnrollmentId as string | null | undefined) ?? null,
    workLocation: raw.workLocation as string | null | undefined,
    territory: raw.territory as string | null | undefined,
    address: raw.address as string | null | undefined,
    panNo: raw.panNo as string | null | undefined,
    emergencyContact: raw.emergencyContact as string | null | undefined,
    emergencyMobile: raw.emergencyMobile as string | null | undefined,
  };
}

/** Shared list cache — use for HRM desk + stats (avoid duplicate keys like `['mfg-employees']` vs suffixed keys). */
export const MFG_EMPLOYEES_LIST_QUERY_KEY = ['mfg-employees', 'list'] as const;

export const MFG_EMPLOYEES_QUERY_KEY = (
  filters?: Pick<
    EmployeeFilters,
    'legalEntityId' | 'workPlacement' | 'retailBranchId' | 'workforceScope'
  >,
) =>
  [
    ...MFG_EMPLOYEES_LIST_QUERY_KEY,
    filters?.legalEntityId ?? '',
    filters?.workPlacement ?? '',
    filters?.retailBranchId ?? '',
    filters?.workforceScope ?? '',
  ] as const;

export function useEmployees(filters?: EmployeeFilters) {
  const query = useQuery({
    queryKey: MFG_EMPLOYEES_QUERY_KEY(filters),
    queryFn: () =>
      manufacturingApi.employees(false, {
        legalEntityId: filters?.legalEntityId,
        workPlacement: filters?.workPlacement,
        retailBranchId: filters?.retailBranchId,
        workforceScope:
          filters?.workforceScope === 'branch' || filters?.workforceScope === 'company'
            ? filters.workforceScope
            : undefined,
      }),
    enabled: typeof window !== 'undefined' && !!getManufacturingToken(),
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
    placeholderData: (previous) => previous,
  });

  const employees = useMemo(() => {
    const rows = extractEmployeeRows(query.data)
      .filter(isEmployeeRecord)
      .map((e) => normalizeEmployee(e));
    const search = filters?.search?.trim().toLowerCase() ?? '';
    const status = filters?.status ?? 'all';
    const department = filters?.department?.trim().toLowerCase() ?? '';

    return rows.filter((e) => {
      if (status === 'active' && !e.isActive) return false;
      if (status === 'inactive' && e.isActive) return false;
      if (department && !(e.departmentName ?? '').toLowerCase().includes(department)) return false;
      if (!search) return true;
      return (
        e.fullName.toLowerCase().includes(search) ||
        e.employeeCode.toLowerCase().includes(search) ||
        (e.departmentName ?? '').toLowerCase().includes(search) ||
        (e.designationName ?? '').toLowerCase().includes(search) ||
        (e.mobile ?? '').includes(search)
      );
    });
  }, [query.data, filters?.search, filters?.status, filters?.department]);

  return {
    ...query,
    employees,
  };
}
