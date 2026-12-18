import type { FieldErrors } from '@/lib/forms/form-types';
import { optionalEmail, optionalPan, optionalPhone, required } from '@/lib/forms/validators';
import type { EmployeeFormValues } from './employee-form.types';

export function emptyEmployeeForm(): EmployeeFormValues {
  return {
    workPlacement: '',
    legalEntityId: '',
    fullName: '',
    mobile: '',
    email: '',
    departmentId: '',
    designationId: '',
    shiftId: '',
    roleCode: '',
    employeeType: 'PERMANENT',
    wageType: 'MONTHLY',
    dailyWage: '',
    monthlySalary: '',
    salaryBasic: '',
    salaryHra: '',
    salaryTa: '',
    salaryDa: '',
    tdsRatePct: '',
    incentiveEligible: true,
    incentivePaySeparately: false,
    isFieldStaff: false,
    workLocation: '',
    territory: '',
    address: '',
    noticePeriodDays: '',
    agreementStartDate: '',
    agreementEndDate: '',
    pfEnabled: false,
    esiEnabled: false,
    bankName: '',
    bankAccountNo: '',
    bankIfsc: '',
    panNo: '',
    aadhaarNo: '',
    emergencyContact: '',
    emergencyMobile: '',
    joinedAt: new Date().toISOString().slice(0, 10),
    enableLoginAccess: true,
    warehouseId: '',
    warehouseStaffRole: 'KEEPER',
    retailBranchId: '',
    retailBranchStaffRole: 'MANAGER',
  };
}

export function employeeFormDefaults(overrides?: Partial<EmployeeFormValues>): EmployeeFormValues {
  return { ...emptyEmployeeForm(), ...overrides };
}

function normalizeMobileField(raw?: string | null): string {
  const digits = String(raw ?? '').replace(/\D/g, '').slice(-10);
  return digits;
}

export function employeeFormFromRecord(raw: Record<string, unknown>): EmployeeFormValues {
  return {
    workPlacement: String(raw.workPlacement ?? '') as EmployeeFormValues['workPlacement'],
    legalEntityId: String(raw.legalEntityId ?? ''),
    fullName: String(raw.fullName ?? ''),
    mobile: normalizeMobileField(raw.mobile as string | null | undefined),
    email: String(raw.email ?? ''),
    departmentId: String(raw.departmentId ?? ''),
    designationId: String(raw.designationId ?? ''),
    shiftId: String(raw.shiftId ?? ''),
    roleCode: String(raw.roleCode ?? ''),
    employeeType: String(raw.employeeType ?? 'PERMANENT'),
    wageType: String(raw.wageType ?? 'MONTHLY'),
    dailyWage: raw.dailyWage != null ? String(raw.dailyWage) : '',
    monthlySalary: raw.monthlySalary != null ? String(raw.monthlySalary) : '',
    salaryBasic: raw.salaryBasic != null ? String(raw.salaryBasic) : '',
    salaryHra: raw.salaryHra != null ? String(raw.salaryHra) : '',
    salaryTa: raw.salaryTa != null ? String(raw.salaryTa) : '',
    salaryDa: raw.salaryDa != null ? String(raw.salaryDa) : '',
    tdsRatePct: raw.tdsRatePct != null ? String(raw.tdsRatePct) : '',
    incentiveEligible: raw.incentiveEligible !== false,
    incentivePaySeparately: Boolean(raw.incentivePaySeparately),
    isFieldStaff: Boolean(raw.isFieldStaff),
    workLocation: String(raw.workLocation ?? ''),
    territory: String(raw.territory ?? ''),
    address: String(raw.address ?? ''),
    noticePeriodDays: raw.noticePeriodDays != null ? String(raw.noticePeriodDays) : '',
    agreementStartDate: raw.agreementStartDate ? String(raw.agreementStartDate).slice(0, 10) : '',
    agreementEndDate: raw.agreementEndDate ? String(raw.agreementEndDate).slice(0, 10) : '',
    pfEnabled: Boolean(raw.pfEnabled),
    esiEnabled: Boolean(raw.esiEnabled),
    bankName: String(raw.bankName ?? ''),
    bankAccountNo: String(raw.bankAccountNo ?? ''),
    bankIfsc: String(raw.bankIfsc ?? ''),
    panNo: String(raw.panNo ?? ''),
    aadhaarNo: String(raw.aadhaarNo ?? ''),
    emergencyContact: String(raw.emergencyContact ?? ''),
    emergencyMobile: normalizeMobileField(raw.emergencyMobile as string | null | undefined),
    joinedAt: raw.joinedAt ? String(raw.joinedAt).slice(0, 10) : new Date().toISOString().slice(0, 10),
    enableLoginAccess: Boolean(raw.userId) || true,
    warehouseId: String(
      (raw.warehouseAssignments as Array<{ warehouseId: string; isPrimary?: boolean }> | undefined)?.find(
        (a) => a.isPrimary,
      )?.warehouseId ??
        (raw.warehouseAssignments as Array<{ warehouseId: string }> | undefined)?.[0]?.warehouseId ??
        '',
    ),
    warehouseStaffRole: String(
      (raw.warehouseAssignments as Array<{ staffRole: string }> | undefined)?.[0]?.staffRole ?? 'KEEPER',
    ),
    retailBranchId: String(
      (
        raw.retailBranchStaff as Array<{ retailBranchId: string; isPrimary?: boolean }> | undefined
      )?.find((a) => a.isPrimary)?.retailBranchId ??
        (raw.retailBranchStaff as Array<{ retailBranchId: string }> | undefined)?.[0]?.retailBranchId ??
        '',
    ),
    retailBranchStaffRole: String(
      (raw.retailBranchStaff as Array<{ staffRole: string }> | undefined)?.[0]?.staffRole ?? 'MANAGER',
    ),
  };
}

