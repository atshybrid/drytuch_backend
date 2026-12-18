import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import type { AuditorStackParamList } from './types';
import { AuditorTabs } from './AuditorTabs';
import { LoadingState } from '../components/ui';
import { useAuditorDesk } from '../lib/auditor-context';
import { AuditorAuditDetailScreen } from '../screens/manufacturing/AuditorAuditDetailScreen';
import { AuditorAttendanceScreen } from '../screens/manufacturing/AuditorAttendanceScreen';
import { BranchMyLeaveScreen } from '../screens/manufacturing/BranchMyLeaveScreen';

const Stack = createNativeStackNavigator<AuditorStackParamList>();

export function AuditorStack() {
  const { loading } = useAuditorDesk();
  if (loading) return <LoadingState message="Loading auditor desk…" />;

  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: '#065F46' },
        headerTintColor: '#fff',
        headerTitleStyle: { fontWeight: '700' },
      }}
    >
      <Stack.Screen name="AuditorTabs" component={AuditorTabs} options={{ headerShown: false }} />
      <Stack.Screen name="AuditorAuditDetail" component={AuditorAuditDetailScreen} options={{ title: 'Stock count' }} />
      <Stack.Screen name="AuditorAttendance" component={AuditorAttendanceScreen} options={{ headerShown: false }} />
      <Stack.Screen name="AuditorMyLeave" component={BranchMyLeaveScreen} options={{ headerShown: false }} />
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
    </Stack.Navigator>
  );
}
