import type { AuthenticatedUser } from '@gumasta/types';
import type { CafeStackParamList } from '../navigation/types';

export function getCafeRoleCodes(user: AuthenticatedUser | null): string[] {
  return (user?.roles ?? []).map((r) => (typeof r === 'string' ? r : r.code));
}

export function getCafePermissions(user: AuthenticatedUser | null): string[] {
  return user?.permissions ?? [];
}

/** Authoritative cafe roles — do not add others. */
export const CAFE_ROLES = ['TENANT_ADMIN', 'CAFE_MANAGER', 'CAFE_COUNTER', 'CAFE_KITCHEN'] as const;
export type CafeRole = (typeof CAFE_ROLES)[number];

export type CafeCapability =
  | 'tab.desk'
  | 'tab.bill'
  | 'tab.kitchen'
  | 'tab.raw'
  | 'pos.billing'
  | 'desk.owner'
  | 'desk.manager'
  | 'desk.biller'
  | 'desk.kitchen'
  | 'desk.token_queue'
  | 'more.menu'
  | 'route.CafeMenuAdmin'
  | 'route.CafeMenuItemForm'
  | 'route.CafeMenuCategoryForm'
  | 'route.CafeInventoryAdmin'
  | 'route.CafeInventoryMaterialDetail'
  | 'route.CafeInventoryMaterialForm'
  | 'route.CafeInventoryMovements'
  | 'route.CafeKitchen'
  | 'route.CafeRaw'
  | 'route.CafePurchasesHub'
  | 'route.CafePurchaseOrders'
  | 'route.CafePurchaseOrderDetail'
  | 'route.CafePurchaseOrderForm'
  | 'route.CafeSuppliers'
  | 'route.CafeSupplierForm'
  | 'route.CafeBills'
  | 'route.CafeBillDetail'
  | 'route.CafePassesList'
  | 'route.CafePassSale'
  | 'route.CafePassDetail'
  | 'route.CafePassCheckout'
  | 'route.CafePassCreated'
  | 'route.CafePassSearch'
  | 'route.CafePassQr'
  | 'route.CafePassVerify'
  | 'route.CafePassPlans'
  | 'route.CafePassPlanForm'
  | 'route.CafeCustomers'
  | 'route.CafeCustomerDetail'
  | 'route.CafeStaff'
  | 'route.CafeStaffEmployees'
  | 'route.CafeStaffEmployeeForm'
  | 'route.CafeStaffAttendance'
  | 'route.CafeSelfAttendance'
  | 'route.CafePayroll'
  | 'route.CafePayrollRunDetail'
  | 'route.CafeTeam'
  | 'route.CafeFinanceHub'
  | 'route.CafeCashHandover'
  | 'route.CafePriorShiftSettlement'
  | 'route.CafeBankDeposits'
  | 'route.CafeExpenses'
  | 'route.CafeExpenseDetail'
  | 'route.CafeFinanceApprovals'
  | 'route.CafeHandoverList'
  | 'route.CafeHandoverDetail'
  | 'route.CafeMorning'
  | 'route.CafeReportsHub'
  | 'route.CafeBusinessSettings'
  | 'route.CafeOperationsSettings'
  | 'route.PrinterSettings'
  | 'route.CafeAccount'
  | 'route.CafeMore'
  | 'route.CafeGlobalSearch'
  | 'route.CafeVoiceBilling'
  | 'route.CafeTokenQueue'
  | 'menu.catalog.admin'
  | 'menu.item.create'
  | 'cash.approve'
  | 'cash.bank';

type CapRule = {
  roles: readonly CafeRole[];
  anyPermission?: readonly string[];
  allPermissions?: readonly string[];
};

const CAP_INV: CapRule = {
  roles: ['TENANT_ADMIN', 'CAFE_MANAGER'],
  anyPermission: ['cafe.inventory', 'cafe.manage'],
};
const CAP_PURCHASE: CapRule = {
  roles: ['TENANT_ADMIN', 'CAFE_MANAGER'],
  anyPermission: [
    'cafe.purchase.read',
    'cafe.purchase.create',
    'cafe.purchase.approve',
    'cafe.purchase.receive',
  ],
};