export function validateEmployeeForm(values: EmployeeFormValues): FieldErrors<EmployeeFormValues> {
  const errors: FieldErrors<EmployeeFormValues> = {};
  if (!values.workPlacement) errors.workPlacement = 'Select where this employee works';
  const tradeBranch = values.workPlacement === 'TRADE_BRANCH';
  if (
    values.workPlacement &&
    values.workPlacement !== 'HQ_GROUP' &&
    !values.legalEntityId &&
    !(tradeBranch && values.retailBranchId)
  ) {
    errors.legalEntityId = 'Select GST company for this employee';
  }
  if (tradeBranch && !values.retailBranchId) {
    errors.retailBranchId = 'Retail outlet is required for branch staff';
  }
  if (values.roleCode === 'MFG_BRANCH_MANAGER' && !values.retailBranchId) {
    errors.retailBranchId = 'Branch manager must be linked to a retail outlet';
  }
  const nameErr = required(values.fullName, 'Full name is required');
  if (nameErr) errors.fullName = nameErr;
  const phoneErr = optionalPhone(values.mobile);
  if (phoneErr) errors.mobile = phoneErr;
  const emailErr = optionalEmail(values.email);
  if (emailErr) errors.email = emailErr;
  const panErr = optionalPan(values.panNo);
  if (panErr) errors.panNo = panErr;
  const emergencyPhoneErr = optionalPhone(values.emergencyMobile);
  if (emergencyPhoneErr) errors.emergencyMobile = emergencyPhoneErr;
  return errors;
}

function optStr(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

function optDate(value: string): string | undefined {
  return value.trim() ? value.trim() : undefined;
}

/** Outlet branch manager duty must use branch manager app role (not warehouse / plant roles). */
export function resolveEmployeeLoginRoleCode(values: EmployeeFormValues): string | undefined {
  if (values.workPlacement === 'TRADE_BRANCH') {
    if (values.retailBranchStaffRole === 'MANAGER') return 'MFG_BRANCH_MANAGER';
    if (values.retailBranchStaffRole === 'SALES') return 'MFG_EMPLOYEE';
    if (values.retailBranchStaffRole === 'ASSISTANT') return 'MFG_BRANCH_ATTENDANCE';
  }
  const code = values.roleCode.trim();
  return code || undefined;
}

export function employeeFormToApiBody(values: EmployeeFormValues) {
  return {
    workPlacement: values.workPlacement || undefined,
    legalEntityId: values.legalEntityId || undefined,
    fullName: values.fullName.trim(),
    mobile: optStr(values.mobile),
    email: optStr(values.email),
    departmentId: values.departmentId || undefined,
    designationId: values.designationId || undefined,
    shiftId: values.shiftId || undefined,
    roleCode: resolveEmployeeLoginRoleCode(values),
    employeeType: values.employeeType,
    wageType: values.wageType,
    dailyWage: values.dailyWage ? Number(values.dailyWage) : undefined,
    monthlySalary: values.monthlySalary ? Number(values.monthlySalary) : undefined,
    salaryBasic: values.salaryBasic ? Number(values.salaryBasic) : undefined,
    salaryHra: values.salaryHra ? Number(values.salaryHra) : undefined,
    salaryTa: values.salaryTa ? Number(values.salaryTa) : undefined,
    salaryDa: values.salaryDa ? Number(values.salaryDa) : undefined,
    tdsRatePct: values.tdsRatePct ? Number(values.tdsRatePct) : undefined,
    incentiveEligible: values.incentiveEligible,
    incentivePaySeparately: values.incentivePaySeparately,
    isFieldStaff: values.isFieldStaff || values.employeeType === 'FIELD_SALES',
    workLocation: optStr(values.workLocation),
    territory: optStr(values.territory),
    address: optStr(values.address),
    noticePeriodDays: values.noticePeriodDays ? Number(values.noticePeriodDays) : undefined,
    agreementStartDate: optDate(values.agreementStartDate),
    agreementEndDate: optDate(values.agreementEndDate),
    pfEnabled: values.pfEnabled,
    esiEnabled: values.esiEnabled,
    bankName: optStr(values.bankName),
    bankAccountNo: optStr(values.bankAccountNo),
    bankIfsc: optStr(values.bankIfsc),
    panNo: optStr(values.panNo),
    aadhaarNo: optStr(values.aadhaarNo),
    emergencyContact: optStr(values.emergencyContact),
    emergencyMobile: optStr(values.emergencyMobile),
    joinedAt: optDate(values.joinedAt),
    enableLoginAccess:
      values.enableLoginAccess || Boolean(resolveEmployeeLoginRoleCode(values)),
    warehouseAssignments: values.warehouseId
      ? [
          {
            warehouseId: values.warehouseId,
            staffRole: values.warehouseStaffRole || 'KEEPER',
            isPrimary: true,
          },
        ]
      : undefined,
  };
}
