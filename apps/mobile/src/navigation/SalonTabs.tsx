import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SalonHomeScreen } from '../screens/salon/SalonHomeScreen';
import { SalonCalendarScreen } from '../screens/salon/SalonCalendarScreen';
import { SalonClientsScreen } from '../screens/salon/SalonClientsScreen';
import { SalonBillingScreen } from '../screens/salon/SalonBillingScreen';
import { ProfileScreen } from '../screens/shared/ProfileScreen';
import { useTabOptions } from './useTabOptions';
import { SalonTabParamList } from './types';

const Tab = createBottomTabNavigator<SalonTabParamList>();

export function SalonTabs() {
  const opts = useTabOptions();
  return (
    <Tab.Navigator screenOptions={opts}>
      <Tab.Screen name="SalonHome" component={SalonHomeScreen} options={{ title: 'Desk' }} />
      <Tab.Screen name="SalonCalendar" component={SalonCalendarScreen} options={{ title: 'Calendar' }} />
      <Tab.Screen name="SalonClients" component={SalonClientsScreen} options={{ title: 'Clients' }} />
      <Tab.Screen name="SalonBilling" component={SalonBillingScreen} options={{ title: 'Billing' }} />
      <Tab.Screen name="SalonProfile" component={ProfileScreen} options={{ title: 'Account' }} />
    </Tab.Navigator>
  );
}
