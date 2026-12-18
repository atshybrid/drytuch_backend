import type { NavigationProp, ParamListBase } from '@react-navigation/native';
import type { FieldStackParamList } from './types';

type NavLike = {
  navigate: (screen: string, params?: object) => void;
  getParent: () => NavigationProp<ParamListBase> | undefined;
  getState: () => { routeNames: string[] };
};

/** From field bottom tab → parent Field stack (face punch, enrollment, etc.). */
export function navigateFromFieldTab(
  navigation: NavigationProp<ParamListBase>,
  name: keyof FieldStackParamList,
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
