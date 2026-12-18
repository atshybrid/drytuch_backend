import React from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { CompositeNavigationProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Button, Surface, Text, useTheme } from 'react-native-paper';
import { useAuth } from '../../lib/auth-context';
import { useTradeDepotDesk } from '../../lib/depot-context';
import {
  MFG_DASH,
  ManagerHubCardGrid,
  ManagerTabHeader,
} from '../../components/manufacturing/branch-manager-dashboard';
import { MoreTabScroll } from '../../components/manufacturing/more-tab-scroll';
import { spacing } from '../../theme/design-tokens';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import type { DepotStackParamList, DepotTabParamList } from '../../navigation/types';

export function DepotMoreScreen() {
  const { logout, user } = useAuth();
  const { desk } = useTradeDepotDesk();
  const navigation = useNavigation<
    CompositeNavigationProp<
      BottomTabNavigationProp<DepotTabParamList>,
      NativeStackNavigationProp<DepotStackParamList>
    >
  >();
  const theme = useTheme();

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <MoreTabScroll>
        <ManagerTabHeader
          title="More"
          subtitle={user?.fullName ?? 'Depot admin'}
          branchName={desk?.legalEntity?.legalName}
        />

        {desk ? (
          <View style={{ paddingHorizontal: spacing.lg, marginBottom: spacing.md }}>
            <Surface
              style={{
                borderRadius: 16,
                padding: spacing.lg,
                borderWidth: 1,
                borderColor: TRADE_DESK.border,
                backgroundColor: TRADE_DESK.card,
              }}
              elevation={0}
            >
              <Text variant="titleMedium" style={{ fontWeight: '700' }}>
                {desk.warehouse.name}
              </Text>
              <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant, marginTop: 4 }}>
                {desk.warehouse.code} · {desk.retailBranches.length} retail outlets
              </Text>
            </Surface>
          </View>
        ) : null}

        <ManagerHubCardGrid
          title="Stock & logistics"
          items={[
            {
              id: 'stock',
              title: 'Depot & outlets',
              description: 'On-hand · outlet godowns · factory order',
              icon: 'cube-outline',
              iconColor: MFG_DASH.stock,
              onPress: () => navigation.navigate('DepotStock'),
            },
            {
              id: 'xfer',
              title: 'Transfers',
              description: 'Receive from plant · send to branches',
              icon: 'truck-outline',
              iconColor: MFG_DASH.alert,
              onPress: () => navigation.navigate('DepotTransfers'),
            },
          ]}
        />

        <ManagerHubCardGrid
          title="Company desk"
          items={[
            {
              id: 'req',
              title: 'Branch requests',
              description: 'Same as Requests tab — approve outlets',
              icon: 'truck-delivery-outline',
              iconColor: MFG_DASH.alert,
              onPress: () => navigation.navigate('DepotTabs', { screen: 'DepotBranches' }),
            },
            {
              id: 'exp',
              title: 'Expenses',
              description: 'Company spends & approvals',
              icon: 'wallet-outline',
              iconColor: MFG_DASH.cash,
              onPress: () => navigation.navigate('DepotExpenses'),
            },
            {
              id: 'ops',
              title: 'Fleet & hygiene',
              description: 'All outlets monitoring',
              icon: 'car-outline',
              iconColor: MFG_DASH.stock,
              onPress: () => navigation.navigate('DepotOpsMonitor'),
            },
          ]}
        />

        <View style={{ paddingHorizontal: spacing.lg, marginTop: spacing.xl }}>
          <Button mode="outlined" onPress={() => void logout()} textColor={TRADE_DESK.alert}>
            Sign out
          </Button>
        </View>
      </MoreTabScroll>
    </View>
  );
}
