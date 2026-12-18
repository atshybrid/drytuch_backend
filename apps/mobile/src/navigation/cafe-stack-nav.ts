import type { NavigationProp, ParamListBase } from '@react-navigation/native';
import type { CafeStackParamList } from './types';

type NavLike = { navigate: (screen: string, params?: object) => void; getParent: () => NavigationProp<ParamListBase> | undefined; getState: () => { routeNames: string[] } };

/** Navigate from cafe tab (More) to a screen on the parent Cafe stack. */
export function navigateFromCafeTab(
  navigation: NavigationProp<ParamListBase>,
  name: keyof CafeStackParamList,
  params?: object,
) {
  const nav = navigation as NavLike;
  let parent: NavLike | undefined = nav.getParent() as NavLike | undefined;
  while (parent) {
    if (parent.getState().routeNames.includes(name)) {
      parent.navigate(name, params);
      return;
    }
    parent = parent.getParent() as NavLike | undefined;
  }
  nav.navigate(name, params);
}

/** Desk tab from Shift tab, stack handover, or nested guards. */
export function navigateToCafeDesk(navigation: NavigationProp<ParamListBase>) {
  const nav = navigation as NavLike;
  const selfNames = nav.getState?.().routeNames ?? [];
  if (selfNames.includes('CafeHome')) {
    nav.navigate('CafeHome');
    return;
  }
  let parent: NavLike | undefined = nav.getParent() as NavLike | undefined;
  while (parent) {
    const names = parent.getState?.().routeNames ?? [];
    if (names.includes('CafeHome')) {
      parent.navigate('CafeHome');
      return;
    }
    if (names.includes('CafeTabs')) {
      parent.navigate('CafeTabs', { screen: 'CafeHome' });
      return;
    }
    parent = parent.getParent() as NavLike | undefined;
  }
  nav.navigate('CafeTabs', { screen: 'CafeHome' });
}
