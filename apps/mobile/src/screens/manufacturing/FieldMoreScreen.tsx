import React from 'react';
import { ScrollView, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../lib/auth-context';
import { useFieldDesk } from '../../lib/field-context';
import {
  MFG_DASH,
  ManagerHubCardGrid,
  ManagerTabHeader,
} from '../../components/manufacturing/branch-manager-dashboard';
import { mfgCanLeaveSelf } from '../../lib/branch-permissions';
import { getUserPermissions } from '../../lib/branch-permissions';
import type { FieldStackParamList } from '../../navigation/types';
import { spacing } from '../../theme/design-tokens';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import { PrimaryButton } from '../../components/ui';

export function FieldMoreScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<FieldStackParamList>>();
  const { user, logout } = useAuth();
  const { desk } = useFieldDesk();
  const permissions = getUserPermissions(user);
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xxl }}>
        <ManagerTabHeader
          title="More"
          subtitle={desk?.employee.fullName ?? user?.fullName ?? 'Field rep'}
          branchName={desk?.employee.legalEntityName ?? undefined}
        />

        <ManagerHubCardGrid
          title="Field tools"
          items={[
            {
              id: 'van',
              title: 'Van stock',
              description: desk?.warehouse?.code ?? 'Load & receive',
              icon: 'cube-outline',
              iconColor: '#059669',
              onPress: () => navigation.navigate('FieldVanStock'),
            },
            {
              id: 'vehicle',
              title: 'Vehicle & odometer',
              description: desk?.vehicle?.registrationNo ?? 'Not assigned',
              icon: 'car-outline',
              iconColor: MFG_DASH.sales,
              onPress: () => navigation.navigate('FieldOdometer'),
            },
            {
              id: 'printer',
              title: 'Thermal printer',
              description: '58mm Bluetooth receipt',
              icon: 'printer-outline',
              iconColor: '#1565C0',
              onPress: () => navigation.navigate('FieldPrinterSettings'),
            },
            {
              id: 'cash',
              title: 'Cash handover',
              description: 'Deposit physical cash to company',
              icon: 'cash-multiple',
              iconColor: '#D97706',
              onPress: () => navigation.navigate('FieldCashHandover'),
            },
            {
              id: 'att',
              title: 'My attendance',
              description: 'Check-in / check-out',
              icon: 'calendar-check-outline',
              iconColor: '#1565C0',
              onPress: () => navigation.navigate('FieldSelfAttendance'),
            },
            ...(mfgCanLeaveSelf(permissions)
              ? [
                  {
                    id: 'leave',
                    title: 'My leave',
                    description: 'Apply & balance',
                    icon: 'calendar-outline' as const,
                    iconColor: '#7C3AED',
                    onPress: () => navigation.navigate('FieldMyLeave'),
                  },
                ]
              : []),
          ]}
        />

        <View style={{ paddingHorizontal: spacing.lg, marginTop: spacing.lg }}>
          <PrimaryButton label="Sign out" onPress={() => void logout()} />
          <Text style={{ marginTop: spacing.sm, textAlign: 'center', color: TRADE_DESK.muted, fontSize: 12 }}>
            {desk?.warehouse ? `Stock: ${desk.warehouse.name}` : 'Warehouse not linked'}
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}
