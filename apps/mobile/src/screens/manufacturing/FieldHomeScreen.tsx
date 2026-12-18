import React, { useCallback } from 'react';
import { RefreshControl, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Button, Text, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ManagerDashboardScroll,
  ManagerHubSection,
  ManagerKpiMatrix,
  MFG_DASH,
} from '../../components/manufacturing/branch-manager-dashboard';
import {
  FieldBeatCard,
  FieldDeskAlerts,
  FieldRouteHint,
  FieldSaleActionGrid,
  FieldVanStockBanner,
  FieldVehicleChip,
} from '../../components/manufacturing/field-desk-ui';
import { BillerDashboardHeader } from '../../components/manufacturing/biller-desk-ui';
import { EmptyState, LoadingState } from '../../components/ui';
import { useFieldDesk } from '../../lib/field-context';
import { formatInr, todayIso } from '../../lib/format';
import { spacing } from '../../theme/design-tokens';
import type { FieldStackParamList, FieldTabParamList } from '../../navigation/types';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { CompositeNavigationProp } from '@react-navigation/native';
import { useAuth } from '../../lib/auth-context';

export function FieldHomeScreen() {
  const { desk, routeToday, nextRouteStop, loading, error, refresh } = useFieldDesk();
  const { user } = useAuth();
  const navigation = useNavigation<
    CompositeNavigationProp<
      BottomTabNavigationProp<FieldTabParamList>,
      NativeStackNavigationProp<FieldStackParamList>
    >
  >();
  const tabNav = navigation;
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [refreshing, setRefreshing] = React.useState(false);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  }, [refresh]);

  if (loading && !desk) return <LoadingState message="Loading field desk…" />;
  if (error && !desk) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.background, padding: spacing.xl, paddingTop: insets.top }}>
        <Text variant="headlineSmall" style={{ fontWeight: '800' }}>Field desk</Text>
        <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant, marginTop: spacing.md, lineHeight: 22 }}>
          {error}
        </Text>
        <Button mode="contained" onPress={() => void refresh()} style={{ marginTop: spacing.lg }}>
          Retry
        </Button>
      </View>
    );
  }
  if (!desk) {
    return <EmptyState message="No field profile — ask HR: Field rep role + legal entity + warehouse." />;
  }

  const t = desk.today;
  const displayDate = todayIso();
  const routeMessage = !routeToday?.route
    ? (routeToday?.message ??
        'No route scheduled for today — ask admin to assign a beat or check schedule days.')
    : null;

  return (
    <ManagerDashboardScroll
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} />}
    >
      <BillerDashboardHeader
        name={desk.employee.fullName ?? user?.fullName ?? 'Field rep'}
        branchName={desk.employee.legalEntityName ?? user?.tenant?.businessName ?? 'Company'}
        contextLine={
          desk.warehouse
            ? `${desk.warehouse.code} · ${desk.warehouse.name}`
            : 'Field sales · assign van warehouse in HR'
        }
      />

      <ManagerKpiMatrix
        displayDate={displayDate}
        items={[
          {
            key: 'visits',
            label: 'Visits',
            value: String(t.visitPunchCount ?? 0),
            icon: 'map-marker-check-outline',
            color: MFG_DASH.sales,
            onPress: () => tabNav.navigate('FieldVisits'),
          },
          {
            key: 'sales',
            label: 'Sales today',
            value: formatInr(t.salesTotal ?? 0),
            icon: 'chart-line',
            color: '#1565C0',
            onPress: () => tabNav.navigate('FieldSale'),
          },
          {
            key: 'dues',
            label: 'Open dues',
            value: formatInr(t.balanceDueTotal ?? 0),
            icon: 'clock-outline',
            color: '#D97706',
            onPress: () => tabNav.navigate('FieldCollect'),
          },
          {
            key: 'bills',
            label: 'Bills today',
            value: String(t.billCount ?? 0),
            icon: 'receipt',
            color: '#059669',
          },
        ]}
      />

      <FieldDeskAlerts
        pendingApprovals={t.pendingPaymentApprovals ?? 0}
        cashHandover={desk.pendingCashHandover}
      />

      {routeToday?.route && routeToday.progress ? (
        <FieldBeatCard
          routeToday={routeToday}
          nextStop={nextRouteStop}
          onOpenVisits={() => tabNav.navigate('FieldVisits')}
        />
      ) : routeMessage ? (
        <FieldRouteHint message={routeMessage} />
      ) : null}

      {desk.warehouse ? (
        <FieldVanStockBanner
          warehouseName={desk.warehouse.name}
          warehouseCode={desk.warehouse.code}
          onPress={() => navigation.navigate('FieldVanStock')}
        />
      ) : null}

      <FieldSaleActionGrid
        openBillCount={t.openBillCount ?? 0}
        onB2B={() => tabNav.navigate('FieldSale', { saleKind: 'B2B' })}
        onB2C={() => tabNav.navigate('FieldSale', { saleKind: 'B2C' })}
        onCollect={() => tabNav.navigate('FieldCollect')}
        onVanStock={() => navigation.navigate('FieldVanStock')}
      />

      <ManagerHubSection
        title="Today's work"
        items={[
          {
            id: 'punch',
            title: 'Shop visit punch',
            description: 'GPS + face at assigned shops',
            icon: 'map-marker-check',
            iconColor: theme.colors.primary,
            onPress: () => tabNav.navigate('FieldVisits'),
          },
          {
            id: 'field-sale',
            title: 'B2B shop billing',
            description: 'Credit / party · same as web trade',
            icon: 'store-outline',
            iconColor: '#059669',
            onPress: () => tabNav.navigate('FieldSale', { saleKind: 'B2B' }),
          },
          {
            id: 'collect',
            title: 'Collect dues',
            description:
              (t.openBillCount ?? 0) > 0 ? `${t.openBillCount} open bill(s)` : 'Party ledger · mode-wise',
            icon: 'cash-multiple',
            iconColor: '#D97706',
            onPress: () => tabNav.navigate('FieldCollect'),
          },
        ]}
      />

      {desk.vehicle ? (
        <FieldVehicleChip
          registrationNo={desk.vehicle.registrationNo}
          odometerKm={desk.vehicle.currentOdometerKm}
        />
      ) : null}

      <View style={{ height: insets.bottom + spacing.xl }} />
    </ManagerDashboardScroll>
  );
}
