import type { AuthenticatedUser } from '@gumasta/types';
import type { CafeStackParamList } from '../navigation/types';
import { canAccess, getPrimaryCafeRole, type CafeCapability, type CafeRole } from './cafe-role-access';
import { cafeCanMenuCatalogAdmin } from './cafe-permissions';

export type CafeMoreRoute = Exclude<
  keyof CafeStackParamList,
  | 'CafePassCheckout'
  | 'CafeTabs'
  | 'CafeMenuItemForm'
  | 'CafeMenuCategoryForm'
  | 'CafeInventoryMaterialDetail'
  | 'CafeInventoryMaterialForm'
  | 'CafeInventoryMovements'
  | 'CafeStaffEmployees'
  | 'CafeStaffEmployeeForm'
  | 'CafePayroll'
  | 'CafePayrollRunDetail'
  | 'CafeCustomerDetail'
  | 'CafePassDetail'
  | 'CafeBillDetail'
  | 'CafePurchaseOrders'
  | 'CafePurchaseOrderDetail'
  | 'CafePurchaseOrderForm'
  | 'CafeSuppliers'
  | 'CafeSupplierForm'
  | 'CafePriorShiftSettlement'
  | 'CafeGlobalSearch'
  | 'CafeHandoverList'
  | 'CafeHandoverDetail'
  | 'CafeExpenseDetail'
>;

export type CafeMoreEntry = {
  key: string;
  title: string;
  subtitle?: string;
  icon: string;
  iconTint?: string;
  route?: CafeMoreRoute | 'CafeExpenses' | 'CafeBankDeposits';
  passSale?: boolean;
  badge?: number;
};

export type CafeMoreSection = {
  id: string;
  title: string;
  items: CafeMoreEntry[];
};

type MoreItemDef = CafeMoreEntry & {
  section: string;
  capability: CafeCapability | 'route.CafePassSale';
  roles?: readonly CafeRole[];
  hideWhenFinanceHub?: boolean;
};

const ICON_TINT: Record<string, string> = {
  food: '#ffedd5',
  'package-variant': '#e0f2fe',
  'chef-hat': '#fce7f3',
  'basket-outline': '#dcfce7',
  'truck-delivery': '#fef3c7',
  receipt: '#ede9fe',
  'ticket-account': '#dbeafe',
  'ticket-confirmation': '#fef9c3',
  'account-multiple': '#e0e7ff',
  'calendar-check': '#cffafe',
  'account-group': '#f3e8ff',
  'account-plus': '#e0f2fe',
  'cash-check': '#fef3c7',
  'cash-register': '#dcfce7',
  bank: '#dbeafe',
  'chart-line': '#d1fae5',
  'file-chart': '#e0e7ff',
  store: '#fce7f3',
  printer: '#f1f5f9',
  'account-circle': '#f1f5f9',
  'clipboard-check': '#fee2e2',
};

