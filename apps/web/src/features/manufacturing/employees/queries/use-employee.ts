'use client';

import { useQuery } from '@tanstack/react-query';
import { manufacturingApi } from '@/lib/api/manufacturing';
import type { Employee } from '../employee.types';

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
    facePhotoUrl: (raw.facePhotoUrl as string | null | undefined) ?? null,
    joinedAt: raw.joinedAt as string | null | undefined,
    roleCode: raw.roleCode as string | null | undefined,
    workLocation: raw.workLocation as string | null | undefined,
    territory: raw.territory as string | null | undefined,
    address: raw.address as string | null | undefined,
    panNo: raw.panNo as string | null | undefined,
    emergencyContact: raw.emergencyContact as string | null | undefined,
    emergencyMobile: raw.emergencyMobile as string | null | undefined,
  };
}

export function useEmployee(id: string) {
  return useQuery({
    queryKey: ['mfg-employee', id],
    queryFn: () => manufacturingApi.getEmployee(id),
    enabled: Boolean(id),
    select: (data) => {
      const raw = (data as { employee?: Record<string, unknown> })?.employee;
      return raw ? normalizeEmployee(raw) : null;
    },
  });
}
