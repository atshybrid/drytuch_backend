import { getMfgPermissions, mfgCan } from '@/lib/mfg-permissions';
import type {
  MobileModuleItem,
  MobileNavItem,
  MfgNavScope,
  MfgWebNavGroup,
  MfgWebNavItem,
} from './manufacturing.nav-types';

export function mfgNavVisible(item: { anyPerm?: string[] }, permissions = getMfgPermissions()) {
  if (!item.anyPerm?.length) return mfgCan('manufacture.read', permissions);
  return item.anyPerm.some((p) => mfgCan(p, permissions));
}

function passesScope(item: { plantOnly?: boolean; childDeskOnly?: boolean; hqOnly?: boolean }, scope?: MfgNavScope) {
  if (item.childDeskOnly && !scope?.childCompanyDesk) return false;
  if (item.hqOnly && scope?.childCompanyDesk) return false;
  if (!scope?.childCompanyDesk) return true;
  return !item.plantOnly;
}

/** Collapse sidebar groups except the one containing the active route. */
export function mfgNavCollapsedDefaults(
  groups: MfgWebNavGroup[],
  pathname: string,
): Record<string, boolean> {
  const activeTitle = groups.find((g) => g.items.some((i) => isNavActive(pathname, i)))?.title;
  const out: Record<string, boolean> = {};
  for (const g of groups) {
    out[g.title] = activeTitle ? g.title !== activeTitle : false;
  }
  return out;
}

export function filterWebNavItems(
  items: MfgWebNavItem[],
  permissions = getMfgPermissions(),
  scope?: MfgNavScope,
) {
  return items.filter((item) => mfgNavVisible(item, permissions) && passesScope(item, scope));
}

export function filterWebNavGroups(
  groups: MfgWebNavGroup[],
  permissions = getMfgPermissions(),
  scope?: MfgNavScope,
): MfgWebNavGroup[] {
  return groups
    .filter((group) => {
      if (group.childDeskOnly && !scope?.childCompanyDesk) return false;
      if (group.hqOnly && scope?.childCompanyDesk) return false;
      if (scope?.childCompanyDesk && group.plantOnly) return false;
      return true;
    })
    .map((group) => ({
      ...group,
      items: filterWebNavItems(group.items, permissions, scope),
    }))
    .filter((group) => group.items.length > 0);
}

export function filterMobileNavItems(items: MobileNavItem[], permissions = getMfgPermissions()) {
  return items.filter((item) => mfgNavVisible(item, permissions));
}

export function filterMobileModules(items: MobileModuleItem[], permissions = getMfgPermissions()) {
  return items.filter((item) => mfgNavVisible(item, permissions));
}

const HRM_DEDICATED_PREFIXES = [
  '/manufacturing/hrm/employees',
  '/manufacturing/hrm/attendance',
  '/manufacturing/hrm/incentives',
  '/manufacturing/hrm/employee-movements',
  '/manufacturing/hrm/exit',
  '/manufacturing/hrm/settings',
] as const;

export function isNavActive(
  pathname: string,
  item: { href: string; exact?: boolean; sectionPrefix?: string },
) {
  if (item.href === '/manufacturing/hrm' && item.sectionPrefix === '/manufacturing/hrm') {
    if (HRM_DEDICATED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
      return false;
    }
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  }
  if (item.sectionPrefix) {
    return pathname === item.href || pathname.startsWith(item.sectionPrefix);
  }
  if (item.exact) return pathname === item.href;
  if (item.href === '/m/manufacturing' || item.href === '/manufacturing') {
    return pathname === item.href;
  }
  if (item.href === '/manufacturing/accounts') {
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  }
  if (item.href === '/manufacturing/branches') {
    return (
      pathname === item.href ||
      (pathname.startsWith('/manufacturing/branches/') &&
        !pathname.startsWith('/manufacturing/branches/stock-requests') &&
        !pathname.startsWith('/manufacturing/branches/staff'))
    );
  }
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}
