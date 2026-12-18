import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useTabOptions } from './useTabOptions';
import type { FieldTabParamList } from './types';
import { FieldHomeScreen } from '../screens/manufacturing/FieldHomeScreen';
import { BranchFieldVisitsScreen } from '../screens/manufacturing/BranchFieldVisitsScreen';
import { FieldNewSaleScreen } from '../screens/manufacturing/FieldNewSaleScreen';
import { FieldCollectScreen } from '../screens/manufacturing/FieldCollectScreen';
import { FieldMoreScreen } from '../screens/manufacturing/FieldMoreScreen';
import { MfgIcon } from '../components/mfg-icons';
import { BranchTabBar } from './BranchTabBar';

const Tab = createBottomTabNavigator<FieldTabParamList>();

function TabIcon({ name, focused }: { name: 'home' | 'map' | 'receipt' | 'wallet' | 'more'; focused: boolean }) {
  const opts = useTabOptions();
  const color = focused ? opts.tabBarActiveTintColor : opts.tabBarInactiveTintColor;
  return <MfgIcon name={name} size={20} color={color} />;
}

export function FieldTabs() {
  const opts = useTabOptions();
  return (
    <Tab.Navigator tabBar={(props) => <BranchTabBar {...props} />} screenOptions={{ ...opts, headerShown: false }}>
      <Tab.Screen
        name="FieldHome"
        component={FieldHomeScreen}
        options={{
          title: 'Today',
          tabBarIcon: ({ focused }) => <TabIcon name="home" focused={focused} />,
        }}
      />
      <Tab.Screen
        name="FieldVisits"
        component={BranchFieldVisitsScreen}
        options={{
          title: 'Visits',
          tabBarIcon: ({ focused }) => <TabIcon name="map" focused={focused} />,
        }}
      />
      <Tab.Screen
        name="FieldSale"
        component={FieldNewSaleScreen}
        options={{
          title: 'Sale',
          tabBarIcon: ({ focused }) => <TabIcon name="receipt" focused={focused} />,
        }}
      />
      <Tab.Screen
        name="FieldCollect"
        component={FieldCollectScreen}
        options={{
          title: 'Collect',
          tabBarIcon: ({ focused }) => <TabIcon name="wallet" focused={focused} />,
        }}
      />
      <Tab.Screen
        name="FieldMore"
        component={FieldMoreScreen}
        options={{
          title: 'More',
          tabBarIcon: ({ focused }) => <TabIcon name="more" focused={focused} />,
        }}
      />
    </Tab.Navigator>
  );
}
