import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import type { DepotStackParamList } from './types';
import { DepotTabs } from './DepotTabs';
import { LoadingState } from '../components/ui';
import { useTradeDepotDesk } from '../lib/depot-context';
import { DepotExpensesScreen } from '../screens/manufacturing/DepotExpensesScreen';
import { DepotNewExpenseScreen } from '../screens/manufacturing/DepotNewExpenseScreen';
import { DepotOpsMonitorScreen } from '../screens/manufacturing/DepotOpsMonitorScreen';
import { DepotOutletStockScreen } from '../screens/manufacturing/DepotOutletStockScreen';
import { DepotChildGateScreen } from '../screens/manufacturing/DepotChildGateScreen';
import { DepotTransfersScreen } from '../screens/manufacturing/DepotTransfersScreen';
import { DepotMoreScreen } from '../screens/manufacturing/DepotMoreScreen';

const Stack = createNativeStackNavigator<DepotStackParamList>();

export function DepotStack() {
  const { loading, desk } = useTradeDepotDesk();
  if (loading && !desk) return <LoadingState message="Loading depot desk…" />;

  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="DepotTabs" component={DepotTabs} />
      <Stack.Screen name="DepotMore" component={DepotMoreScreen} />
      <Stack.Screen name="DepotTransfers" component={DepotTransfersScreen} />
      <Stack.Screen name="DepotExpenses" component={DepotExpensesScreen} />
      <Stack.Screen name="DepotNewExpense" component={DepotNewExpenseScreen} />
      <Stack.Screen name="DepotOpsMonitor" component={DepotOpsMonitorScreen} />
      <Stack.Screen name="DepotOutletStock" component={DepotOutletStockScreen} />
      <Stack.Screen name="DepotChildGate" component={DepotChildGateScreen} />
    </Stack.Navigator>
  );
}
