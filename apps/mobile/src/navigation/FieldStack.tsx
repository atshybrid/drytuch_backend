import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import type { FieldStackParamList } from './types';
import { FieldTabs } from './FieldTabs';
import { BranchFieldVisitsScreen } from '../screens/manufacturing/BranchFieldVisitsScreen';
import { FieldNewSaleScreen } from '../screens/manufacturing/FieldNewSaleScreen';
import { FieldCashHandoverScreen } from '../screens/manufacturing/FieldCashHandoverScreen';
import { FieldOdometerScreen } from '../screens/manufacturing/FieldOdometerScreen';
import { FieldFleetOdometerScreen } from '../screens/manufacturing/FieldFleetOdometerScreen';
import { FieldVanStockScreen } from '../screens/manufacturing/FieldVanStockScreen';
import { FieldPrinterSettingsScreen } from '../screens/manufacturing/FieldPrinterSettingsScreen';
import { LoadingState } from '../components/ui';
import { useFieldDesk } from '../lib/field-context';

const Stack = createNativeStackNavigator<FieldStackParamList>();

export function FieldStack() {
  const { loading, desk } = useFieldDesk();
  if (loading && !desk) return <LoadingState message="Loading field desk…" />;

  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="FieldTabs" component={FieldTabs} />
      <Stack.Screen name="FieldVisits" component={BranchFieldVisitsScreen} />
      <Stack.Screen name="FieldNewSale" component={FieldNewSaleScreen} />
      <Stack.Screen name="FieldCashHandover" component={FieldCashHandoverScreen} />
      <Stack.Screen name="FieldOdometer" component={FieldOdometerScreen} />
      <Stack.Screen
        name="FieldFleetOdometer"
        component={FieldFleetOdometerScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="BranchEmployeeFace"
        getComponent={() => require('../screens/manufacturing/BranchEmployeeFaceScreen').BranchEmployeeFaceScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="BranchFacePunch"
        getComponent={() => require('../screens/manufacturing/BranchFacePunchScreen').BranchFacePunchScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="FieldSelfAttendance"
        getComponent={() => require('../screens/manufacturing/FieldSelfAttendanceScreen').FieldSelfAttendanceScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="FieldMyLeave"
        getComponent={() => require('../screens/manufacturing/BranchMyLeaveScreen').BranchMyLeaveScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen name="FieldVanStock" component={FieldVanStockScreen} />
      <Stack.Screen
        name="FieldPrinterSettings"
        component={FieldPrinterSettingsScreen}
        options={{ headerShown: true, title: 'Thermal printer' }}
      />
    </Stack.Navigator>
  );
}
