/**
 * PosNavigator.tsx: mount this as one screen in your root stack: <Stack.Screen name="Pos" component={PosFlow} />.
 * Flow: Pos (items) -> customer sheet -> Review -> payment sheet -> Print. Bills is reachable from the Sell/Bills switch.
 */
import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { PosProvider } from './store';
import { PosScreen } from './PosScreen';
import { ReviewScreen } from './ReviewScreen';
import { ThermalPrint } from './ThermalPrint';
import { BillsScreen } from './BillsScreen';

const Stack = createNativeStackNavigator();

export function PosFlow() {
  return (
    <PosProvider>
      <Stack.Navigator screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
        <Stack.Screen name="PosHome" component={PosScreen} />
        <Stack.Screen name="Review" component={ReviewScreen} />
        <Stack.Screen name="Print" component={ThermalPrint} options={{ animation: 'slide_from_bottom', gestureEnabled: false }} />
        <Stack.Screen name="Bills" component={BillsScreen} options={{ animation: 'fade' }} />
      </Stack.Navigator>
    </PosProvider>
  );
}
