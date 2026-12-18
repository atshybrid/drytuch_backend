export type LeaveRequestStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';

export type LeaveBalanceView = {
  balanceId: string;
  typeId: string;
  name: string;
  code: string;
  allotted: number;
  used: number;
  remaining: number;
  pendingDays: number;
  isLop: boolean;
};

export type LeaveTypeOption = {
  id: string;
  name: string;
  code: string;
  isLop: boolean;
};

export type LeaveRequestView = {
  id: string;
  typeId: string;
  typeName: string;
  typeCode: string;
  status: LeaveRequestStatus;
  fromDate: string;
  toDate: string;
  days: number;
  reason?: string | null;
};

export type LeaveScreenData = {
  employeeLabel: string;
  balances: LeaveBalanceView[];
  types: LeaveTypeOption[];
  requests: LeaveRequestView[];
};

export type LeaveFilter = 'all' | LeaveRequestStatus;

export type ApplyLeaveInput = {
  leaveTypeId: string;
  fromDate: string;
  toDate: string;
  days: number;
  reason: string;
};
