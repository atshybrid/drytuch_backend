import type { AuthenticatedUser } from '@gumasta/types';
import type { CafeTabParamList } from '../navigation/types';
import { getCafeNavProfile, type CafeNavProfile } from './cafe-nav-config';
import { canAccess } from './cafe-role-access';
import {
  cafeCanMenuBrowse,
  cafeCanOperateCounterCash,
  cafeCanPasses,
  cafeCanShowDeskTab,
  cafeCanShowKitchenTab,
  cafeCanShowRawTab,
  cafeCanShowBillTab,
  cafeCanUseHiddenPosTab,
  cafeCanCashRead,
} from './cafe-permissions';
import { cafeMoreMenuHasEntries } from './cafe-more-sections';

export type CafeBottomTabId = keyof CafeTabParamList;

type IconName = string;

export type CafeBottomTabMeta = {
  id: CafeBottomTabId;
  label: string;
  headerTitle: string;
  icon: IconName;
  headerShown?: boolean;
};

const MAX_TABS = 5;

/** Role priority order (max 5). Filtered by permissions at runtime. */
const TAB_ORDER: Record<CafeNavProfile, CafeBottomTabId[]> = {
  owner: ['CafeHome', 'CafeInventory', 'CafeFinance', 'CafeMore'],
  manager: ['CafeHome', 'CafeSales', 'CafeInventory', 'CafeMenu', 'CafeMore'],
  biller: ['CafeHome', 'CafeShift', 'CafePasses', 'CafeMore'],
  kitchen: ['CafeKitchen', 'CafeRaw', 'CafeMore'],
};

export const CAFE_BOTTOM_TAB_META: Record<CafeBottomTabId, CafeBottomTabMeta> = {
  CafeHome: { id: 'CafeHome', label: 'Desk', headerTitle: 'Desk', icon: 'view-dashboard' },
  CafeSales: { id: 'CafeSales', label: 'Bill', headerTitle: 'Bill', icon: 'point-of-sale' },
  CafeKitchen: { id: 'CafeKitchen', label: 'Kitchen', headerTitle: 'Kitchen', icon: 'chef-hat' },
  CafeRaw: { id: 'CafeRaw', label: 'Raw', headerTitle: 'Raw usage', icon: 'basket-outline', headerShown: true },
  CafeInventory: {
    id: 'CafeInventory',
    label: 'Stock',
    headerTitle: 'Inventory & Stock',
    icon: 'package-variant',
    headerShown: false,
  },
  CafeFinance: {
    id: 'CafeFinance',
    label: 'Finance',
    headerTitle: 'Cash & finance',
    icon: 'wallet-outline',
    headerShown: false,
  },
  CafeMenu: {
    id: 'CafeMenu',
    label: 'Menu',
    headerTitle: 'Menu catalog',
    icon: 'silverware-fork-knife',
    headerShown: false,
  },
  CafeReports: {
    id: 'CafeReports',
    label: 'Reports',
    headerTitle: 'Reports',
    icon: 'chart-bar',
    headerShown: false,
  },
  CafeShift: {
    id: 'CafeShift',
    label: 'Shift',
    headerTitle: 'My shift',
    icon: 'cash-register',
  },
  CafePasses: {
    id: 'CafePasses',
    label: 'Passes',
    headerTitle: 'Meal passes',
    icon: 'ticket-confirmation-outline',
    headerShown: false,
  },
  CafeMore: {
    id: 'CafeMore',
    label: 'More',
    headerTitle: 'More',
    icon: 'dots-grid',
    headerShown: false,
  },
};

function canShowBottomTab(user: AuthenticatedUser | null, id: CafeBottomTabId): boolean {
  switch (id) {
    case 'CafeHome':
      return cafeCanShowDeskTab(user);
    case 'CafeSales':
      return cafeCanShowBillTab(user);
    case 'CafeKitchen':
      return cafeCanShowKitchenTab(user);
    case 'CafeRaw':
      return cafeCanShowRawTab(user);
    case 'CafeInventory':
      return canAccess(user, 'route.CafeInventoryAdmin');
    case 'CafeFinance':
      return cafeCanCashRead(user) && canAccess(user, 'route.CafeFinanceHub');
    case 'CafeMenu':
      return cafeCanMenuBrowse(user);
    case 'CafeReports':
      return canAccess(user, 'route.CafeReportsHub');
    case 'CafeShift':
      return cafeCanOperateCounterCash(user);
    case 'CafePasses':
      return cafeCanPasses(user);
    case 'CafeMore':
      return cafeMoreMenuHasEntries(user);
    default:
      return false;
  }
}

/** Visible bottom tabs for the signed-in user (≤ 5). */
export function getCafeVisibleBottomTabs(user: AuthenticatedUser | null): CafeBottomTabId[] {
  const profile = getCafeNavProfile(user);
  const ordered = TAB_ORDER[profile];
  const visible = ordered.filter((id) => canShowBottomTab(user, id));
  return visible.slice(0, MAX_TABS);
}

/** Tab routes kept in the navigator but not shown on the bar (e.g. biller POS). */
export function getCafeHiddenBottomTabs(user: AuthenticatedUser | null): CafeBottomTabId[] {
  const visible = new Set(getCafeVisibleBottomTabs(user));
  const hidden: CafeBottomTabId[] = [];
  if (cafeCanUseHiddenPosTab(user) && !visible.has('CafeSales')) {
    hidden.push('CafeSales');
  }
  return hidden;
}

export function getCafeRegisteredBottomTabs(user: AuthenticatedUser | null): CafeBottomTabId[] {
  const visible = getCafeVisibleBottomTabs(user);
  const hidden = getCafeHiddenBottomTabs(user);
  return [...visible, ...hidden.filter((id) => !visible.includes(id))];
}

export function isCafeTabHiddenFromBar(user: AuthenticatedUser | null, id: CafeBottomTabId): boolean {
  return getCafeHiddenBottomTabs(user).includes(id);
}

export function describeCafeBottomTabsForProfile(profile: CafeNavProfile): string {
  const ids = TAB_ORDER[profile];
  return ids
    .map((id) => {
      const m = CAFE_BOTTOM_TAB_META[id];
      return `${m.label} (${m.icon})`;
    })
    .join(' · ');
}
