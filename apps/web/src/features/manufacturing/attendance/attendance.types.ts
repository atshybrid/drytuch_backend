export type AttendanceStatus =
  | 'PRESENT'
  | 'ABSENT'
  | 'HALF_DAY'
  | 'LEAVE'
  | 'HOLIDAY'
  | 'ON_DUTY';

export type AttendanceUiState = 'NOT_CHECKED_IN' | 'CHECKED_IN' | 'COMPLETED';

export type AttendanceEmployee = {
  id: string;
  fullName: string;
  employeeCode: string;
  userId?: string | null;
  shift?: { id: string; name: string; startTime?: string; endTime?: string } | null;
  departmentName?: string | null;
};

export type AttendanceRecord = {
  id: string;
  employeeId: string;
  workDate: string;
  status: AttendanceStatus | string;
  checkIn?: string | null;
  checkOut?: string | null;
  hoursWorked?: number | null;
  shift?: { id: string; name: string } | null;
  latitude?: number | null;
  longitude?: number | null;
  locationNote?: string | null;
  checkInPhotoUrl?: string | null;
  notes?: string | null;
  employee?: {
    id: string;
    fullName: string;
    employeeCode: string;
    isFieldStaff?: boolean;
  };
};

export type AttendanceFilters = {
  from: string;
  to: string;
  employeeId?: string;
  status?: string;
  search?: string;
};

export const ATTENDANCE_STATUS_OPTIONS = [
  'PRESENT',
  'ABSENT',
  'HALF_DAY',
  'LEAVE',
  'HOLIDAY',
  'ON_DUTY',
] as const;
