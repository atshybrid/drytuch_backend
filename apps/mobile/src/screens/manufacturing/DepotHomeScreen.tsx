import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcon } from '../../components/material-icon';
import { EmptyState, LoadingState } from '../../components/ui';
import { useTradeDepotDesk } from '../../lib/depot-context';
import { useAuth } from '../../lib/auth-context';
import { useDepotFactoryPos } from '../../lib/use-depot-factory-pos';
import { formatInr } from '../../lib/format';
import { spacing } from '../../theme/design-tokens';
import { BOTTOM_NAV_SCROLL_PAD } from '../../features/nav/bottom-nav-tokens';
import type { DepotTabParamList, DepotStackParamList } from '../../navigation/types';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { CompositeNavigationProp } from '@react-navigation/native';
import Animated from 'react-native-reanimated';
import {
  DepotFactoryFlowGuide,
  DepotNeedsActionCard,
  DepotQuickActions,
  DepotStatGrid,
} from '../../components/manufacturing/depot-child-ui';
import { TRADE_DESK, tradeDeskScreenStyle } from '../../theme/mfg-tokens';

export function DepotHomeScreen() {
  const { desk, loading, error, refresh } = useTradeDepotDesk();
  const { user } = useAuth();
  const factoryPos = useDepotFactoryPos();
  const navigation = useNavigation<
    CompositeNavigationProp<
      BottomTabNavigationProp<DepotTabParamList>,
      NativeStackNavigationProp<DepotStackParamList>
    >
  >();
  const insets = useSafeAreaInsets();
  const [refreshing, setRefreshing] = useState(false);

  const companyName = user?.tenant?.businessName ?? 'Your company';
  const depotLine = desk
    ? `${desk.legalEntity?.legalName ?? desk.employee.legalEntityName ?? companyName} — ${desk.warehouse.name}`
    : companyName;

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([refresh(), factoryPos.refresh()]);
    setRefreshing(false);
  }, [refresh, factoryPos]);

  const actionItems = useMemo(() => {
    if (!desk) return [];
    const s = desk.summary;
    const items: Array<{ id: string; title: string; subtitle: string; tone?: 'warn' | 'info' }> = [];

    const inwardCount = factoryPos.stats.needsInward || s.incomingToReceive || 0;
    if (inwardCount > 0) {
      items.push({
        id: 'inward',
        title: `Record factory inward (${inwardCount})`,
        subtitle: 'Purchase → tap PO → qty & damage — depot stock updates',
        tone: 'warn',
      });
    }
    if (factoryPos.stats.waitingTransfer > 0) {
      items.push({
        id: 'wait-xfer',
        title: `${factoryPos.stats.waitingTransfer} PO billed — waiting plant transfer`,
        subtitle: 'Plant must complete stock transfer on web (step 3)',
        tone: 'info',
      });
    }
    if (s.pendingBranchStockRequests > 0) {
      items.push({
        id: 'branch-req',
        title: `${s.pendingBranchStockRequests} outlet stock request${s.pendingBranchStockRequests === 1 ? '' : 's'}`,
        subtitle: 'Branches tab — approve & send to shops',
      });
    }
    if (factoryPos.stats.open > 0 && items.length === 0) {
      items.push({
        id: 'po-track',
        title: `${factoryPos.stats.open} factory PO open`,
        subtitle: 'Track plant bill / transfer on Purchase tab',
      });
    }
    return items;
  }, [desk, factoryPos.stats]);

  if (loading && !desk) return <LoadingState message="Loading depot desk…" />;
  if (error && !desk) {
    return (
      <View style={[tradeDeskScreenStyle(), { flex: 1, padding: spacing.xl, paddingTop: insets.top }]}>
        <Text style={styles.title}>Company depot</Text>
        <Text style={styles.muted}>{error}</Text>
      </View>
    );
  }
  if (!desk) {
    return (
      <EmptyState
        message="Assign Child company stock admin role + child GST legal entity on your employee profile."
      />
    );
  }

  const s = desk.summary;
  const name = desk.employee.fullName ?? user?.fullName ?? 'Depot admin';

  const onAction = (id: string) => {
    if (id === 'branch-req') navigation.navigate('DepotBranches');
    else if (id === 'inward') navigation.navigate('DepotPurchase', { filter: 'inward' });
    else navigation.navigate('DepotPurchase');
  };

  return (
    <Animated.ScrollView
      style={[tradeDeskScreenStyle(), { flex: 1 }]}
      contentContainerStyle={{
        paddingTop: insets.top + spacing.sm,
        paddingBottom: insets.bottom + spacing.lg + BOTTOM_NAV_SCROLL_PAD,
      }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} />}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.head}>
        <View style={{ flex: 1 }}>
          <Text style={styles.depotLine} numberOfLines={2}>{depotLine}</Text>
          <Text style={styles.greet}>Namaste, {name.split(' ')[0]}</Text>
        </View>
        <Pressable onPress={() => navigation.navigate('DepotMore')} hitSlop={12}>
          <MaterialIcon name="bell-outline" size={24} color={TRADE_DESK.text} />
        </Pressable>
      </View>

      <DepotFactoryFlowGuide />

      <DepotNeedsActionCard items={actionItems} onPress={onAction} />

      <DepotStatGrid
        cells={[
          {
            label: 'Ready to inward',
            value: String(factoryPos.stats.needsInward || s.incomingToReceive || 0),
            hint: 'Purchase tab',
            alert: (factoryPos.stats.needsInward || s.incomingToReceive || 0) > 0,
          },
          {
            label: 'Open factory POs',
            value: String(factoryPos.stats.open),
            hint: factoryPos.stats.waitingPlant > 0 ? `${factoryPos.stats.waitingPlant} at plant` : undefined,
          },
          {
            label: 'Depot stock SKUs',
            value: String(s.skuWithStock),
            hint: 'Stock tab',
          },
          {
            label: 'Inward value',
            value: formatInr(factoryPos.receivedPayable),
            hint: 'Received at depot',
          },
        ]}
      />

      <DepotQuickActions
        actions={[
          {
            id: 'po',
            label: 'Raise PO',
            icon: 'package-variant',
            onPress: () => navigation.navigate('DepotStock', { openPoSheet: true }),
          },
          {
            id: 'recv',
            label: 'Inward',
            icon: 'truck-delivery-outline',
            onPress: () => navigation.navigate('DepotPurchase', { filter: 'inward' }),
          },
          {
            id: 'xfer',
            label: 'Outlets',
            icon: 'store-outline',
            onPress: () => navigation.navigate('DepotBranches'),
          },
          {
            id: 'exp',
            label: 'Expense',
            icon: 'briefcase-outline',
            onPress: () => navigation.navigate('DepotExpenses'),
          },
        ]}
      />
    </Animated.ScrollView>
  );
}

const styles = StyleSheet.create({
  head: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.md,
  },
  depotLine: { fontSize: 13, color: TRADE_DESK.muted, fontWeight: '600' },
  greet: { fontSize: 26, fontWeight: '800', color: TRADE_DESK.text, marginTop: 4 },
  title: { fontSize: 22, fontWeight: '800', color: TRADE_DESK.text },
  muted: { color: TRADE_DESK.muted, marginTop: 8 },
});