const CAP: Record<CafeCapability, CapRule> = {
  'tab.desk': { roles: ['TENANT_ADMIN', 'CAFE_MANAGER', 'CAFE_COUNTER'] },
  'tab.bill': {
    roles: ['TENANT_ADMIN', 'CAFE_MANAGER', 'CAFE_COUNTER'],
    anyPermission: ['cafe.billing', 'cafe.read'],
  },
  'tab.kitchen': { roles: ['CAFE_KITCHEN'], anyPermission: ['cafe.read'] },
  'tab.raw': {
    roles: ['CAFE_KITCHEN'],
    anyPermission: ['cafe.inventory.consume', 'cafe.read'],
  },

  'pos.billing': { roles: ['CAFE_MANAGER', 'CAFE_COUNTER'], anyPermission: ['cafe.billing'] },
  'desk.owner': { roles: ['TENANT_ADMIN'] },
  'desk.manager': { roles: ['CAFE_MANAGER'] },
  'desk.biller': { roles: ['CAFE_COUNTER'] },
  'desk.kitchen': { roles: ['CAFE_KITCHEN'] },
  'desk.token_queue': {
    roles: ['TENANT_ADMIN', 'CAFE_MANAGER', 'CAFE_COUNTER'],
    anyPermission: ['cafe.billing', 'cafe.read'],
  },

  'more.menu': { roles: CAFE_ROLES },

  'route.CafeMenuAdmin': {
    roles: ['TENANT_ADMIN', 'CAFE_MANAGER'],
    anyPermission: ['cafe.manage'],
  },
  'route.CafeMenuItemForm': { roles: ['TENANT_ADMIN'], anyPermission: ['cafe.manage'] },
  'route.CafeMenuCategoryForm': { roles: ['TENANT_ADMIN'], anyPermission: ['cafe.manage'] },
  'menu.catalog.admin': { roles: ['TENANT_ADMIN'], anyPermission: ['cafe.manage'] },
  'menu.item.create': { roles: ['TENANT_ADMIN'], anyPermission: ['cafe.manage'] },

  'route.CafeInventoryAdmin': {
    roles: ['TENANT_ADMIN', 'CAFE_MANAGER'],
    anyPermission: ['cafe.inventory', 'cafe.manage'],
  },
  'route.CafeInventoryMaterialDetail': CAP_INV,
  'route.CafeInventoryMaterialForm': CAP_INV,
  'route.CafeInventoryMovements': CAP_INV,

  'route.CafeKitchen': {
    roles: ['TENANT_ADMIN', 'CAFE_MANAGER', 'CAFE_KITCHEN'],
    anyPermission: ['cafe.read'],
  },
  'route.CafeRaw': {
    roles: ['TENANT_ADMIN', 'CAFE_MANAGER', 'CAFE_KITCHEN'],
    anyPermission: ['cafe.inventory', 'cafe.inventory.consume', 'cafe.read'],
  },

  'route.CafePurchasesHub': CAP_PURCHASE,
  'route.CafePurchaseOrders': CAP_PURCHASE,
  'route.CafePurchaseOrderDetail': CAP_PURCHASE,
  'route.CafePurchaseOrderForm': {
    roles: ['TENANT_ADMIN', 'CAFE_MANAGER'],
    anyPermission: ['cafe.purchase.create', 'cafe.purchase.read'],
  },
  'route.CafeSuppliers': CAP_PURCHASE,
  'route.CafeSupplierForm': {
    roles: ['TENANT_ADMIN', 'CAFE_MANAGER'],
    anyPermission: ['cafe.purchase.create'],
  },

  'route.CafeBills': {
    roles: ['TENANT_ADMIN', 'CAFE_MANAGER'],
    anyPermission: ['cafe.read'],
  },
  'route.CafeBillDetail': {
    roles: ['TENANT_ADMIN', 'CAFE_MANAGER'],
    anyPermission: ['cafe.read'],
  },
  'route.CafePassesList': {
    roles: ['TENANT_ADMIN', 'CAFE_MANAGER', 'CAFE_COUNTER'],
    anyPermission: ['cafe.passes'],
  },
  'route.CafePassSale': {
    roles: ['TENANT_ADMIN', 'CAFE_MANAGER', 'CAFE_COUNTER'],
    anyPermission: ['cafe.passes'],
  },
  'route.CafePassDetail': {
    roles: ['TENANT_ADMIN', 'CAFE_MANAGER', 'CAFE_COUNTER'],
    anyPermission: ['cafe.passes'],
  },
  'route.CafePassCheckout': {
    roles: ['TENANT_ADMIN', 'CAFE_MANAGER', 'CAFE_COUNTER'],
    anyPermission: ['cafe.billing', 'cafe.passes'],
  },
  'route.CafePassCreated': {
    roles: ['TENANT_ADMIN', 'CAFE_MANAGER', 'CAFE_COUNTER'],
    anyPermission: ['cafe.passes'],
  },
  'route.CafePassSearch': {
    roles: ['TENANT_ADMIN', 'CAFE_MANAGER', 'CAFE_COUNTER'],
    anyPermission: ['cafe.passes'],
  },
  'route.CafePassQr': {
    roles: ['TENANT_ADMIN', 'CAFE_MANAGER', 'CAFE_COUNTER'],
    anyPermission: ['cafe.passes'],
  },
  'route.CafePassVerify': {
    roles: ['TENANT_ADMIN', 'CAFE_MANAGER', 'CAFE_COUNTER'],
    anyPermission: ['cafe.billing', 'cafe.passes'],
  },
  'route.CafePassPlans': {
    roles: ['TENANT_ADMIN'],
    anyPermission: ['cafe.passes'],
  },
  'route.CafePassPlanForm': {
    roles: ['TENANT_ADMIN'],
    anyPermission: ['cafe.passes'],
  },
  'route.CafeCustomers': {
    roles: ['TENANT_ADMIN', 'CAFE_MANAGER', 'CAFE_COUNTER'],
    anyPermission: ['cafe.read', 'cafe.billing', 'cafe.passes'],
  },
  'route.CafeCustomerDetail': {
    roles: ['TENANT_ADMIN', 'CAFE_MANAGER', 'CAFE_COUNTER'],
    anyPermission: ['cafe.read', 'cafe.billing', 'cafe.passes'],
  },

  'route.CafeStaffAttendance': {
    roles: ['TENANT_ADMIN', 'CAFE_MANAGER'],
    anyPermission: ['cafe.staff', 'cafe.manage'],
  },
  'route.CafeSelfAttendance': {
    roles: ['CAFE_COUNTER', 'CAFE_MANAGER'],
    anyPermission: ['cafe.billing', 'cafe.cash.shift'],
  },
  'route.CafeStaff': {
    roles: ['TENANT_ADMIN', 'CAFE_MANAGER'],
    anyPermission: ['cafe.staff'],
  },
  'route.CafeStaffEmployees': {
    roles: ['TENANT_ADMIN', 'CAFE_MANAGER'],
    anyPermission: ['cafe.staff'],
  },
  'route.CafeStaffEmployeeForm': {
    roles: ['TENANT_ADMIN', 'CAFE_MANAGER'],
    anyPermission: ['cafe.staff'],
  },
  'route.CafePayroll': {
    roles: ['TENANT_ADMIN', 'CAFE_MANAGER'],
    anyPermission: ['cafe.staff'],
  },
  'route.CafePayrollRunDetail': {
    roles: ['TENANT_ADMIN', 'CAFE_MANAGER'],
    anyPermission: ['cafe.staff'],
  },
  'route.CafeTeam': {
    roles: ['TENANT_ADMIN', 'CAFE_MANAGER'],
    anyPermission: ['identity.user.create', 'identity.user.read'],
  },

  'route.CafeCashHandover': {
    roles: ['TENANT_ADMIN', 'CAFE_MANAGER', 'CAFE_COUNTER'],
    anyPermission: ['cafe.cash.read', 'cafe.cash.shift', 'cafe.cash.manage', 'cafe.cash.approve'],
  },
  'route.CafePriorShiftSettlement': {
    roles: ['CAFE_MANAGER', 'CAFE_COUNTER'],
    anyPermission: ['cafe.cash.shift', 'cafe.cash.manage'],
  },
  'route.CafeFinanceHub': {
    roles: ['TENANT_ADMIN', 'CAFE_MANAGER'],
    anyPermission: ['cafe.cash.read', 'cafe.cash.manage'],
  },
  'route.CafeExpenses': {
    roles: ['TENANT_ADMIN', 'CAFE_MANAGER'],
    anyPermission: ['cafe.expense.read', 'cafe.expense.manage', 'cafe.expense.approve'],
  },
  'route.CafeExpenseDetail': {
    roles: ['TENANT_ADMIN', 'CAFE_MANAGER'],
    anyPermission: ['cafe.expense.read', 'cafe.expense.manage', 'cafe.expense.approve'],
  },
  'route.CafeFinanceApprovals': {
    roles: ['TENANT_ADMIN', 'CAFE_MANAGER'],
    anyPermission: ['cafe.cash.approve', 'cafe.expense.approve'],
  },
  'route.CafeHandoverList': {
    roles: ['TENANT_ADMIN', 'CAFE_MANAGER'],
    anyPermission: ['cafe.cash.read', 'cafe.cash.approve'],
  },
  'route.CafeHandoverDetail': {
    roles: ['TENANT_ADMIN', 'CAFE_MANAGER', 'CAFE_COUNTER'],
    anyPermission: ['cafe.cash.read', 'cafe.cash.shift', 'cafe.cash.approve'],
  },
  'route.CafeBankDeposits': { roles: ['TENANT_ADMIN'], anyPermission: ['cafe.cash.manage'] },
  'cash.bank': { roles: ['TENANT_ADMIN'], anyPermission: ['cafe.cash.manage'] },
  'cash.approve': {
    roles: ['TENANT_ADMIN', 'CAFE_MANAGER'],
    anyPermission: ['cafe.cash.approve'],
  },

  'route.CafeMorning': {
    roles: ['TENANT_ADMIN', 'CAFE_MANAGER'],
    anyPermission: ['cafe.read', 'cafe.inventory', 'cafe.staff'],
  },
  'route.CafeReportsHub': {
    roles: ['TENANT_ADMIN', 'CAFE_MANAGER'],
    anyPermission: ['cafe.read'],
  },

  'route.CafeBusinessSettings': { roles: ['TENANT_ADMIN'] },
  'route.CafeOperationsSettings': {
    roles: ['TENANT_ADMIN'],
    anyPermission: ['cafe.manage'],
  },
  'route.PrinterSettings': {
    roles: ['TENANT_ADMIN', 'CAFE_MANAGER', 'CAFE_COUNTER'],
    anyPermission: ['cafe.billing'],
  },
  'route.CafeAccount': { roles: CAFE_ROLES },
  'route.CafeMore': { roles: CAFE_ROLES },
  'route.CafeGlobalSearch': { roles: CAFE_ROLES },
  'route.CafeTokenQueue': {
    roles: ['TENANT_ADMIN', 'CAFE_MANAGER', 'CAFE_COUNTER'],
    anyPermission: ['cafe.billing', 'cafe.read'],
  },
  'route.CafeVoiceBilling': {
    roles: ['TENANT_ADMIN', 'CAFE_MANAGER', 'CAFE_COUNTER'],
    anyPermission: ['cafe.billing'],
  },
};

