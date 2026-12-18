import { AuthenticatedUser } from '@gumasta/types';
import { getBranchNavProfile } from './branch-tab-config';

export function getUserPermissions(user: AuthenticatedUser | null): string[] {
  return user?.permissions ?? [];
}

export function mfgCan(permission: string, permissions: string[]): boolean {
  if (permissions.includes(permission)) return true;
  if (permissions.includes('manufacture.manage')) return true;
  return false;
}

export function mfgCanBranchSales(permissions: string[]) {
  return (
    mfgCan('manufacture.branch.sales', permissions) ||
    mfgCan('manufacture.branch.manage', permissions) ||
    mfgCan('manufacture.sales.read', permissions) ||
    mfgCan('manufacture.sales.create', permissions)
  );
}

export function mfgCanBranchStock(permissions: string[]) {
  return (
    mfgCan('manufacture.branch.stock_request', permissions) ||
    mfgCan('manufacture.inventory.stock.read', permissions) ||
    mfgCan('manufacture.read', permissions)
  );
}

export function mfgCanBranchFinance(permissions: string[]) {
  return (
    mfgCan('manufacture.ledger', permissions) ||
    mfgCan('manufacture.branch.manage', permissions) ||
    mfgCan('manufacture.expense.read', permissions) ||
    mfgCan('manufacture.expense.manage', permissions) ||
    mfgCan('manufacture.reports', permissions)
  );
}

export function mfgCanApprovePayments(permissions: string[]) {
  return (
    mfgCan('manufacture.sales.collect.approve', permissions) ||
    mfgCan('manufacture.manage', permissions)
  );
}

export function mfgCanApproveCashDeposits(permissions: string[]) {
  return (
    mfgCan('manufacture.ledger', permissions) ||
    mfgCan('manufacture.manage', permissions)
  );
}

export function mfgCanBranchTeam(permissions: string[]) {
  return (
    mfgCan('manufacture.branch.manage', permissions) ||
    mfgCan('manufacture.hrm.read', permissions) ||
    mfgCan('manufacture.hrm.manage', permissions)
  );
}

export function mfgCanBranchAttendance(permissions: string[]) {
  return (
    mfgCan('manufacture.hrm.attendance.self', permissions) ||
    mfgCan('manufacture.hrm.read', permissions) ||
    mfgCan('manufacture.hrm.manage', permissions) ||
    mfgCanBranchTeam(permissions)
  );
}

export function mfgCanLeaveSelf(permissions: string[]) {
  return (
    mfgCan('manufacture.hrm.leave.self', permissions) ||
    mfgCan('manufacture.hrm.manage', permissions)
  );
}

/** Leave approval on mobile — HR and branch managers (API allows branch.manage with retailBranchId). */
export function mfgCanLeaveApprove(permissions: string[]) {
  return (
    mfgCan('manufacture.hrm.manage', permissions) ||
    mfgCan('manufacture.branch.manage', permissions)
  );
}

export function mfgCanBranchExpenses(permissions: string[]) {
  return (
    mfgCan('manufacture.expense.manage', permissions) ||
    mfgCan('manufacture.expense.read', permissions) ||
    mfgCan('manufacture.branch.manage', permissions)
  );
}

/** Company owner / tenant admin — mobile owner desk (inbox, reports, plant; not primary billing). */
export function mfgIsManufacturingOwner(permissions: string[]) {
  return mfgCan('manufacture.manage', permissions);
}

/** Branch manager desk — counter optional, can approve handovers */
export function mfgIsBranchManager(permissions: string[]) {
  return mfgCan('manufacture.branch.manage', permissions);
}

/** Alias used by More menu adapter. */
export function mfgCanBranchManage(permissions: string[]) {
  return mfgIsBranchManager(permissions);
}

/** Enroll or re-enroll another employee’s face (branch manager / HR). */
export function mfgCanManageFaceEnrollment(permissions: string[]) {
  return (
    mfgCan('manufacture.manage', permissions) ||
    mfgCan('manufacture.hrm.manage', permissions) ||
    mfgCan('manufacture.branch.manage', permissions)
  );
}

