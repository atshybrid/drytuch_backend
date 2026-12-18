import React, { useMemo } from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { MaterialIcon, type MaterialIconName } from '../components/material-icon';
import { useTheme } from 'react-native-paper';
import { CafeHomeScreen } from '../screens/cafe/CafeHomeScreen';
import { CafeSalesScreen } from '../screens/cafe/CafeSalesScreen';
import { CafeKitchenScreen } from '../screens/cafe/CafeKitchenScreen';
import { CafeRawStockScreen } from '../screens/cafe/CafeRawStockScreen';
import { CafeMoreScreen } from '../screens/cafe/CafeMoreScreen';
import { CafeTabParamList } from './types';
import { useAuth } from '../lib/auth-context';
import { getCafeNavProfile } from '../lib/cafe-nav-config';
import { useCafeOrderAlerts } from '../hooks/use-cafe-order-alerts';
import {
  CAFE_BOTTOM_TAB_META,
  getCafeRegisteredBottomTabs,
  isCafeTabHiddenFromBar,
  type CafeBottomTabId,
} from '../lib/cafe-tab-bar-config';
import { cafeCanBilling } from '../lib/cafe-permissions';
import {
  GuardedCafeFinanceHub,
  GuardedCafeInventoryAdmin,
  GuardedCafeMenuAdmin,
  GuardedCafePassesList,
  GuardedCafeReportsHub,
} from './cafe-guarded-screens';
import { CafeShiftTabScreen } from './CafeShiftTabScreen';
import { cafeDashboardAccent } from '../lib/cafe-dashboard-theme';

const Tab = createBottomTabNavigator<CafeTabParamList>();

const TAB_COMPONENTS: Record<CafeBottomTabId, React.ComponentType> = {
  CafeHome: CafeHomeScreen,
  CafeSales: CafeSalesScreen,
  CafeKitchen: CafeKitchenScreen,
  CafeRaw: CafeRawStockScreen,
  CafeFinance: GuardedCafeFinanceHub,
  CafeInventory: GuardedCafeInventoryAdmin,
  CafeMenu: GuardedCafeMenuAdmin,
  CafeReports: GuardedCafeReportsHub,
  CafeShift: CafeShiftTabScreen,
  CafePasses: GuardedCafePassesList,
  CafeMore: CafeMoreScreen,
};

export function CafeTabs() {
  const paper = useTheme();
  const { user } = useAuth();
  const profile = getCafeNavProfile(user);
  const tabAccent = cafeDashboardAccent(profile);
  const registeredTabs = useMemo(() => getCafeRegisteredBottomTabs(user), [user]);
  const visibleTabs = useMemo(
    () => registeredTabs.filter((id) => !isCafeTabHiddenFromBar(user, id)),
    [registeredTabs, user],
  );

  const initialRoute = visibleTabs.includes('CafeHome')
    ? 'CafeHome'
    : visibleTabs.includes('CafeSales')
      ? 'CafeSales'
      : visibleTabs.includes('CafeKitchen')
        ? 'CafeKitchen'
        : visibleTabs[0] ?? 'CafeMore';

  const alertProfile =
    profile === 'kitchen'
      ? 'kitchen'
      : profile === 'manager' || profile === 'owner'
        ? 'manager'
        : profile === 'biller'
          ? 'biller'
          : 'other';
  useCafeOrderAlerts(
    alertProfile,
    profile === 'kitchen' || visibleTabs.includes('CafeSales') || cafeCanBilling(user),
    user?.id,
  );

  return (
    <Tab.Navigator
      initialRouteName={initialRoute}
      screenOptions={{
        headerStyle: {
          backgroundColor: paper.colors.surface,
          elevation: 0,
          shadowOpacity: 0,
          borderBottomWidth: 1,
          borderBottomColor: paper.colors.outlineVariant,
        },
        headerTitleStyle: { fontWeight: '800', fontSize: 17 },
        headerTintColor: paper.colors.onSurface,
        tabBarStyle: {
          backgroundColor: paper.colors.surface,
          borderTopColor: paper.colors.outlineVariant,
          height: 60,
          paddingBottom: 6,
          paddingTop: 6,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '700' },
        tabBarActiveTintColor: tabAccent.primary,
        tabBarInactiveTintColor: paper.colors.onSurfaceVariant,
      }}
    >
      {registeredTabs.map((tabId) => {
        const meta = CAFE_BOTTOM_TAB_META[tabId];
        const Component = TAB_COMPONENTS[tabId];
        const hiddenFromBar = isCafeTabHiddenFromBar(user, tabId);
        return (
          <Tab.Screen
            key={tabId}
            name={tabId}
            component={Component}
            options={{
              title: meta.headerTitle,
              tabBarLabel: meta.label,
              headerShown: meta.headerShown === false ? false : true,
              ...(hiddenFromBar
                ? {
                    tabBarButton: () => null,
                    tabBarItemStyle: { display: 'none', width: 0, height: 0, overflow: 'hidden' },
                  }
                : {}),
              tabBarIcon: ({ color, size }) => (
                <MaterialIcon name={meta.icon as MaterialIconName} color={color} size={size} />
              ),
            }}
          />
        );
      })}
    </Tab.Navigator>
  );
}
