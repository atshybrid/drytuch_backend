import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { WorkspaceHomeScreen } from '../screens/workspace/WorkspaceHomeScreen';
import { WorkspaceUnitsScreen } from '../screens/workspace/WorkspaceUnitsScreen';
import { WorkspaceLeasesScreen } from '../screens/workspace/WorkspaceLeasesScreen';
import { WorkspaceBillingScreen } from '../screens/workspace/WorkspaceBillingScreen';
import { ProfileScreen } from '../screens/shared/ProfileScreen';
import { useTabOptions } from './useTabOptions';
import { WorkspaceTabParamList } from './types';

const Tab = createBottomTabNavigator<WorkspaceTabParamList>();

export function WorkspaceTabs() {
  const opts = useTabOptions();
  return (
    <Tab.Navigator screenOptions={opts}>
      <Tab.Screen name="WorkspaceHome" component={WorkspaceHomeScreen} options={{ title: 'Desk' }} />
      <Tab.Screen name="WorkspaceUnits" component={WorkspaceUnitsScreen} options={{ title: 'Units' }} />
      <Tab.Screen name="WorkspaceLeases" component={WorkspaceLeasesScreen} options={{ title: 'Leases' }} />
      <Tab.Screen name="WorkspaceBilling" component={WorkspaceBillingScreen} options={{ title: 'Billing' }} />
      <Tab.Screen name="WorkspaceProfile" component={ProfileScreen} options={{ title: 'Account' }} />
    </Tab.Navigator>
  );
}
