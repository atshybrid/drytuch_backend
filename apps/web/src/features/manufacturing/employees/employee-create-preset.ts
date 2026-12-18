import type { Dispatch, SetStateAction } from 'react';
import { findBranchManagerDesignationId } from './branch-manager-flow';
import { EMPLOYEE_LOGIN_PRESETS, type EmployeeLoginPreset } from './employee-login-presets';
import type { EmployeeFormValues } from './employee-form.types';
import type { useEmployeeMasters } from './queries/use-employee-masters';

export type CreateJobKind = 'shop' | 'field' | 'office' | 'factory' | 'child' | 'record';

export function resolveCreatePresetId(
  kind: CreateJobKind,
  shopDuty: 'manager' | 'biller',
  officeRole: 'hr' | 'accounts' | 'owner',
  fieldLine: 'sales' | 'marketing' | 'auditor',
  childDuty: 'unit_admin' | 'depot_admin' = 'unit_admin',
): string {
  if (kind === 'child') return childDuty === 'depot_admin' ? 'child_depot_admin' : 'child_unit_admin';
  if (kind === 'shop') return shopDuty === 'manager' ? 'branch_manager' : 'counter_biller';
  if (kind === 'field') {
    if (fieldLine === 'marketing') return 'marketing';
    if (fieldLine === 'auditor') return 'branch_auditor';
    return 'field_sales';
  }
  if (kind === 'office') return officeRole;
  if (kind === 'factory') return 'plant';
  return 'hrm_only';
}

function presetPatch(
  preset: EmployeeLoginPreset,
  masters: ReturnType<typeof useEmployeeMasters>,
): Partial<EmployeeFormValues> {
  const patch: Partial<EmployeeFormValues> = {
    workPlacement: preset.workPlacement,
    roleCode: preset.roleCode,
    retailBranchStaffRole: preset.retailBranchStaffRole,
    enableLoginAccess: preset.enableLoginAccess,
    isFieldStaff: Boolean(preset.isFieldStaff),
  };
  const pickDesig = (match: (label: string) => boolean) =>
    masters.designationOptions.find((o) => match(o.label.toLowerCase()))?.value;

  if (preset.roleCode === 'MFG_BRANCH_MANAGER') {
    const desigId = findBranchManagerDesignationId(masters.designationOptions);
    patch.designationId = desigId ?? '';
  } else if (preset.id === 'counter_biller') {
    const id = pickDesig((l) => l.includes('counter'));
    patch.designationId = id ?? '';
  } else if (preset.id === 'field_sales') {
    const id = pickDesig((l) => l.includes('field sales'));
    patch.designationId = id ?? '';
  } else if (preset.id === 'marketing') {
    const id = pickDesig((l) => l.includes('marketing'));
    patch.designationId = id ?? '';
  } else if (preset.id === 'branch_auditor') {
    const id =
      pickDesig((l) => l.includes('audit')) ??
      pickDesig((l) => l.includes('stock')) ??
      pickDesig((l) => l.includes('field'));
    patch.designationId = id ?? '';
  } else if (preset.id === 'plant') {
    const id = pickDesig((l) => l.includes('plant'));
    patch.designationId = id ?? '';
  } else if (preset.id === 'hr') {
    const id = pickDesig((l) => l.includes('hr'));
    patch.designationId = id ?? '';
  } else if (preset.id === 'accounts') {
    const id = pickDesig((l) => l.includes('account'));
    patch.designationId = id ?? '';
  } else if (preset.id === 'owner') {
    const id = masters.designationOptions.find(
      (o) => o.label.toLowerCase().includes('owner') || o.label.toLowerCase().includes('director'),
    )?.value;
    patch.designationId = id ?? '';
  } else if (preset.id === 'child_unit_admin' || preset.id === 'child_depot_admin') {
    const id =
      pickDesig((l) => l.includes('unit head') || l.includes('company admin')) ??
      pickDesig((l) => l.includes('manager'));
    patch.designationId = id ?? '';
    patch.retailBranchId = '';
  }
  return patch;
}

export function applyEmployeeCreatePreset(
  setValues: Dispatch<SetStateAction<EmployeeFormValues>>,
  masters: ReturnType<typeof useEmployeeMasters>,
  presetId: string,
): void {
  const preset = EMPLOYEE_LOGIN_PRESETS.find((p) => p.id === presetId);
  if (!preset) return;
  const patch = presetPatch(preset, masters);
  setValues((prev) => {
    const keys = Object.keys(patch) as (keyof EmployeeFormValues)[];
    const changed = keys.some((k) => prev[k] !== patch[k]);
    if (!changed) return prev;
    return { ...prev, ...patch };
  });
}
