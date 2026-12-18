import { getMfgPermissions, mfgCan, mfgCanManageHrm } from '@/lib/mfg-permissions';

/** Branch counter / daily ops (sales, stock request, expenses). */
export function mfgCanBranchOps(permissions = getMfgPermissions()) {
  return (
    mfgCan('manufacture.branch.sales', permissions) ||
    mfgCan('manufacture.branch.stock_request', permissions) ||
    mfgCan('manufacture.branch.manage', permissions)
  );
}

/** Branch settings, team assign, logo/GST profile. */
export function mfgCanBranchManage(permissions = getMfgPermissions()) {
  return (
    mfgCan('manufacture.branch.manage', permissions) ||
    mfgCan('manufacture.manage', permissions)
  );
}

/** Company HQ — incentives, GST filing, transfer planner, network reports. */
export function mfgCanBranchHq(permissions = getMfgPermissions()) {
  return mfgCan('manufacture.manage', permissions);
}

export function mfgCanBranchTeam(permissions = getMfgPermissions()) {
  return mfgCanBranchManage(permissions) || mfgCanManageHrm(permissions);
}

/** Branch-only desk user — no company HQ (manufacture.manage). */
export function isMfgBranchDeskOnly(permissions = getMfgPermissions()) {
  if (mfgCanBranchHq(permissions)) return false;
  return mfgCanBranchOps(permissions) || mfgCanBranchManage(permissions);
}

export function branchDeskHomePath() {
  return '/branch-manager';
}

export function branchDeskBackPath() {
  return '/branch-manager';
}

/** Paths allowed for branch-desk users (no full ERP sidebar). */
export function isBranchDeskAllowedPath(pathname: string) {
  if (pathname.startsWith('/branch-manager')) return true;
  const loginPath = pathname.replace(/\/+$/, '') || '/';
  if (loginPath === '/manufacturing/login' || loginPath === '/m/manufacturing/login') return true;
  return /^\/manufacturing\/branches\/[0-9a-f-]{36}(\/|$)/i.test(pathname);
}
