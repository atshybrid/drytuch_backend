import type { BranchTabParamList } from '../navigation/types';
import type { MfgIconName } from '../components/mfg-icons';

export type BranchNavProfile = 'owner' | 'manager' | 'biller' | 'staff' | 'hr_admin';

export type BranchTabMeta = {
  id: keyof BranchTabParamList;
  label: string;
  icon: MfgIconName;
};

const OWNER_TABS: BranchTabMeta[] = [
  { id: 'BranchHome', label: 'Inbox', icon: 'inbox' },
  { id: 'BranchStock', label: 'Reports', icon: 'chart' },
  { id: 'BranchFinance', label: 'Plant', icon: 'cube' },
  { id: 'BranchMore', label: 'More', icon: 'more' },
];

const MANAGER_TABS: BranchTabMeta[] = [
  { id: 'BranchHome', label: 'Dashboard', icon: 'chart' },
  { id: 'BranchStock', label: 'Stock', icon: 'cube' },
  { id: 'BranchFinance', label: 'Cash', icon: 'wallet' },
  { id: 'BranchMore', label: 'More', icon: 'more' },
];

const BILLER_TABS: BranchTabMeta[] = [
  { id: 'BranchHome', label: 'Dashboard', icon: 'home' },
  { id: 'BranchAttendance', label: 'Attendance', icon: 'person' },
  { id: 'BranchMore', label: 'More', icon: 'more' },
];

const HR_ADMIN_TABS: BranchTabMeta[] = [
  { id: 'BranchHome', label: 'Home', icon: 'home' },
  { id: 'BranchAttendance', label: 'Attend', icon: 'person' },
  { id: 'BranchFinance', label: 'Payroll', icon: 'wallet' },
  { id: 'BranchMore', label: 'More', icon: 'more' },
];

const HR_LOGIN_ROLE_CODES = new Set(['MFG_HR_MANAGER']);

export function getBranchNavProfile(
  permissions: string[],
  deskRole?: string | null,
  roleCodes?: string[],
): BranchNavProfile {
  const isOwner =
    permissions.includes('manufacture.manage') || permissions.includes('*');
  if (isOwner) return 'owner';

  /** HR shell before branch manager — MFG_HR_MANAGER also has branch.manage in DB for staff approvals. */
  const isHrAdmin =
    permissions.includes('manufacture.hrm.manage') ||
    (roleCodes ?? []).some((c) => HR_LOGIN_ROLE_CODES.has(c));
  if (isHrAdmin) return 'hr_admin';

  const isManager =
    permissions.includes('manufacture.branch.manage') ||
    permissions.includes('*');
  if (isManager) return 'manager';

  const hasHrRead = permissions.includes('manufacture.hrm.read');
  if (hasHrRead) return 'hr_admin';

  const role = (deskRole ?? '').toUpperCase();
  if (role === 'MANAGER') return 'manager';

  const canSales =
    permissions.includes('manufacture.branch.sales') ||
    permissions.includes('manufacture.sales.create');
  if (canSales || role === 'SALES') return 'biller';

  return 'staff';
}

export function getBranchTabOrder(profile: BranchNavProfile): BranchTabMeta[] {
  if (profile === 'biller') return BILLER_TABS;
  if (profile === 'owner') return OWNER_TABS;
  if (profile === 'hr_admin') return HR_ADMIN_TABS;
  return MANAGER_TABS;
}
