import type { NavigationProp, ParamListBase } from '@react-navigation/native';
import type { BranchStackParamList } from '../../navigation/types';

type StackName = keyof BranchStackParamList;

/** Navigate to a screen on BranchStack (works from tabs or nested stack screens). */
export function navigateHrStack(
  navigation: unknown,
  name: StackName,
  params?: BranchStackParamList[StackName],
) {
  let nav = navigation as NavigationProp<ParamListBase> | undefined;
  for (let depth = 0; depth < 8 && nav; depth++) {
    const routeNames = nav.getState?.()?.routeNames as string[] | undefined;
    if (routeNames?.includes(name)) {
      const go = nav.navigate as (screen: string, p?: object) => void;
      if (params === undefined) go(name);
      else go(name, params as object);
      return;
    }
    nav = nav.getParent?.();
  }
}
