export type EmployeeShift = {
  id: string;
  code?: string;
  name: string;
  startTime?: string;
  endTime?: string;
};

export type Employee = {
  id: string;
  employeeCode: string;
  fullName: string;
  mobile?: string | null;
  email?: string | null;
  departmentName?: string | null;
  designationName?: string | null;
  shift?: EmployeeShift | null;
  employeeType?: string | null;
  wageType?: string | null;
  monthlySalary?: number | null;
  dailyWage?: number | null;
  isActive: boolean;
  isFieldStaff?: boolean;
  joinedAt?: string | null;
  roleCode?: string | null;
  workPlacement?: string | null;
  legalEntityId?: string | null;
  legalEntityName?: string | null;
  primaryRetailBranch?: {
    id: string;
    code: string;
    name: string;
    city?: string | null;
    state?: string | null;
    locationNote?: string | null;
  } | null;
  workLocation?: string | null;
  territory?: string | null;
  address?: string | null;
  panNo?: string | null;
  emergencyContact?: string | null;
  emergencyMobile?: string | null;
  facePhotoUrl?: string | null;
  faceEnrollmentStatus?: 'ACTIVE' | 'PENDING' | null;
  pendingFaceEnrollmentId?: string | null;
};

export type EmployeeFilters = {
  search?: string;
  status?: 'all' | 'active' | 'inactive';
  department?: string;
  legalEntityId?: string;
  workPlacement?: string;
  retailBranchId?: string;
  workforceScope?: '' | 'branch' | 'company';
};
