import type { NavigationProp, ParamListBase } from '@react-navigation/native';

function navigatorHasRoute(navigation: NavigationProp<ParamListBase>, routeName: string): boolean {
  const names = navigation.getState()?.routeNames ?? [];
  return names.includes(routeName);
}

/** Nested tab navigator (RN 7) — avoid CommonActions.navigate({ name, params }). */
export function navigateTabScreen(
  navigation: NavigationProp<ParamListBase>,
  tabsRoute: string,
  screen: string,
) {
  let nav: NavigationProp<ParamListBase> | undefined = navigation;
  for (let depth = 0; depth < 8 && nav; depth += 1) {
    if (navigatorHasRoute(nav, tabsRoute)) {
      nav.navigate(tabsRoute as never, { screen } as never);
      return;
    }
    nav = nav.getParent();
  }
  navigation.navigate(tabsRoute as never, { screen } as never);
}
