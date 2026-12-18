export type RowId =
  | 'attendance'
  | 'team'
  | 'fleet'
  | 'reports'
  | 'lowStock'
  | 'leave'
  | 'teamLeave'
  | 'salary'
  | 'profile'
  | 'printer'
  | 'sales'
  | 'saleReturns'
  | 'expenses'
  | 'fieldVisits'
  | 'faceEnroll'
  | 'gumasta'
  | 'ownerSales'
  | 'ownerExpenses'
  | 'ownerStock'
  | 'ownerIcPo';

export type MoreRow = {
  id: RowId;
  title: string;
  subtitle: string;
  badge?: number | 'dot';
};

export type MoreGroup = { title: string; rows: MoreRow[] };

export type Attention = {
  id: 'approvals' | 'lowStock' | 'odometer' | 'documents';
  label: string;
  count: number;
  target: RowId;
};

export type MoreRole = 'owner' | 'manager' | 'biller' | 'staff';

export type MoreData = {
  user: {
    name: string;
    role: string;
    branchLabel: string;
    city: string;
    onDutySince?: string;
  };
  today: { present: string; billsToday: number; cashIn: number };
  attention: Attention[];
  groups: MoreGroup[];
  appVersion: string;
};