/** Approve pending face enrollments — manufacturing web admin / HR only (not branch manager mobile). */
export function mfgCanReviewFaceEnrollment(permissions: string[]) {
  return (
    mfgCan('manufacture.hrm.manage', permissions) ||
    mfgCan('manufacture.manage', permissions)
  );
}

/** Counter biller — sales duty without branch manage */
export function mfgIsBillerDesk(permissions: string[]) {
  return mfgCanBranchSales(permissions) && !mfgIsBranchManager(permissions);
}

/** Field rep — company warehouse desk, no retail outlet */
export function mfgIsFieldDesk(permissions: string[]) {
  return mfgCan('manufacture.field.desk', permissions);
}

const FIELD_LOGIN_ROLE_CODES = new Set(['MFG_SALES_EXEC', 'MFG_FIELD_REP', 'MFG_MARKETING_EXEC']);
const AUDITOR_LOGIN_ROLE_CODES = new Set(['MFG_BRANCH_AUDITOR']);
const DEPOT_DESK_ROLE_CODES = new Set(['MFG_TRADE_DEPOT_STOCK_ADMIN', 'MFG_UNIT_TS']);

export function mfgIsTradeDepotDesk(permissions: string[]) {
  return (
    mfgCan('manufacture.warehouse.transfer', permissions) &&
    mfgCan('manufacture.warehouse.read', permissions) &&
    !mfgCan('manufacture.branch.manage', permissions) &&
    !mfgCan('manufacture.field.desk', permissions)
  );
}

export function mfgIsTradeDepotDeskUser(user: AuthenticatedUser | null, permissions: string[]) {
  if ((user?.roles ?? []).some((r) => DEPOT_DESK_ROLE_CODES.has(r.code))) return true;
  return mfgIsTradeDepotDesk(permissions);
}

/** JWT role codes when permission seed on tenant is stale (HR already set MFG_SALES_EXEC etc.). */
export function mfgIsFieldDeskUser(user: AuthenticatedUser | null, permissions: string[]) {
  if (mfgIsFieldDesk(permissions)) return true;
  return (user?.roles ?? []).some((r) => FIELD_LOGIN_ROLE_CODES.has(r.code));
}

export function mfgIsBranchAuditorUser(user: AuthenticatedUser | null, permissions: string[]) {
  if (mfgIsBranchAuditor(permissions)) return true;
  return (user?.roles ?? []).some((r) => AUDITOR_LOGIN_ROLE_CODES.has(r.code));
}

/** Travelling branch stock auditor — not retail counter */
export function mfgIsBranchAuditor(permissions: string[]) {
  return mfgCan('manufacture.branch.audit', permissions);
}

/** Retail counter staff — sales reports & bill lists should only include their own bills */
export function mfgBillerSalesMineOnly(permissions: string[], deskRole?: string | null) {
  if (mfgIsBranchManager(permissions)) return false;
  return getBranchNavProfile(permissions, deskRole) === 'biller';
}

export function mfgCanApproveExpenseAtStage(permissions: string[], stage?: string | null) {
  if (!stage) return false;
  const s = stage;
  if (s === 'PENDING_MANAGER') {
    return mfgIsBranchManager(permissions) || mfgCan('manufacture.manage', permissions);
  }
  if (s === 'PENDING_ACCOUNTS') {
    return mfgCan('manufacture.expense.approve', permissions) || mfgCan('manufacture.manage', permissions);
  }
  if (s === 'PENDING_OWNER') {
    return (
      mfgCan('manufacture.manage', permissions) ||
      mfgCan('manufacture.expense.approve', permissions)
    );
  }
  return false;
}

export function mfgCanSubmitPersonalExpense(permissions: string[]) {
  return mfgCan('manufacture.expense.manage', permissions) || mfgIsBranchManager(permissions);
}