const MORE_ITEMS: MoreItemDef[] = [
  {
    section: 'operations',
    key: 'menu',
    title: 'Menu & items',
    subtitle: 'Prices, availability, categories',
    icon: 'food',
    route: 'CafeMenuAdmin',
    capability: 'route.CafeMenuAdmin',
  },
  {
    section: 'operations',
    key: 'inventory',
    title: 'Inventory & stock',
    subtitle: 'Stock health, movements, low stock',
    icon: 'package-variant',
    route: 'CafeInventoryAdmin',
    capability: 'route.CafeInventoryAdmin',
  },
  { section: 'operations', key: 'kitchen', title: 'Kitchen board', subtitle: 'Live KOT & order status', icon: 'chef-hat', route: 'CafeKitchen', capability: 'route.CafeKitchen' },
  { section: 'operations', key: 'raw', title: 'Raw consumption', subtitle: 'Daily material usage', icon: 'basket-outline', route: 'CafeRaw', capability: 'route.CafeRaw' },
  { section: 'operations', key: 'purchases', title: 'Purchases & suppliers', subtitle: 'PO, approval, receiving', icon: 'truck-delivery', route: 'CafePurchasesHub', capability: 'route.CafePurchasesHub' },

  { section: 'sales', key: 'bills', title: 'Bills & sales', subtitle: "Today's bills, payment methods", icon: 'receipt', route: 'CafeBills', capability: 'route.CafeBills' },
  { section: 'sales', key: 'passes-list', title: 'Active passes', subtitle: 'Customers on monthly pass', icon: 'ticket-account', route: 'CafePassesList', capability: 'route.CafePassesList' },
  { section: 'sales', key: 'pass-sale', title: 'Sell monthly pass', subtitle: 'QR + WhatsApp', icon: 'ticket-confirmation', passSale: true, capability: 'route.CafePassSale', roles: ['TENANT_ADMIN', 'CAFE_MANAGER', 'CAFE_COUNTER'] },
  { section: 'sales', key: 'pass-verify', title: 'Verify pass', subtitle: 'Mobile, QR or pass ID', icon: 'qrcode-scan', route: 'CafePassVerify', capability: 'route.CafePassVerify', roles: ['TENANT_ADMIN', 'CAFE_MANAGER', 'CAFE_COUNTER'] },
  { section: 'sales', key: 'pass-plans', title: 'Pass plans', subtitle: 'Monthly plan catalog', icon: 'ticket-percent', route: 'CafePassPlans', capability: 'route.CafePassPlans', roles: ['TENANT_ADMIN'] },
  { section: 'sales', key: 'customers', title: 'Customers', subtitle: 'Customer list & history', icon: 'account-multiple', route: 'CafeCustomers', capability: 'route.CafeCustomers' },

  { section: 'people', key: 'attendance', title: 'Staff attendance', subtitle: 'Shifts & check-in', icon: 'calendar-check', route: 'CafeStaffAttendance', capability: 'route.CafeStaffAttendance' },
  { section: 'people', key: 'staff', title: 'Staff & salary', subtitle: 'Attendance, payroll', icon: 'account-group', route: 'CafeStaff', capability: 'route.CafeStaff' },
  { section: 'people', key: 'team', title: 'Team & roles', subtitle: 'Team management', icon: 'account-plus', route: 'CafeTeam', capability: 'route.CafeTeam' },

  { section: 'finance', key: 'cash-ledger', title: 'Cash & expenses', subtitle: 'Handover, deposits, expenses', icon: 'cash-register', route: 'CafeFinanceHub', capability: 'route.CafeFinanceHub' },
  { section: 'finance', key: 'reports', title: 'Reports & profit', subtitle: 'Sales, expenses, profit', icon: 'file-chart', route: 'CafeReportsHub', capability: 'route.CafeReportsHub' },
  { section: 'finance', key: 'today', title: 'Today & profit', subtitle: 'Daily snapshot', icon: 'chart-line', route: 'CafeMorning', capability: 'route.CafeMorning', hideWhenFinanceHub: true },

  { section: 'business', key: 'brand', title: 'GST & FSSAI', subtitle: 'Business registration', icon: 'store', route: 'CafeBusinessSettings', capability: 'route.CafeBusinessSettings' },
  {
    section: 'business',
    key: 'cafe-setup',
    title: 'Cafe setup',
    subtitle: 'Billing, KOT, order flow, Wi‑Fi printers',
    icon: 'cog',
    route: 'CafeOperationsSettings',
    capability: 'route.CafeOperationsSettings',
    roles: ['TENANT_ADMIN'],
  },
  { section: 'business', key: 'printer', title: 'Printer', subtitle: 'Bluetooth counter + kitchen', icon: 'printer', route: 'PrinterSettings', capability: 'route.PrinterSettings' },

  { section: 'approvals', key: 'approval-center', title: 'Approval center', subtitle: 'Pending cash, expenses, deposits', icon: 'clipboard-check', route: 'CafeFinanceApprovals', capability: 'route.CafeFinanceApprovals' },

  { section: 'account', key: 'counter-shift', title: 'My counter shift', subtitle: 'Open / close drawer', icon: 'cash-register', route: 'CafeCashHandover', capability: 'route.CafeCashHandover', roles: ['CAFE_COUNTER', 'CAFE_MANAGER'] },
  { section: 'account', key: 'account', title: 'Profile', subtitle: 'Account & logout', icon: 'account-circle', route: 'CafeAccount', capability: 'route.CafeAccount' },
];

