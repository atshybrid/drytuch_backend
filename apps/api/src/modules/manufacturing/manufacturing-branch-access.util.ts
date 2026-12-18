/** HQ roles that can approve staff / expenses — not branch counter sales. */
const HQ_ADMIN_PERMS = new Set([
  'manufacture.manage',
  'manufacture.hrm.manage',
  'manufacture.expense.manage',
  'manufacture.expense.approve',
]);

const BRANCH_SALES_PERMS = new Set(['manufacture.branch.sales', 'manufacture.branch.manage']);

/** Same as supply-bill POST: HQ/global sales permission; allowed at branch only when user is active branch staff. */
const RETAIL_STAFF_SALES_CREATE = new Set(['manufacture.sales.create']);

const BRANCH_MANAGE_PERMS = new Set(['manufacture.branch.manage', 'manufacture.manage']);

const BRANCH_STOCK_REQUEST_PERMS = new Set([
  'manufacture.branch.stock_request',
  'manufacture.branch.manage',
  'manufacture.manage',
]);

export function hasAnyPermission(permissions: string[] | undefined, codes: Set<string>) {
  if (!permissions?.length) return false;
  return permissions.some((p) => codes.has(p));
}

export function canManageBranch(permissions?: string[]) {
  return hasAnyPermission(permissions, BRANCH_MANAGE_PERMS);
}

export function canApproveBranchStaff(permissions?: string[]) {
  return hasAnyPermission(permissions, HQ_ADMIN_PERMS);
}

/**
 * Branch counter sales: active branch staff only — company/HQ users cannot bill at branches.
 * Staff may have `manufacture.sales.create` (biller role) or branch-scoped sales perms.
 */
export function canSellAtBranch(permissions?: string[], isBranchStaff?: boolean) {
  if (!isBranchStaff) return false;
  return (
    hasAnyPermission(permissions, BRANCH_SALES_PERMS) ||
    hasAnyPermission(permissions, RETAIL_STAFF_SALES_CREATE)
  );
}

export function canRequestBranchStock(permissions?: string[], isBranchStaff?: boolean) {
  if (!isBranchStaff && !hasAnyPermission(permissions, new Set(['manufacture.manage']))) {
    return false;
  }
  return hasAnyPermission(permissions, BRANCH_STOCK_REQUEST_PERMS);
}

export function requiresStaffApproval(permissions?: string[]) {
  return !canApproveBranchStaff(permissions);
}

/** Outlet manager assigning staff to their own branch — skip HQ approval queue. */
export function branchManagerMaySelfAssignStaff(permissions?: string[]) {
  return canManageBranch(permissions) && !canApproveBranchStaff(permissions);
}