function permAny(user: AuthenticatedUser | null, codes?: readonly string[]) {
  if (!codes?.length) return true;
  const p = getCafePermissions(user);
  return codes.some((c) => p.includes(c));
}

function permAll(user: AuthenticatedUser | null, codes?: readonly string[]) {
  if (!codes?.length) return true;
  const p = getCafePermissions(user);
  return codes.every((c) => p.includes(c));
}

/** Highest-priority cafe role from JWT — never infer manager from permissions alone. */
export function getPrimaryCafeRole(user: AuthenticatedUser | null): CafeRole | null {
  const roles = getCafeRoleCodes(user);
  if (roles.includes('TENANT_ADMIN')) return 'TENANT_ADMIN';
  if (roles.includes('CAFE_MANAGER')) return 'CAFE_MANAGER';
  if (roles.includes('CAFE_COUNTER')) return 'CAFE_COUNTER';
  if (roles.includes('CAFE_KITCHEN')) return 'CAFE_KITCHEN';
  return null;
}

export function canAccess(user: AuthenticatedUser | null, capability: CafeCapability): boolean {
  const rule = CAP[capability];
  const role = getPrimaryCafeRole(user);
  if (!role || !rule.roles.includes(role)) return false;
  if (!permAny(user, rule.anyPermission)) return false;
  if (!permAll(user, rule.allPermissions)) return false;
  return true;
}

