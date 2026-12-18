import type { NavigationProp, ParamListBase } from '@react-navigation/native';
import { navigateTabScreen } from '../navigation/nested-tab-nav';

function routeNames(navigation: NavigationProp<ParamListBase>): string[] {
  return navigation.getState()?.routeNames ?? [];
}

function tryNavigate(navigation: NavigationProp<ParamListBase>, name: string): boolean {
  if (!routeNames(navigation).includes(name)) return false;
  navigation.navigate(name as never);
  return true;
}

/** After enroll / punch — field desk, branch biller, or pop stack. */
export function navigateAfterHrmFaceFlow(navigation: NavigationProp<ParamListBase>) {
  if (navigation.canGoBack()) {
    navigation.goBack();
    return;
  }

  let nav: NavigationProp<ParamListBase> | undefined = navigation;
  for (let depth = 0; depth < 6 && nav; depth += 1) {
    if (tryNavigate(nav, 'FieldHome')) return;
    if (tryNavigate(nav, 'BranchHome')) return;
    nav = nav.getParent();
  }

  if (tryNavigate(navigation, 'FieldTabs')) return;

  const parent = navigation.getParent();
  if (parent && routeNames(parent).includes('FieldTabs')) {
    navigateTabScreen(parent, 'FieldTabs', 'FieldHome');
  }
}
