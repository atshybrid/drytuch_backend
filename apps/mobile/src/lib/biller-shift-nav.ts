import type { NavigationProp, ParamListBase } from '@react-navigation/native';
import { navigateTabScreen } from '../navigation/nested-tab-nav';

function navigatorHasRoute(navigation: NavigationProp<ParamListBase>, routeName: string): boolean {
  const names = navigation.getState()?.routeNames ?? [];
  return names.includes(routeName);
}

/** Open Bill tab (catalog) from Dashboard or stack screens. */
export function navigateToBillerBillTab(navigation: NavigationProp<ParamListBase>) {
  if (navigatorHasRoute(navigation, 'BranchSale')) {
    navigation.navigate('BranchSale' as never);
    return;
  }

  const parent = navigation.getParent();
  if (parent && navigatorHasRoute(parent, 'BranchSale')) {
    parent.navigate('BranchSale' as never);
    return;
  }

  navigateTabScreen(navigation, 'BranchTabs', 'BranchSale');
}

/** Open Attendance tab from Dashboard (same screen as bottom nav). */
export function navigateToBillerAttendanceTab(navigation: NavigationProp<ParamListBase>) {
  if (navigatorHasRoute(navigation, 'BranchAttendance')) {
    navigation.navigate('BranchAttendance' as never);
    return;
  }

  const parent = navigation.getParent();
  if (parent && navigatorHasRoute(parent, 'BranchAttendance')) {
    parent.navigate('BranchAttendance' as never);
    return;
  }

  navigateTabScreen(navigation, 'BranchTabs', 'BranchAttendance');
}

/** Counter / shift actions live on Dashboard — open that tab from Bill or stack. */
export function navigateToBillerDashboardTab(navigation: NavigationProp<ParamListBase>) {
  if (navigatorHasRoute(navigation, 'FieldHome')) {
    navigation.navigate('FieldHome' as never);
    return;
  }

  const parent = navigation.getParent();
  if (parent && navigatorHasRoute(parent, 'FieldHome')) {
    parent.navigate('FieldHome' as never);
    return;
  }

  if (navigatorHasRoute(navigation, 'BranchHome')) {
    navigation.navigate('BranchHome' as never);
    return;
  }

  if (parent && navigatorHasRoute(parent, 'BranchHome')) {
    parent.navigate('BranchHome' as never);
    return;
  }

  if (navigatorHasRoute(navigation, 'FieldTabs')) {
    navigateTabScreen(navigation, 'FieldTabs', 'FieldHome');
    return;
  }

  navigateTabScreen(navigation, 'BranchTabs', 'BranchHome');
}

/** @deprecated Use navigateToBillerDashboardTab */
export function navigateToBillerShiftTab(navigation: NavigationProp<ParamListBase>) {
  navigateToBillerDashboardTab(navigation);
}
