// Where to plug it in (React Navigation v6/v7). Keep your existing screens; only the tabBar prop is new.
import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { BillerTabBar } from './BillerTabBar';

const Tab = createBottomTabNavigator();
export function BillerTabs() {
  return (
    <Tab.Navigator tabBar={props => <BillerTabBar {...props} />} screenOptions={{ headerShown: false }}>
      <Tab.Screen name="Home" component={require('../screens/BillerHome').default} />
      <Tab.Screen name="Profile" component={require('../screens/MyProfile').default} />
      <Tab.Screen name="Reports" component={require('../screens/Reports').default} />
      <Tab.Screen name="More" component={require('../screens/More').default} />
      {/* 'Sales' (New bill / POS) lives in the parent stack, NOT in the tabs, so the bar hides while billing. */}
    </Tab.Navigator>);
}
