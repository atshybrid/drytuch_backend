import React, { useCallback, useState } from 'react';
import { Pressable, RefreshControl, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { CompositeNavigationProp } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ManagerTabHeader } from '../../components/manufacturing/branch-manager-dashboard';
import { TRADE_DESK, tradeDeskScreenStyle } from '../../components/branch-trade-dashboard-ui';
import { LoadingState, Screen } from '../../components/ui';
import { useAuditorDesk } from '../../lib/auditor-context';
import { spacing } from '../../theme/design-tokens';
import type { AuditorStackParamList, AuditorTabParamList } from '../../navigation/types';

type AuditorHomeNav = CompositeNavigationProp<
  BottomTabNavigationProp<AuditorTabParamList, 'AuditorHome'>,
  NativeStackNavigationProp<AuditorStackParamList>
>;

export function AuditorHomeScreen() {
  const { desk, loading, error, refresh } = useAuditorDesk();
  const nav = useNavigation<AuditorHomeNav>();
  const [refreshing, setRefreshing] = useState(false);

  useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));

  if (loading && !desk) return <LoadingState message="Loading auditor desk…" />;
  if (!desk) {
    return (
      <Screen scroll>
        <Text style={{ color: TRADE_DESK.text }}>{error ?? 'No auditor profile'}</Text>
      </Screen>
    );
  }

  return (
    <Screen
      scroll
      style={tradeDeskScreenStyle()}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            refresh().finally(() => setRefreshing(false));
          }}
        />
      }
    >
      <ManagerTabHeader title="Branch audit" subtitle={desk.employee.fullName} branchName={desk.employee.employeeCode} />
      <View style={{ padding: spacing.lg, gap: spacing.md }}>
        <View style={{ backgroundColor: TRADE_DESK.card, borderRadius: 14, padding: spacing.md }}>
          <Text style={{ color: TRADE_DESK.muted, fontSize: 12 }}>Open audits</Text>
          <Text style={{ color: TRADE_DESK.text, fontSize: 28, fontWeight: '700' }}>{desk.openAudits}</Text>
        </View>
        <Pressable
          onPress={() => nav.navigate('AuditorBranches')}
          style={{ backgroundColor: '#059669', borderRadius: 12, padding: spacing.md }}
        >
          <Text style={{ color: '#fff', fontWeight: '700', textAlign: 'center' }}>Visit branch & start audit</Text>
        </Pressable>
        <Pressable
          onPress={() => nav.navigate('AuditorAttendance')}
          style={{ backgroundColor: TRADE_DESK.card, borderRadius: 12, padding: spacing.md, borderWidth: 1, borderColor: TRADE_DESK.border }}
        >
          <Text style={{ color: TRADE_DESK.text, fontWeight: '600', textAlign: 'center' }}>My attendance</Text>
        </Pressable>
      </View>
    </Screen>
  );
}
