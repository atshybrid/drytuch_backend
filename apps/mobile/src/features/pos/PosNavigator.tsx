/**
 * Inner stack: items → review → print → bills (PosProvider lives in branch-pos-sale-entry).
 */
import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { PosScreen } from './PosScreen';
import { ReviewScreen } from './ReviewScreen';
import { ThermalPrint } from './ThermalPrint';
import { BillsScreen } from './BillsScreen';
import { UpiCollectScreen } from './UpiCollectScreen';

const Stack = createNativeStackNavigator();

export function PosFlow() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
      <Stack.Screen name="PosHome" component={PosScreen} />
      <Stack.Screen
        name="Review"
        component={ReviewScreen}
        options={{ animation: 'fade_from_bottom', animationDuration: 200 }}
      />
      <Stack.Screen
        name="UpiCollect"
        component={UpiCollectScreen}
        options={{ animation: 'slide_from_bottom', gestureEnabled: false }}
      />
      <Stack.Screen name="Print" component={ThermalPrint} options={{ animation: 'slide_from_bottom', gestureEnabled: false }} />
      <Stack.Screen name="Bills" component={BillsScreen} options={{ animation: 'fade' }} />
    </Stack.Navigator>
  );
}
