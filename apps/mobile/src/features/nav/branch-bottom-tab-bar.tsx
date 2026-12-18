import React, { useMemo, useState } from 'react';
import type { BottomTabBarProps, BottomTabNavigationOptions } from '@react-navigation/bottom-tabs';
import { ViewStyle } from 'react-native';
import { runOnJS, useAnimatedReaction } from 'react-native-reanimated';
import { MfgIconName } from '../../components/mfg-icons';
import { useDock } from '../manager-pulse/hive-dock';
import { BottomNav, type NavTab, type NavVariant } from './BottomNav';
import { BOTTOM_NAV_SCROLL_PAD, NAV_CENTER_KEY } from './bottom-nav-tokens';
import {
  NavChartIcon,
  NavCubeIcon,
  NavHomeIcon,
  NavMoreIcon,
  NavPersonIcon,
  NavCenterSaleIcon,
  NavCenterAiIcon,
  NavReceiptIcon,
  NavWalletIcon,
  NavBuildingIcon,
  NavTruckIcon,
  NavInboxIcon,
} from './nav-icons';

export { BOTTOM_NAV_SCROLL_PAD };

const ROUTE_ICON: Record<string, MfgIconName> = {
  BranchHome: 'home',
  BranchSale: 'receipt',
  BranchStock: 'cube',
  BranchFinance: 'wallet',
  BranchAttendance: 'person',
  BranchMore: 'more',
  DepotHome: 'home',
  DepotStock: 'cube',
  DepotPurchase: 'receipt',
  DepotBranches: 'truck',
  DepotMonitor: 'chart',
};

const ROUTE_NAV_ICON: Record<string, NavTab['Icon']> = {
  BranchHome: NavHomeIcon,
  BranchSale: NavReceiptIcon,
  BranchStock: NavCubeIcon,
  BranchFinance: NavWalletIcon,
  BranchAttendance: NavPersonIcon,
  BranchMore: NavMoreIcon,
  DepotHome: NavHomeIcon,
  DepotStock: NavCubeIcon,
  DepotPurchase: NavReceiptIcon,
  DepotBranches: NavBuildingIcon,
  DepotMonitor: NavChartIcon,
};

function isTabHidden(options: BottomTabNavigationOptions) {
  const style = options.tabBarItemStyle;
  if (style && (style as ViewStyle).display === 'none') return true;
  return false;
}

type CenterTabConfig = {
  label: string;
  Icon: NavTab['Icon'];
  accent?: 'honey' | 'leaf';
};

function injectCenter(tabs: NavTab[], centerCfg?: CenterTabConfig): NavTab[] {
  const mid = Math.ceil(tabs.length / 2);
  const center: NavTab = {
    key: NAV_CENTER_KEY,
    label: centerCfg?.label ?? 'Bill',
    Icon: centerCfg?.Icon ?? NavCenterSaleIcon,
    center: true,
  };
  return [...tabs.slice(0, mid), center, ...tabs.slice(mid)];
}

export type BranchBottomTabBarProps = BottomTabBarProps & {
  variant?: NavVariant;
  onCenterPress?: () => void;
  badges?: Record<string, number>;
  /** Manager home uses chart icon on BranchHome; owner uses inbox */
  homeIcon?: 'home' | 'chart' | 'inbox';
  /** Owner desk: Inbox / Reports / Plant tab icons */
  ownerNav?: boolean;
  centerTab?: CenterTabConfig;
};

export function BranchBottomTabBar({
  state,
  descriptors,
  navigation,
  variant = 'bar',
  onCenterPress,
  badges = {},
  homeIcon = 'home',
  ownerNav = false,
  centerTab,
}: BranchBottomTabBarProps) {
  const { collapsed, overlayLockCount } = useDock();
  const [scrollHidden, setScrollHidden] = useState(false);
  useAnimatedReaction(
    () => collapsed.value,
    (v) => {
      runOnJS(setScrollHidden)(v > 0.5);
    },
    [collapsed],
  );
  const hidden = scrollHidden || overlayLockCount > 0;

  const visibleRoutes = useMemo(
    () =>
      state.routes.filter((route) => {
        const { options } = descriptors[route.key];
        return !isTabHidden(options);
      }),
    [state.routes, descriptors],
  );

  const tabs: NavTab[] = useMemo(() => {
    const rows = visibleRoutes.map((route) => {
      const { options } = descriptors[route.key];
      const label = options.title ?? route.name;
      let Icon = ROUTE_NAV_ICON[route.name] ?? NavHomeIcon;
      if (route.name === 'BranchHome' && homeIcon === 'chart') {
        Icon = NavChartIcon;
      }
      if (route.name === 'BranchHome' && homeIcon === 'inbox') {
        Icon = NavInboxIcon;
      }
      if (ownerNav) {
        if (route.name === 'BranchStock') Icon = NavChartIcon;
        if (route.name === 'BranchFinance') Icon = NavCubeIcon;
      }
      return {
        key: route.name,
        label,
        Icon,
        badge: badges[route.name],
      };
    });
    if (variant === 'bar' && onCenterPress) return injectCenter(rows, centerTab);
    return rows;
  }, [visibleRoutes, descriptors, badges, variant, onCenterPress, homeIcon, ownerNav, centerTab]);

  const active = state.routes[state.index]?.name ?? tabs[0]?.key ?? '';

  if (!tabs.length) return null;

  return (
    <BottomNav
      tabs={tabs}
      active={active}
      variant={variant}
      hidden={hidden}
      centerAccent={centerTab?.accent}
      onChange={(k) => {
        if (k === NAV_CENTER_KEY) {
          onCenterPress?.();
          return;
        }
        const route = state.routes.find((r) => r.name === k);
        if (!route) return;
        const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
        if (active !== k && !event.defaultPrevented) navigation.navigate(k as never);
      }}
      fab={
        variant === 'pill' && onCenterPress
          ? { Icon: centerTab?.Icon ?? NavCenterSaleIcon, onPress: onCenterPress }
          : undefined
      }
    />
  );
}
