import type { WorkPlacement } from './employee-placement';

export type EmployeeFormValues = {
  workPlacement: WorkPlacement | '';
  legalEntityId: string;
  fullName: string;
  mobile: string;
  email: string;
  departmentId: string;
  designationId: string;
  shiftId: string;
  roleCode: string;
  employeeType: string;
  wageType: string;
  dailyWage: string;
  monthlySalary: string;
  salaryBasic: string;
  salaryHra: string;
  salaryTa: string;
  salaryDa: string;
  tdsRatePct: string;
  incentiveEligible: boolean;
  incentivePaySeparately: boolean;
  isFieldStaff: boolean;
  workLocation: string;
  territory: string;
  address: string;
  noticePeriodDays: string;
  agreementStartDate: string;
  agreementEndDate: string;
  pfEnabled: boolean;
  esiEnabled: boolean;
  bankName: string;
  bankAccountNo: string;
  bankIfsc: string;
  panNo: string;
  aadhaarNo: string;
  emergencyContact: string;
  emergencyMobile: string;
  joinedAt: string;
  enableLoginAccess: boolean;
  warehouseId: string;
  warehouseStaffRole: string;
  /** Retail counter outlet — branch manager / sales desk */
  retailBranchId: string;
  retailBranchStaffRole: string;
};

export const RETAIL_BRANCH_STAFF_ROLES = [
  { value: 'MANAGER', label: 'Branch manager' },
  { value: 'SALES', label: 'Sales / biller (counter)' },
  { value: 'ASSISTANT', label: 'Assistant' },
] as const;

export const WAREHOUSE_STAFF_ROLES = [
  { value: 'KEEPER', label: 'Store keeper' },
  { value: 'SUPERVISOR', label: 'Warehouse supervisor' },
  { value: 'RECEIVER', label: 'GRN / receive' },
  { value: 'DISPATCHER', label: 'Dispatch' },
] as const;

export const EMPLOYEE_TYPES = [
  { value: 'PERMANENT', label: 'Permanent' },
  { value: 'CONTRACT', label: 'Contract' },
  { value: 'DAILY_WAGE', label: 'Daily wage' },
  { value: 'INTERN', label: 'Intern' },
  { value: 'FIELD_SALES', label: 'Field / marketing' },
  { value: 'OUTSOURCED', label: 'Outsourced' },
] as const;

export const WAGE_TYPES = [
  { value: 'MONTHLY', label: 'Monthly salary' },
  { value: 'DAILY', label: 'Daily wage' },
  { value: 'HOURLY', label: 'Hourly' },
] as const;
