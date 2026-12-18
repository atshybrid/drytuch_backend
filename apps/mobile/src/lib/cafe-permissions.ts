import type { AuthenticatedUser } from '@gumasta/types';
import {
  canAccess,
  getCafePermissions,
  getCafeRoleCodes,
  getPrimaryCafeRole,
} from './cafe-role-access';

export { getCafePermissions, getCafeRoleCodes, getPrimaryCafeRole, canAccess } from './cafe-role-access';

export function cafeIsOwner(user: AuthenticatedUser | null): boolean {
  return getPrimaryCafeRole(user) === 'TENANT_ADMIN';
}

/** Cafe shift manager role only — not permission-inferred. */
export function cafeIsShiftManager(user: AuthenticatedUser | null): boolean {
  return getPrimaryCafeRole(user) === 'CAFE_MANAGER';
}

export function cafeCanBilling(user: AuthenticatedUser | null): boolean {
  return canAccess(user, 'pos.billing');
}

export function cafeCanViewBillTab(user: AuthenticatedUser | null): boolean {
  return canAccess(user, 'tab.bill');
}

/** Bottom nav Bill tab — owners use Desk; billers bill from Desk (+ hidden POS route). */
export function cafeCanShowBillTab(user: AuthenticatedUser | null): boolean {
  const role = getPrimaryCafeRole(user);
  if (role === 'TENANT_ADMIN' || role === 'CAFE_COUNTER') return false;
  return canAccess(user, 'tab.bill');
}

/** POS screen registered off tab bar (biller opens from Desk). */
export function cafeCanUseHiddenPosTab(user: AuthenticatedUser | null): boolean {
  return getPrimaryCafeRole(user) === 'CAFE_COUNTER' && cafeCanBilling(user);
}

export function cafeCanKitchenBoard(user: AuthenticatedUser | null): boolean {
  return canAccess(user, 'route.CafeKitchen');
}

export function cafeCanMorningReport(user: AuthenticatedUser | null): boolean {
  return canAccess(user, 'route.CafeMorning');
}

export function cafeCanTeam(user: AuthenticatedUser | null): boolean {
  return canAccess(user, 'route.CafeTeam');
}

export function cafeCanBankTreasury(user: AuthenticatedUser | null): boolean {
  return canAccess(user, 'cash.bank');
}

export function cafeCanBranchSales(user: AuthenticatedUser | null): boolean {
  return canAccess(user, 'route.CafeBills');
}

export function cafeCanAttendanceOps(user: AuthenticatedUser | null): boolean {
  return canAccess(user, 'route.CafeStaffAttendance');
}

/** Face check-in / check-out for own shift (counter + manager on roster). */
export function cafeCanSelfAttendance(user: AuthenticatedUser | null): boolean {
  return canAccess(user, 'route.CafeSelfAttendance');
}

/** Cafe owner / admin (`cafe.manage`) — face enroll approvals (not shift manager). */
export function cafeCanReviewFaceEnrollment(user: AuthenticatedUser | null): boolean {
  if (!user) return false;
  if (cafeIsOwner(user)) return true;
  return getCafePermissions(user).includes('cafe.manage');
}

export function cafeCanPayrollOps(user: AuthenticatedUser | null): boolean {
  return canAccess(user, 'route.CafePayroll');
}

export function cafeCanEmployeeRosterOps(user: AuthenticatedUser | null): boolean {
  return canAccess(user, 'route.CafeStaffEmployees');
}

export function cafeCanRawLog(user: AuthenticatedUser | null): boolean {
  return canAccess(user, 'route.CafeRaw');
}

export function cafeCanManageBrand(user: AuthenticatedUser | null): boolean {
  return canAccess(user, 'route.CafeBusinessSettings');
}

export function cafeCanMenuCatalogAdmin(user: AuthenticatedUser | null): boolean {
  return canAccess(user, 'menu.catalog.admin');
}

export function cafeCanMenuBrowse(user: AuthenticatedUser | null): boolean {
  return canAccess(user, 'route.CafeMenuAdmin');
}

export function cafeCanMenuItemCreate(user: AuthenticatedUser | null): boolean {
  return canAccess(user, 'menu.item.create');
}

export function cafeCanPasses(user: AuthenticatedUser | null): boolean {
  return canAccess(user, 'route.CafePassSale') || canAccess(user, 'route.CafePassesList');
}

export function cafeCanStaff(user: AuthenticatedUser | null): boolean {
  return canAccess(user, 'route.CafeStaff');
}

export function cafeCanPurchaseRead(user: AuthenticatedUser | null): boolean {
  return canAccess(user, 'route.CafePurchasesHub');
}

