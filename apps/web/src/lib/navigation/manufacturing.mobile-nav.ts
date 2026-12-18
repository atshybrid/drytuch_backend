import {
  Boxes,
  Building2,
  ClipboardList,
  Cog,
  Factory,
  LayoutDashboard,
  Package,
  Receipt,
  Route,
  ShieldCheck,
  ShoppingCart,
  Store,
  Truck,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { getMfgLegalEntityId, getMfgPermissions, isMfgLegalEntityScopeLocked, mfgCan } from '@/lib/mfg-permissions';
import { filterMobileModules, filterMobileNavItems } from './manufacturing.nav-utils';
import type { MobileModuleItem, MobileNavItem } from './manufacturing.nav-types';

const M = '/m/manufacturing';

const MOBILE_HOME: MobileNavItem = { href: M, label: 'Home', icon: LayoutDashboard, exact: true };
const MOBILE_TRADE: MobileNavItem = { href: '/manufacturing/trade', label: 'Trade', icon: Store };
const MOBILE_CHILD_DESK: MobileNavItem = {
  href: '/manufacturing/trade/child',
  label: 'Depot',
  icon: Store,
};
const MOBILE_SALES: MobileNavItem = { href: `${M}/sales`, label: 'Sales', icon: ShoppingCart, anyPerm: ['manufacture.sales.read'] };
const MOBILE_STOCK: MobileNavItem = { href: `${M}/inventory`, label: 'Stock', icon: Boxes, anyPerm: ['inventory.stock.read', 'manufacture.read'] };
const MOBILE_ATTENDANCE: MobileNavItem = {
  href: `${M}/attendance`,
  label: 'Attendance',
  icon: UserCheck,
  anyPerm: ['manufacture.hrm.attendance.self', 'manufacture.hrm.read', 'manufacture.hrm.manage'],
};
const MOBILE_RECEIVE: MobileNavItem = { href: `${M}/receiving`, label: 'Receive', icon: Truck, anyPerm: ['manufacture.grn', 'manufacture.po'] };
const MOBILE_PRODUCTION: MobileNavItem = { href: `${M}/operations`, label: 'Plant', icon: Factory, anyPerm: ['manufacture.production'] };
const MOBILE_QC: MobileNavItem = { href: `${M}/quality`, label: 'QC', icon: ShieldCheck, anyPerm: ['manufacture.qc'] };
const MOBILE_CUSTOMERS: MobileNavItem = { href: `${M}/partners`, label: 'Customers', icon: Users, anyPerm: ['partner.read', 'manufacture.sales.read'] };

type MobileNavProfile = 'default' | 'factory' | 'sales' | 'trade';

function detectMobileNavProfile(permissions = getMfgPermissions()): MobileNavProfile {
  const locked = isMfgLegalEntityScopeLocked() && Boolean(getMfgLegalEntityId());
  const hasReceive = mfgCan('manufacture.grn', permissions) || mfgCan('manufacture.po', permissions);
  const hasQc = mfgCan('manufacture.qc', permissions);
  const hasProduction = mfgCan('manufacture.production', permissions);
  const hasSales = mfgCan('manufacture.sales.read', permissions);

  if (locked && hasSales && !hasProduction && !hasReceive) return 'trade';
  if ((hasReceive || hasQc || hasProduction) && !hasSales) return 'factory';
  if (hasSales && !hasReceive && !hasQc && !hasProduction) return 'sales';
  return 'default';
}

const PROFILE_PRIMARY: Record<MobileNavProfile, MobileNavItem[]> = {
  default: [MOBILE_HOME, MOBILE_TRADE, MOBILE_SALES, MOBILE_STOCK],
  factory: [MOBILE_HOME, MOBILE_RECEIVE, MOBILE_PRODUCTION, MOBILE_QC],
  sales: [MOBILE_HOME, MOBILE_TRADE, MOBILE_SALES, MOBILE_CUSTOMERS],
  trade: [MOBILE_CHILD_DESK, MOBILE_SALES, MOBILE_STOCK, MOBILE_HOME],
};

/** Permission-filtered primary bottom tabs (max 4 + More is separate). */
export function resolveMobilePrimaryNav(permissions = getMfgPermissions()): MobileNavItem[] {
  const profile = detectMobileNavProfile(permissions);
  const candidates = PROFILE_PRIMARY[profile];
  const visible = filterMobileNavItems(candidates, permissions);
  const withHome = visible.some((i) => i.href === M || i.href === '/manufacturing') ? visible : [MOBILE_HOME, ...visible];
  const unique = Array.from(new Map(withHome.map((i) => [i.href, i])).values());
  return unique.slice(0, 4);
}

const MOBILE_TO_WEB_HREF: Record<string, string> = {
  [`${M}/attendance`]: '/manufacturing/hrm/attendance',
};

/** Map `/m/manufacturing/*` mobile hrefs to responsive web manufacturing routes. */
export function webManufacturingHref(mobileHref: string): string {
  return MOBILE_TO_WEB_HREF[mobileHref] ?? mobileHref.replace('/m/manufacturing', '/manufacturing');
}

/** Primary bottom tabs for `/manufacturing` on small screens (same profiles as native mobile). */
export function resolveWebMobilePrimaryNav(permissions = getMfgPermissions()): MobileNavItem[] {
  return resolveMobilePrimaryNav(permissions).map((item) => ({
    ...item,
    href: item.href.startsWith('/manufacturing') ? item.href : webManufacturingHref(item.href),
  }));
}

export const MANUFACTURING_MOBILE_MORE_MODULES: MobileModuleItem[] = [
  { href: '/manufacturing/trade', label: 'Trade desk', icon: Store, description: 'FG → branch → sale' },
  { href: `${M}/hrm/employees`, label: 'HRM', icon: Building2, anyPerm: ['manufacture.hrm.read'], description: 'Employees & wages' },
  { href: `${M}/sales`, label: 'Sales', icon: ShoppingCart, anyPerm: ['manufacture.sales.read'] },
  { href: `${M}/sales/new`, label: 'New sale', icon: Receipt, anyPerm: ['manufacture.sales.create'] },
  { href: `${M}/branches`, label: 'Branches', icon: Building2, anyPerm: ['manufacture.sales.read', 'manufacture.read'] },
  { href: `${M}/trade/internal-orders`, label: 'Child orders', icon: Package, anyPerm: ['manufacture.manage', 'manufacture.warehouse.transfer'] },
  { href: `${M}/stock-transfers`, label: 'Stock transfers', icon: Truck, anyPerm: ['manufacture.warehouse.transfer', 'manufacture.manage'] },
  { href: `${M}/inventory`, label: 'Stock ledger', icon: Boxes, anyPerm: ['inventory.stock.read', 'manufacture.read'] },
  { href: `${M}/receiving`, label: 'Receiving', icon: Truck, anyPerm: ['manufacture.grn', 'manufacture.po'] },
  { href: `${M}/quality`, label: 'QC', icon: ShieldCheck, anyPerm: ['manufacture.qc'] },
  { href: `${M}/operations`, label: 'Plant flow', icon: Factory, anyPerm: ['manufacture.production', 'manufacture.read'] },
  { href: `${M}/processing`, label: 'Can → tank', icon: Cog, anyPerm: ['manufacture.production'] },
  { href: `${M}/packing`, label: 'Packing', icon: Package, anyPerm: ['manufacture.production'] },
  { href: `${M}/gate`, label: 'Gate pass', icon: ShieldCheck, anyPerm: ['manufacture.gate.read', 'manufacture.gate.scan', 'manufacture.manage'] },
  { href: `${M}/fleet`, label: 'Fleet & odometer', icon: Truck, anyPerm: ['manufacture.manage', 'manufacture.branch.manage'], description: 'Vehicles & daily km' },
  { href: `${M}/attendance`, label: 'Attendance', icon: UserCheck, anyPerm: ['manufacture.hrm.attendance.self', 'manufacture.hrm.read'] },
  { href: `${M}/expenses`, label: 'Expenses', icon: Receipt, anyPerm: ['manufacture.expense.read', 'manufacture.expense.manage'] },
  { href: `${M}/gst`, label: 'GST', icon: Receipt, anyPerm: ['manufacture.ledger', 'manufacture.reports'] },
  { href: `${M}/partners`, label: 'Partners', icon: Users, anyPerm: ['partner.read', 'manufacture.ledger'] },
  { href: `${M}/ledger`, label: 'Ledger', icon: Wallet, anyPerm: ['manufacture.ledger'] },
  { href: `${M}/purchase-orders`, label: 'Purchase orders', icon: ClipboardList, anyPerm: ['manufacture.po'] },
  { href: `${M}/products`, label: 'Products', icon: Package, anyPerm: ['manufacture.manage', 'catalog.tenant-product.read'] },
  { href: `${M}/setup/org`, label: 'Group companies', icon: Building2, anyPerm: ['manufacture.manage'] },
  { href: '/manufacturing', label: 'Command center', icon: LayoutDashboard, anyPerm: ['manufacture.read'], description: 'Full web desk' },
];

export function resolveMobileMoreModules(
  primary: MobileNavItem[],
  permissions = getMfgPermissions(),
): MobileModuleItem[] {
  const primaryHrefs = new Set(primary.map((i) => webManufacturingHref(i.href)));
  return filterMobileModules(
    MANUFACTURING_MOBILE_MORE_MODULES.filter((m) => {
      const webHref = m.href.startsWith('/manufacturing') ? m.href : webManufacturingHref(m.href);
      return !primaryHrefs.has(webHref);
    }),
    permissions,
  );
}
