import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useTabOptions } from './useTabOptions';
import type { AuditorTabParamList } from './types';
import { AuditorHomeScreen } from '../screens/manufacturing/AuditorHomeScreen';
import { AuditorBranchesScreen } from '../screens/manufacturing/AuditorBranchesScreen';
import { AuditorMyAuditsScreen } from '../screens/manufacturing/AuditorMyAuditsScreen';
import { AuditorTravelScreen } from '../screens/manufacturing/AuditorTravelScreen';
import { ProfileScreen } from '../screens/shared/ProfileScreen';
import { MfgIcon } from '../components/mfg-icons';
import { BranchTabBar } from './BranchTabBar';

const Tab = createBottomTabNavigator<AuditorTabParamList>();

function TabIcon({
  name,
  focused,
}: {
  name: 'home' | 'business' | 'document' | 'wallet' | 'person';
  focused: boolean;
}) {
  const opts = useTabOptions();
  const color = focused ? opts.tabBarActiveTintColor : opts.tabBarInactiveTintColor;
  return <MfgIcon name={name} size={20} color={color} />;
}

export function AuditorTabs() {
  const opts = useTabOptions();
  return (
    <Tab.Navigator tabBar={(props) => <BranchTabBar {...props} />} screenOptions={{ ...opts, headerShown: false }}>
      <Tab.Screen
        name="AuditorHome"
        component={AuditorHomeScreen}
        options={{
          title: 'Today',
          tabBarIcon: ({ focused }) => <TabIcon name="home" focused={focused} />,
        }}
      />
      <Tab.Screen
        name="AuditorBranches"
        component={AuditorBranchesScreen}
        options={{
          title: 'Branches',
          tabBarIcon: ({ focused }) => <TabIcon name="business" focused={focused} />,
        }}
      />
      <Tab.Screen
        name="AuditorMyAudits"
        component={AuditorMyAuditsScreen}
        options={{
          title: 'Audits',
          tabBarIcon: ({ focused }) => <TabIcon name="document" focused={focused} />,
        }}
      />
      <Tab.Screen
        name="AuditorTravel"
        component={AuditorTravelScreen}
        options={{
          title: 'TA/DA',
          tabBarIcon: ({ focused }) => <TabIcon name="wallet" focused={focused} />,
        }}
      />
      <Tab.Screen
        name="AuditorProfile"
        component={ProfileScreen}
        options={{
          title: 'Profile',
          tabBarIcon: ({ focused }) => <TabIcon name="person" focused={focused} />,
        }}
      />
    </Tab.Navigator>
  );
}
