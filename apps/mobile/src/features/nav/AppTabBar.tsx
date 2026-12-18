// Adapter: use BottomNav as the tabBar of @react-navigation/bottom-tabs. No other change to your navigator.
//   <Tab.Navigator tabBar={(p) => <AppTabBar {...p} variant="bar" config={NAV_CONFIG} />} screenOptions={{ headerShown: false }}>
import React from 'react';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { BottomNav, type NavTab, type NavVariant } from './BottomNav';
import { NAV_CENTER_KEY } from './bottom-nav-tokens';

export interface NavConfigItem extends Omit<NavTab, 'key'> { route: string }   // route = your existing tab route name
export function AppTabBar({ state, navigation, config, variant = 'pill', hidden, onCenterPress }:
  BottomTabBarProps & { config: NavConfigItem[]; variant?: NavVariant; hidden?: boolean; onCenterPress?: () => void }) {
  const tabs: NavTab[] = config.map(({ route, ...rest }) => ({ key: route, ...rest }));
  const active = state.routes[state.index].name;
  const centerRoute = config.find((c) => c.center)?.route;
  return (
    <BottomNav
      tabs={tabs} active={active} variant={variant} hidden={hidden}
      onChange={(k) => {
        if ((k === centerRoute || k === NAV_CENTER_KEY) && onCenterPress) return onCenterPress();
        const e = navigation.emit({ type: 'tabPress', target: state.routes.find((r) => r.name === k)!.key, canPreventDefault: true });
        if (!e.defaultPrevented) navigation.navigate(k as never);
      }}
    />
  );
}