export function canAccessRoute(
  user: AuthenticatedUser | null,
  route: keyof typeof ROUTE_CAPABILITY_MAP,
): boolean {
  const cap = ROUTE_CAPABILITY_MAP[route];
  if (!cap) return true;
  return canAccess(user, cap);
}

export const ROUTE_CAPABILITY_MAP: Partial<Record<keyof CafeStackParamList, CafeCapability>> = {
  CafeMenuAdmin: 'route.CafeMenuAdmin',
  CafeMenuItemForm: 'route.CafeMenuItemForm',
  CafeMenuCategoryForm: 'route.CafeMenuCategoryForm',
  CafeInventoryAdmin: 'route.CafeInventoryAdmin',
  CafeInventoryMaterials: 'route.CafeInventoryAdmin',
  CafeInventoryMaterialDetail: 'route.CafeInventoryMaterialDetail',
  CafeInventoryMaterialForm: 'route.CafeInventoryMaterialForm',
  CafeInventoryMovements: 'route.CafeInventoryMovements',
  CafeKitchen: 'route.CafeKitchen',
  CafeRaw: 'route.CafeRaw',
  CafePurchasesHub: 'route.CafePurchasesHub',
  CafePurchaseOrders: 'route.CafePurchaseOrders',
  CafePurchaseOrderDetail: 'route.CafePurchaseOrderDetail',
  CafePurchaseOrderForm: 'route.CafePurchaseOrderForm',
  CafeSuppliers: 'route.CafeSuppliers',
  CafeSupplierForm: 'route.CafeSupplierForm',
  CafeBills: 'route.CafeBills',
  CafeBillDetail: 'route.CafeBillDetail',
  CafePassesList: 'route.CafePassesList',
  CafePassSale: 'route.CafePassSale',
  CafePassDetail: 'route.CafePassDetail',
  CafePassCheckout: 'route.CafePassCheckout',
  CafePassCreated: 'route.CafePassCreated',
  CafePassSearch: 'route.CafePassSearch',
  CafePassQr: 'route.CafePassQr',
  CafePassVerify: 'route.CafePassVerify',
  CafePassPlans: 'route.CafePassPlans',
  CafePassPlanForm: 'route.CafePassPlanForm',
  CafeCustomers: 'route.CafeCustomers',
  CafeCustomerDetail: 'route.CafeCustomerDetail',
  CafeStaff: 'route.CafeStaff',
  CafeStaffEmployees: 'route.CafeStaffEmployees',
  CafeStaffEmployeeForm: 'route.CafeStaffEmployeeForm',
  CafeStaffAttendance: 'route.CafeStaffAttendance',
  CafeSelfAttendance: 'route.CafeSelfAttendance',
  CafePayroll: 'route.CafePayroll',
  CafePayrollRunDetail: 'route.CafePayrollRunDetail',
  CafeTeam: 'route.CafeTeam',
  CafeFinanceHub: 'route.CafeFinanceHub',
  CafeCashHandover: 'route.CafeCashHandover',
  CafePriorShiftSettlement: 'route.CafePriorShiftSettlement',
  CafeBankDeposits: 'route.CafeBankDeposits',
  CafeBankAccounts: 'route.CafeBankDeposits',
  CafeExpenses: 'route.CafeExpenses',
  CafeExpenseDetail: 'route.CafeExpenseDetail',
  CafeFinanceApprovals: 'route.CafeFinanceApprovals',
  CafeHandoverList: 'route.CafeHandoverList',
  CafeHandoverDetail: 'route.CafeHandoverDetail',
  CafeMorning: 'route.CafeMorning',
  CafeReportsHub: 'route.CafeReportsHub',
  CafeBusinessSettings: 'route.CafeBusinessSettings',
  CafeOperationsSettings: 'route.CafeOperationsSettings',
  PrinterSettings: 'route.PrinterSettings',
  CafeAccount: 'route.CafeAccount',
  CafeMore: 'route.CafeMore',
  CafeGlobalSearch: 'route.CafeGlobalSearch',
  CafeTokenQueue: 'route.CafeTokenQueue',
  CafeVoiceBilling: 'route.CafeVoiceBilling',
};

