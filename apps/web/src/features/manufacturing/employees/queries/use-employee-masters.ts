'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { manufacturingApi } from '@/lib/api/manufacturing';
import type { SelectOption } from '@/lib/forms/form-types';

export function useEmployeeMasters(legalEntityId?: string) {
  const deptQ = useQuery({ queryKey: ['mfg-hrm-depts'], queryFn: () => manufacturingApi.hrmDepartments() });
  const desigQ = useQuery({ queryKey: ['mfg-hrm-desigs'], queryFn: () => manufacturingApi.hrmDesignations() });
  const shiftQ = useQuery({ queryKey: ['mfg-hrm-shifts'], queryFn: () => manufacturingApi.hrmShifts() });
  const rolesQ = useQuery({ queryKey: ['mfg-hrm-roles'], queryFn: () => manufacturingApi.hrmRoles() });
  const whQ = useQuery({ queryKey: ['mfg-warehouses'], queryFn: manufacturingApi.warehouses });
  const retailBranchesQ = useQuery({
    queryKey: ['mfg-retail-branches'],
    queryFn: () => manufacturingApi.retailBranches('ACTIVE'),
  });
  const orgBranchesQ = useQuery({
    queryKey: ['mfg-org-branches'],
    queryFn: manufacturingApi.orgBranches,
  });
  const companiesQ = useQuery({
    queryKey: ['mfg-org-legal-entities'],
    queryFn: manufacturingApi.orgLegalEntities,
  });
  const departments = (deptQ.data as { departments?: { id: string; name: string; isActive: boolean }[] })?.departments ?? [];
  const designations = (desigQ.data as { designations?: { id: string; name: string; isActive: boolean; department?: { name: string } }[] })?.designations ?? [];
  const shifts = (shiftQ.data as { shifts?: { id: string; name: string; isActive: boolean }[] })?.shifts ?? [];
  const roles =
    (rolesQ.data as { roles?: Array<{ code: string; name: string; description?: string }> })?.roles ?? [];

  const departmentOptions: SelectOption[] = useMemo(
    () => departments.filter((d) => d.isActive).map((d) => ({ value: d.id, label: d.name })),
    [departments],
  );

  const designationOptions: SelectOption[] = useMemo(
    () =>
      designations
        .filter((d) => d.isActive)
        .map((d) => ({
          value: d.id,
          label: d.name,
          description: d.department?.name,
        })),
    [designations],
  );

  const shiftOptions: SelectOption[] = useMemo(
    () => shifts.filter((s) => s.isActive).map((s) => ({ value: s.id, label: s.name })),
    [shifts],
  );

  const roleOptions: SelectOption[] = roles.map((r) => {
    const group = (r as { group?: string }).group;
    const groupLabel =
      group === 'retail'
        ? 'Retail outlet'
        : group === 'field'
          ? 'Field / marketing'
          : group === 'plant'
            ? 'Plant'
            : group === 'hq'
              ? 'HQ / company'
              : 'Other';
    return {
      value: r.code,
      label: r.name,
      description: [groupLabel, r.description].filter(Boolean).join(' · '),
    };
  });

  const companies = (companiesQ.data?.legalEntities ?? []) as Array<{
    id: string;
    legalName: string;
    isPrimary: boolean;
    gstin?: string | null;
  }>;
  const companyOptions: SelectOption[] = useMemo(
    () =>
      companies.map((c) => ({
        value: c.id,
        label: c.legalName,
        description: c.isPrimary ? 'Primary · HQ' : c.gstin ?? undefined,
      })),
    [companies],
  );

  const orgBranches = (orgBranchesQ.data?.branches ?? []) as Array<{
    id: string;
    legalEntityId?: string | null;
  }>;
  const orgBranchEntity = new Map(orgBranches.map((b) => [b.id, b.legalEntityId]));

  const warehouses = (whQ.data?.warehouses ?? []) as Array<{
    id: string;
    name: string;
    code: string;
    legalEntityId?: string | null;
    branchId?: string | null;
  }>;
  const filteredWarehouses = useMemo(() => {
    if (!legalEntityId) return warehouses;
    return warehouses.filter(
      (w) =>
        w.legalEntityId === legalEntityId ||
        (w.branchId && orgBranchEntity.get(w.branchId) === legalEntityId),
    );
  }, [warehouses, legalEntityId, orgBranches]);

  const warehouseOptions: SelectOption[] = useMemo(
    () =>
      filteredWarehouses.map((w) => ({
        value: w.id,
        label: w.name,
        description: w.code,
      })),
    [filteredWarehouses],
  );

  const retailBranches = (retailBranchesQ.data?.branches ?? []) as Array<{
    id: string;
    name: string;
    code: string;
    city?: string | null;
    state?: string | null;
    branchId?: string;
  }>;
  const filteredRetailBranches = useMemo(() => {
    if (!legalEntityId) return retailBranches;
    return retailBranches.filter((b) => orgBranchEntity.get(b.branchId ?? '') === legalEntityId);
  }, [retailBranches, legalEntityId, orgBranches]);

  const retailBranchOptions: SelectOption[] = useMemo(
    () =>
      filteredRetailBranches.map((b) => ({
        value: b.id,
        label: b.name,
        description: [b.code, b.city ?? b.state].filter(Boolean).join(' · '),
      })),
    [filteredRetailBranches],
  );

  return {
    departmentOptions,
    designationOptions,
    shiftOptions,
    roleOptions,
    companyOptions,
    warehouseOptions,
    retailBranchOptions,
    retailBranches,
    orgBranchEntity,
    isLoading:
      deptQ.isLoading ||
      desigQ.isLoading ||
      shiftQ.isLoading ||
      rolesQ.isLoading ||
      whQ.isLoading ||
      retailBranchesQ.isLoading ||
      companiesQ.isLoading ||
      orgBranchesQ.isLoading,
  };
}
