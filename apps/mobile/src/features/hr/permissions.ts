import type { HrPerms } from './types';
import { hrAdminMode } from './hrRules';
import { getUserPermissions, mfgCan, mfgIsManufacturingOwner } from '../../lib/branch-permissions';
import { getBranchNavProfile } from '../../lib/branch-tab-config';
import type { AuthenticatedUser } from '@gumasta/types';

export function permissionsToHrPerms(permissions: string[]): HrPerms {
  return {
    read: mfgCan('manufacture.hrm.read', permissions),
    manage: mfgCan('manufacture.hrm.manage', permissions),
    attendanceSelf: mfgCan('manufacture.hrm.attendance.self', permissions),
    attendanceApprove: mfgCan('manufacture.hrm.attendance.approve', permissions),
    leaveSelf: mfgCan('manufacture.hrm.leave.self', permissions),
    branchManage: mfgCan('manufacture.branch.manage', permissions),
    mfgManage: mfgIsManufacturingOwner(permissions),
  };
}

export function getHrAdminShellMode(user: AuthenticatedUser | null): 'none' | 'readonly' | 'edit' {
  const perms = permissionsToHrPerms(getUserPermissions(user));
  if (mfgIsManufacturingOwner(getUserPermissions(user))) return 'none';
  return hrAdminMode({ manage: perms.manage, mfgManage: perms.mfgManage, read: perms.read });
}

export function isHrAdminDeskUser(user: AuthenticatedUser | null): boolean {
  return getHrAdminShellMode(user) !== 'none';
}

/** True when bottom tabs show the HR admin shell (not branch manager desk). */
export function isHrAdminNavUser(user: AuthenticatedUser | null, deskRole?: string | null): boolean {
  if (!user) return false;
  const permissions = getUserPermissions(user);
  const roleCodes = (user.roles ?? []).map((r) => r.code);
  return getBranchNavProfile(permissions, deskRole, roleCodes) === 'hr_admin';
}
