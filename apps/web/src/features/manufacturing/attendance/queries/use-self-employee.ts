'use client';

import { useQuery } from '@tanstack/react-query';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { mfgCanReadHrm } from '@/lib/mfg-permissions';
import type { AttendanceEmployee } from '../attendance.types';
import { getAuthUserId, getLinkedEmployeeId, setLinkedEmployeeId } from '../attendance.utils';

function mapEmployee(raw: Record<string, unknown>): AttendanceEmployee {
  const shift = raw.shift as AttendanceEmployee['shift'];
  return {
    id: String(raw.id),
    fullName: String(raw.fullName ?? ''),
    employeeCode: String(raw.employeeCode ?? ''),
    userId: raw.userId as string | null | undefined,
    shift: shift ?? null,
    departmentName: (raw.departmentName as string | null | undefined) ?? null,
  };
}

export function useSelfEmployee() {
  const userId = getAuthUserId();
  const linkedId = getLinkedEmployeeId();
  const canListEmployees = mfgCanReadHrm();

  const myQ = useQuery({
    queryKey: ['mfg-my-employee'],
    queryFn: () => manufacturingApi.myEmployee(),
    retry: false,
    staleTime: 120_000,
  });

  const employeesQ = useQuery({
    queryKey: ['mfg-employees', false],
    queryFn: () => manufacturingApi.employees(false),
    enabled: canListEmployees && myQ.isError,
    staleTime: 120_000,
  });

  const myEmployee = (myQ.data as { employee?: Record<string, unknown> })?.employee;
  const matchedFromList = (() => {
    if (!canListEmployees || myEmployee) return null;
    const rows = ((employeesQ.data as { employees?: unknown[] })?.employees ?? []).map((e) =>
      mapEmployee(e as Record<string, unknown>),
    );
    if (userId) {
      const byUser = rows.find((e) => e.userId === userId);
      if (byUser) {
        setLinkedEmployeeId(byUser.id);
        return byUser;
      }
    }
    if (linkedId) return rows.find((e) => e.id === linkedId) ?? null;
    return null;
  })();

  const employee = myEmployee
    ? mapEmployee(myEmployee)
    : matchedFromList;

  if (employee?.id) setLinkedEmployeeId(employee.id);

  return {
    employee,
    userId,
    isLoading: myQ.isLoading || (myQ.isError && employeesQ.isLoading),
    isError: myQ.isError && employeesQ.isError,
    needsLink: !employee && !myQ.isLoading && !(myQ.isError && employeesQ.isLoading),
    canListEmployees,
  };
}