const SECTION_LABEL: Record<string, string> = {
  operations: 'Operations',
  sales: 'Sales',
  people: 'People & HR',
  finance: 'Finance',
  business: 'Business',
  approvals: 'Approvals',
  account: 'Account',
};

const SECTION_ORDER: Record<CafeRole, string[]> = {
  TENANT_ADMIN: ['operations', 'sales', 'people', 'finance', 'business', 'approvals', 'account'],
  CAFE_MANAGER: ['operations', 'sales', 'people', 'finance', 'business', 'account'],
  CAFE_COUNTER: ['sales', 'business', 'account'],
  CAFE_KITCHEN: ['account'],
};

const COUNTER_SALES_KEYS = new Set(['pass-sale', 'customers', 'printer', 'account', 'counter-shift']);

function itemVisible(user: AuthenticatedUser | null, item: MoreItemDef): boolean {
  const role = getPrimaryCafeRole(user);
  if (!role) return false;
  if (item.roles && !item.roles.includes(role)) return false;

  if (role === 'CAFE_COUNTER' && !COUNTER_SALES_KEYS.has(item.key)) return false;

  if (role === 'CAFE_KITCHEN' && item.key !== 'account') return false;

  if (item.hideWhenFinanceHub && canAccess(user, 'route.CafeFinanceHub')) return false;

  if (item.capability === 'route.CafePassSale') return canAccess(user, 'route.CafePassSale');
  if (item.capability === 'route.CafeKitchen' && role === 'CAFE_KITCHEN') return false;
  if (item.capability === 'route.CafeRaw' && role === 'CAFE_KITCHEN') return false;

  if (item.key === 'counter-shift') {
    if (role === 'TENANT_ADMIN') return false;
    return canAccess(user, 'route.CafeCashHandover') && canAccess(user, 'pos.billing');
  }

  if (item.key === 'approval-center' && role === 'CAFE_COUNTER') return false;

  return canAccess(user, item.capability);
}

function moreEntryForUser(user: AuthenticatedUser | null, item: MoreItemDef): CafeMoreEntry {
  const base: CafeMoreEntry = {
    key: item.key,
    title: item.title,
    subtitle: item.subtitle,
    icon: item.icon,
    iconTint: ICON_TINT[item.icon] ?? '#f1f5f9',
    route: item.route,
    passSale: item.passSale,
  };
  if (item.key === 'menu' && user) {
    const admin = cafeCanMenuCatalogAdmin(user);
    return {
      ...base,
      title: admin ? 'Menu & catalog' : 'Menu catalog',
      subtitle: admin
        ? 'Add, edit, categories & prices'
        : 'View dishes, prices & availability (read-only)',
    };
  }
  return base;
}

export function getCafeMoreSections(
  user: AuthenticatedUser | null,
  badges?: { approvals?: number },
): CafeMoreSection[] {
  const role = getPrimaryCafeRole(user);
  if (!role) return [];

  const visible = MORE_ITEMS.filter((i) => itemVisible(user, i));
  const bySection = new Map<string, CafeMoreEntry[]>();
  for (const item of visible) {
    const list = bySection.get(item.section) ?? [];
    const entry = moreEntryForUser(user, item);
    list.push({
      ...entry,
      badge: item.key === 'approval-center' ? badges?.approvals : undefined,
    });
    bySection.set(item.section, list);
  }

  const order = SECTION_ORDER[role] ?? SECTION_ORDER.CAFE_MANAGER;
  return order
    .filter((id) => (bySection.get(id)?.length ?? 0) > 0)
    .map((id) => ({
      id,
      title: SECTION_LABEL[id] ?? id,
      items: bySection.get(id) ?? [],
    }));
}

export function cafeMoreMenuHasEntries(user: AuthenticatedUser | null): boolean {
  return getCafeMoreSections(user).some((s) => s.items.length > 0);
}
