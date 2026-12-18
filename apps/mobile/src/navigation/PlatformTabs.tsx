import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { TenantListScreen } from '../screens/TenantListScreen';
import { ProfileScreen } from '../screens/shared/ProfileScreen';
import { useTabOptions } from './useTabOptions';
import { PlatformTabParamList } from './types';

const Tab = createBottomTabNavigator<PlatformTabParamList>();

export function PlatformTabs() {
  const opts = useTabOptions();
  return (
    <Tab.Navigator screenOptions={opts}>
      <Tab.Screen name="PlatformTenants" component={TenantListScreen} options={{ title: 'Tenants' }} />
      <Tab.Screen name="PlatformProfile" component={ProfileScreen} options={{ title: 'Account' }} />
    </Tab.Navigator>
  );
}
