import { useCallback, useState } from 'react';
import { manufacturingApi } from '../../../lib/api';
import { unwrapData } from '../../../lib/unwrap';
import { hrEmployeesListQuery } from '../hr-employee-query';

export type SelectItem = { value: string; label: string };

export function useHrPickLists() {
  const [employees, setEmployees] = useState<SelectItem[]>([]);
  const [branches, setBranches] = useState<SelectItem[]>([]);
  const [departments, setDepartments] = useState<SelectItem[]>([]);
  const [designations, setDesignations] = useState<SelectItem[]>([]);
  const [shifts, setShifts] = useState<SelectItem[]>([]);

  const loadEmployees = useCallback(async (retailBranchId?: string) => {
    const res = await manufacturingApi.hrmEmployees(
      hrEmployeesListQuery({ activeOnly: true, retailBranchId }) as Record<string, unknown>,
    );
    const emps = unwrapData<{ employees?: Array<Record<string, unknown>> }>(res.data)?.employees ?? [];
    const items = emps.map((e) => ({
      value: String(e.id),
      label: `${String(e.fullName ?? 'Employee')} · ${String(e.employeeCode ?? '')}`.trim(),
    }));
    setEmployees(items);
    return items;
  }, []);

  const loadBranches = useCallback(async () => {
    const res = await manufacturingApi.retailBranches('ACTIVE').catch(() => manufacturingApi.myRetailBranches());
    const list =
      unwrapData<{ branches?: Array<Record<string, unknown>> }>(res.data)?.branches ??
      [];
    const items = list.map((b) => ({
      value: String(b.id),
      label: `${String(b.name ?? b.code ?? 'Branch')} · ${String(b.code ?? '')}`.trim(),
    }));
    setBranches(items);
    return items;
  }, []);

  const loadMasters = useCallback(async () => {
    const [dRes, gRes, sRes] = await Promise.all([
      manufacturingApi.hrmDepartments(),
      manufacturingApi.hrmDesignations(),
      manufacturingApi.hrmShifts(),
    ]);
    const depts = unwrapData<{ departments?: Array<Record<string, unknown>> }>(dRes.data)?.departments ?? [];
    const des = unwrapData<{ designations?: Array<Record<string, unknown>> }>(gRes.data)?.designations ?? [];
    const sh = unwrapData<{ shifts?: Array<Record<string, unknown>> }>(sRes.data)?.shifts ?? [];
    setDepartments(depts.map((d) => ({ value: String(d.id), label: String(d.name ?? d.code) })));
    setDesignations(des.map((d) => ({ value: String(d.id), label: String(d.name ?? d.code) })));
    setShifts(sh.map((d) => ({ value: String(d.id), label: String(d.name ?? 'Shift') })));
  }, []);

  return {
    employees,
    branches,
    departments,
    designations,
    shifts,
    loadEmployees,
    loadBranches,
    loadMasters,
  };
}