/** Demo seed permission sets for matrix self-check (see cafe-role-access.matrix.ts). */
export const DEMO_CAFE_PERMISSIONS: Record<CafeRole, string[]> = {
  TENANT_ADMIN: [
    'cafe.read',
    'cafe.manage',
    'cafe.billing',
    'cafe.passes',
    'cafe.inventory',
    'cafe.staff',
    'cafe.purchase.read',
    'cafe.purchase.create',
    'cafe.purchase.approve',
    'cafe.purchase.receive',
    'cafe.cash.read',
    'cafe.cash.manage',
    'cafe.cash.approve',
    'cafe.expense.read',
    'cafe.expense.manage',
    'identity.user.create',
    'identity.user.read',
  ],
  CAFE_MANAGER: [
    'cafe.read',
    'cafe.manage',
    'cafe.billing',
    'cafe.passes',
    'cafe.inventory',
    'cafe.staff',
    'cafe.purchase.read',
    'cafe.purchase.create',
    'cafe.purchase.approve',
    'cafe.purchase.receive',
    'cafe.cash.read',
    'cafe.cash.shift',
    'cafe.cash.manage',
    'cafe.cash.approve',
    'cafe.expense.read',
    'cafe.expense.manage',
    'cafe.expense.approve',
    'identity.user.create',
    'identity.user.read',
  ],
  CAFE_COUNTER: ['cafe.read', 'cafe.billing', 'cafe.passes', 'cafe.cash.shift', 'cafe.cash.read'],
  CAFE_KITCHEN: ['cafe.read', 'cafe.inventory.consume'],
};

export function mockCafeUser(role: CafeRole, permissions = DEMO_CAFE_PERMISSIONS[role]): AuthenticatedUser {
  return {
    id: `demo-${role}`,
    tenantId: 'demo',
    permissions,
    roles: [{ code: role, name: role }],
  } as AuthenticatedUser;
}
