import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useTabOptions } from './useTabOptions';
import type { DepotTabParamList } from './types';
import { DepotHomeScreen } from '../screens/manufacturing/DepotHomeScreen';
import { DepotStockScreen } from '../screens/manufacturing/DepotStockScreen';
import { DepotPurchaseScreen } from '../screens/manufacturing/DepotPurchaseScreen';
import { DepotBranchesTabScreen } from '../screens/manufacturing/DepotBranchesTabScreen';
import { DepotMonitorTabScreen } from '../screens/manufacturing/DepotMonitorTabScreen';
import { DockProvider } from '../features/manager-pulse/hive-dock';
import { BranchBottomTabBar } from '../features/nav/branch-bottom-tab-bar';
import { useTradeDepotDesk } from '../lib/depot-context';

const Tab = createBottomTabNavigator<DepotTabParamList>();

export function DepotTabs() {
  const opts = useTabOptions();
  const { desk } = useTradeDepotDesk();
  const pendingReq = desk?.summary.pendingBranchStockRequests ?? 0;
  const openPo = desk?.summary.openInterCompanyOrders ?? 0;
  const inward = desk?.summary.incomingToReceive ?? 0;
  const purchaseBadge = inward > 0 ? inward : openPo > 0 ? openPo : 0;
  const monitorBadge = (desk?.summary.openTransfers ?? 0) + pendingReq;

  return (
    <DockProvider>
      <Tab.Navigator
        tabBar={(props) => (
          <BranchBottomTabBar
            {...props}
            variant="bar"
            homeIcon="chart"
            badges={{
              ...(purchaseBadge > 0 ? { DepotPurchase: purchaseBadge } : {}),
              ...(pendingReq > 0 ? { DepotBranches: pendingReq } : {}),
              ...(monitorBadge > 0 ? { DepotMonitor: monitorBadge } : {}),
            }}
          />
        )}
        screenOptions={{
          ...opts,
          headerShown: false,
          tabBarStyle: { display: 'none', height: 0 },
        }}
      >
        <Tab.Screen name="DepotHome" component={DepotHomeScreen} options={{ title: 'Home' }} />
        <Tab.Screen name="DepotStock" component={DepotStockScreen} options={{ title: 'Stock' }} />
        <Tab.Screen name="DepotPurchase" component={DepotPurchaseScreen} options={{ title: 'Purchase' }} />
        <Tab.Screen name="DepotBranches" component={DepotBranchesTabScreen} options={{ title: 'Branches' }} />
        <Tab.Screen name="DepotMonitor" component={DepotMonitorTabScreen} options={{ title: 'Monitor' }} />
      </Tab.Navigator>
    </DockProvider>
  );
}