export function cafeCanPurchaseCreate(user: AuthenticatedUser | null): boolean {
  return canAccess(user, 'route.CafePurchaseOrderForm');
}

export function cafeCanPurchaseApprove(user: AuthenticatedUser | null): boolean {
  const role = getPrimaryCafeRole(user);
  if (role !== 'TENANT_ADMIN' && role !== 'CAFE_MANAGER') return false;
  return getCafePermissions(user).includes('cafe.purchase.approve');
}

export function cafeCanPurchaseReceive(user: AuthenticatedUser | null): boolean {
  const role = getPrimaryCafeRole(user);
  if (role !== 'TENANT_ADMIN' && role !== 'CAFE_MANAGER') return false;
  return getCafePermissions(user).includes('cafe.purchase.receive');
}

export function cafeCanCashRead(user: AuthenticatedUser | null): boolean {
  return canAccess(user, 'route.CafeFinanceHub');
}

export function cafeCanCashManage(user: AuthenticatedUser | null): boolean {
  const role = getPrimaryCafeRole(user);
  if (role !== 'TENANT_ADMIN' && role !== 'CAFE_MANAGER') return false;
  return getCafePermissions(user).includes('cafe.cash.manage');
}

export function cafeCanCashApprove(user: AuthenticatedUser | null): boolean {
  return canAccess(user, 'cash.approve');
}

export function cafeCanExpenseRead(user: AuthenticatedUser | null): boolean {
  return canAccess(user, 'route.CafeExpenses');
}

export function cafeCanExpenseManage(user: AuthenticatedUser | null): boolean {
  const role = getPrimaryCafeRole(user);
  if (role !== 'TENANT_ADMIN' && role !== 'CAFE_MANAGER') return false;
  return getCafePermissions(user).includes('cafe.expense.manage');
}

export function cafeCanExpenseApprove(user: AuthenticatedUser | null): boolean {
  const role = getPrimaryCafeRole(user);
  if (role !== 'TENANT_ADMIN' && role !== 'CAFE_MANAGER') return false;
  return getCafePermissions(user).includes('cafe.expense.approve');
}

export function cafeRoleLabel(user: AuthenticatedUser | null): string {
  const role = getPrimaryCafeRole(user);
  if (role === 'TENANT_ADMIN') return 'Owner';
  if (role === 'CAFE_MANAGER') return 'Manager';
  if (role === 'CAFE_COUNTER') return 'Counter';
  if (role === 'CAFE_KITCHEN') return 'Kitchen';
  return 'Staff';
}

export function cafeHasManagerDesk(user: AuthenticatedUser | null): boolean {
  return canAccess(user, 'desk.manager');
}

export function cafeCanOperateCounterCash(user: AuthenticatedUser | null): boolean {
  const role = getPrimaryCafeRole(user);
  if (role === 'TENANT_ADMIN') return false;
  if (role === 'CAFE_COUNTER' || role === 'CAFE_MANAGER') {
    return getCafePermissions(user).some((p) =>
      ['cafe.cash.shift', 'cafe.cash.manage', 'cafe.cash.read'].includes(p),
    );
  }
  return false;
}

export function cafeCanApproveCounterCash(user: AuthenticatedUser | null): boolean {
  return canAccess(user, 'cash.approve');
}

export function cafeCanViewCounterLedger(user: AuthenticatedUser | null): boolean {
  const role = getPrimaryCafeRole(user);
  if (role === 'TENANT_ADMIN') return canAccess(user, 'route.CafeFinanceHub');
  if (role === 'CAFE_MANAGER') return canAccess(user, 'route.CafeFinanceHub');
  return false;
}

export function cafeCanViewOfficeCashLedger(user: AuthenticatedUser | null): boolean {
  return cafeCanViewCounterLedger(user);
}

export function cafeShowsPersonalCounterShiftCard(user: AuthenticatedUser | null): boolean {
  if (getPrimaryCafeRole(user) === 'TENANT_ADMIN') return false;
  return cafeCanOperateCounterCash(user);
}

export function cafeCanShowDeskTab(user: AuthenticatedUser | null): boolean {
  return canAccess(user, 'tab.desk');
}

export function cafeCanShowKitchenTab(user: AuthenticatedUser | null): boolean {
  return canAccess(user, 'tab.kitchen');
}

export function cafeCanShowRawTab(user: AuthenticatedUser | null): boolean {
  return canAccess(user, 'tab.raw');
}

export function cafeHasMoreMenu(user: AuthenticatedUser | null): boolean {
  return canAccess(user, 'more.menu');
}
