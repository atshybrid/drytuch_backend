import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { ErpHomeScreen } from '../screens/erp/ErpHomeScreen';
import { ErpCatalogScreen } from '../screens/erp/ErpCatalogScreen';
import { ErpPartnersScreen } from '../screens/erp/ErpPartnersScreen';
import { ProfileScreen } from '../screens/shared/ProfileScreen';
import { useTabOptions } from './useTabOptions';
import { ErpTabParamList } from './types';

const Tab = createBottomTabNavigator<ErpTabParamList>();

export function ErpTabs() {
  const opts = useTabOptions();
  return (
    <Tab.Navigator screenOptions={opts}>
      <Tab.Screen name="ErpHome" component={ErpHomeScreen} options={{ title: 'Home' }} />
      <Tab.Screen name="ErpCatalog" component={ErpCatalogScreen} options={{ title: 'Catalog' }} />
      <Tab.Screen name="ErpPartners" component={ErpPartnersScreen} options={{ title: 'Partners' }} />
      <Tab.Screen name="ErpProfile" component={ProfileScreen} options={{ title: 'Account' }} />
    </Tab.Navigator>
  );
}
