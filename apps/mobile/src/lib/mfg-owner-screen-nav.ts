import type { NavigationProp, ParamListBase } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RowId } from '../features/more/types';
import { navigateTabScreen } from '../navigation/nested-tab-nav';
import type { BranchStackParamList, BranchTabParamList } from '../navigation/types';
import type { OwnerInboxItem } from '../hooks/use-owner-inbox';

/** Stack screens an owner should reach from inbox, tabs, or More. */
export const OWNER_STACK_ROUTES: ReadonlyArray<keyof BranchStackParamList> = [
  'BranchTabs',
  'OwnerGumasta',
  'OwnerSalesReport',
  'OwnerExpenseReport',
  'OwnerStockRequests',
  'OwnerStockRequestDetail',
  'OwnerInterCompanyPo',
  'OwnerFgLabel',
  'BranchItemSales',
  'BranchSalesAnalytics',
  'BranchSaleReturns',
  'BranchLeaveApprovals',
  'BranchReceipts',
  'BranchStockInbound',
  'BranchLowStock',
  'BranchStockRequest',
  'BranchDayBook',
  'BranchCashLedger',
  'PrinterSettings',
  'BranchMyProfile',
  'BranchMyLeave',
  'BranchMyPay',
];

export const OWNER_TAB_SCREENS: ReadonlyArray<keyof BranchTabParamList> = [
  'BranchHome',
  'BranchStock',
  'BranchFinance',
  'BranchMore',
];

/** More rows shown for owner (must have handler in `navigateOwnerMoreRow`). */
export const OWNER_MORE_ROW_IDS: ReadonlyArray<RowId> = [
  'gumasta',
  'reports',
  'ownerSales',
  'ownerExpenses',
  'ownerStock',
  'ownerIcPo',
  'saleReturns',
  'teamLeave',
  'leave',
  'salary',
  'profile',
  'printer',
];

export function navigateOwnerMoreRow(
  navigation: NativeStackNavigationProp<BranchStackParamList>,
  id: RowId,
): boolean {
  switch (id) {
    case 'gumasta':
      navigation.navigate('OwnerGumasta');
      return true;
    case 'reports':
      navigateTabScreen(navigation, 'BranchTabs', 'BranchStock');
      return true;
    case 'ownerSales':
      navigation.navigate('OwnerSalesReport');
      return true;
    case 'ownerExpenses':
      navigation.navigate('OwnerExpenseReport');
      return true;
    case 'ownerStock':
      navigation.navigate('OwnerStockRequests');
      return true;
    case 'ownerIcPo':
      navigation.navigate('OwnerInterCompanyPo');
      return true;
    case 'saleReturns':
      navigation.navigate('BranchSaleReturns');
      return true;
    case 'teamLeave':
      navigation.navigate('BranchLeaveApprovals');
      return true;
    case 'leave':
      navigation.navigate('BranchMyLeave');
      return true;
    case 'salary':
      navigation.navigate('BranchMyPay');
      return true;
    case 'profile':
      navigation.navigate('BranchMyProfile');
      return true;
    case 'printer':
      navigation.navigate('PrinterSettings');
      return true;
    default:
      return false;
  }
}

export function navigateOwnerInboxItem(
  navigation: NavigationProp<ParamListBase>,
  item: OwnerInboxItem,
): boolean {
  if (!item.route) return false;
  const nav = navigation as NativeStackNavigationProp<BranchStackParamList>;
  switch (item.route) {
    case 'OwnerExpenseReport':
      nav.navigate('OwnerExpenseReport');
      return true;
    case 'OwnerStockRequests':
      nav.navigate('OwnerStockRequests');
      return true;
    case 'OwnerInterCompanyPo':
      nav.navigate('OwnerInterCompanyPo');
      return true;
    case 'OwnerSalesReport':
      nav.navigate('OwnerSalesReport');
      return true;
    case 'BranchSaleReturns':
      nav.navigate('BranchSaleReturns');
      return true;
    case 'BranchLeaveApprovals':
      nav.navigate('BranchLeaveApprovals');
      return true;
    case 'BranchReceipts':
      nav.navigate('BranchReceipts');
      return true;
    case 'BranchStockInbound':
      nav.navigate('BranchStockInbound', item.params ?? undefined);
      return true;
    default:
      return false;
  }
}
