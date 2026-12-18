import React, { useCallback, useMemo, useState } from 'react';
import { Alert, RefreshControl, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { CompositeNavigationProp } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTradeDepotDesk } from '../../lib/depot-context';
import { useDepotFactoryPos } from '../../lib/use-depot-factory-pos';
import { poInwardProgress, transferReadyForInward, type DepotFactoryPoRow } from '../../lib/depot-child-flow';
import { formatInr } from '../../lib/format';
import { LoadingState } from '../../components/ui';
import {
  DepotCapsuleFab,
  DepotChildScreen,
  DepotFactoryPoFlowBanner,
  DepotKpiPair,
  DepotPillTabs,
  DepotPurchaseOrderCard,
} from '../../components/manufacturing/depot-child-ui';
import { DepotIcPoReceiveSheet } from '../../components/manufacturing/DepotIcPoReceiveSheet';
import { poProgressFlags, poStatusLabel } from '../../lib/depot-po-steps';
import { BOTTOM_NAV_SCROLL_PAD } from '../../features/nav/bottom-nav-tokens';
import { spacing } from '../../theme/design-tokens';
import { TRADE_DESK, tradeDeskScreenStyle } from '../../theme/mfg-tokens';
import type { DepotStackParamList, DepotTabParamList } from '../../navigation/types';

type MainTab = 'orders' | 'bills';
type OrderFilter = 'all' | 'inward';

function fmtDate(iso?: string) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  } catch {
    return iso;
  }
}

function poAmounts(po: DepotFactoryPoRow) {
  const lines = po.lines ?? [];
  let ordered = 0;
  let received = 0;
  for (const l of lines) {
    ordered += l.quantityOrdered * (l.rate || 0);
    received += l.quantityReceived * (l.rate || 0);
  }
  if (!lines.length) ordered = Number((po as { totalAmount?: number }).totalAmount ?? 0);
  return { ordered, received };
}

export function DepotPurchaseScreen() {
  const { desk, refresh } = useTradeDepotDesk();
  const factoryPos = useDepotFactoryPos();
  const route = useRoute<RouteProp<DepotTabParamList, 'DepotPurchase'>>();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<
    CompositeNavigationProp<
      BottomTabNavigationProp<DepotTabParamList>,
      NativeStackNavigationProp<DepotStackParamList>
    >
  >();
  const legalEntityId = desk?.legalEntity?.id ?? desk?.employee.legalEntityId ?? undefined;

  const [tab, setTab] = useState<MainTab>('orders');
  const [orderFilter, setOrderFilter] = useState<OrderFilter>('all');

  React.useEffect(() => {
    if (route.params?.filter === 'inward') setOrderFilter('inward');
  }, [route.params?.filter]);
  const [refreshing, setRefreshing] = useState(false);
  const [receivePo, setReceivePo] = useState<DepotFactoryPoRow | null>(null);

  const { orders, loading, receivedPayable, onOrderValue, stats, transferReadyForInward } = factoryPos;

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([refresh(), factoryPos.refresh()]);
    setRefreshing(false);
  }, [refresh, factoryPos]);

  const visibleOrders = useMemo(() => {
    const sorted = [...orders].sort((a, b) => {
      const ta = a.orderDate ? Date.parse(a.orderDate) : 0;
      const tb = b.orderDate ? Date.parse(b.orderDate) : 0;
      return tb - ta;
    });
    if (orderFilter !== 'inward') return sorted;
    return sorted.filter((po) => poInwardProgress(po).needsInward);
  }, [orders, orderFilter]);

  const billRows = useMemo(() => {
    return orders
      .map((po) => ({ po, received: poAmounts(po).received }))
      .filter((r) => r.received > 0);
  }, [orders]);

  const fabBottom = insets.bottom + BOTTOM_NAV_SCROLL_PAD + 8;

  const openReceive = useCallback((po: DepotFactoryPoRow) => {
    if (!transferReadyForInward(po.linkedTransferStatus)) {
      const p = poInwardProgress(po);
      const st = po.linkedTransferStatus ?? 'none';
      Alert.alert(
        po.poNo,
        p.billed > 0 || po.plantBillNo
          ? `Plant billed (${po.plantBillNo ?? 'invoice'}). Dispatch status: ${st}. Inward opens after factory dispatches stock to ${desk?.warehouse.code ?? 'depot'}.`
          : 'Plant has not billed or dispatched this PO yet.',
      );
      return;
    }
    setReceivePo(po);
  }, [desk?.warehouse.code]);

  const onPoCardPress = useCallback(
    (po: DepotFactoryPoRow) => {
      const lines = po.lines ?? [];
      const opts = { transferStatus: po.linkedTransferStatus ?? null, plantBilled: po.plantBilled };
      const flags = poProgressFlags(po.status, lines, opts);
      const label = poStatusLabel(po.status, lines, opts);
      const prog = poInwardProgress(po);
      if (flags.received) {
        Alert.alert(po.poNo, `${label}\n\nDepot inward complete for this PO.`);
        return;
      }
      if (prog.needsInward) {
        Alert.alert(po.poNo, `${label}\n\nTap "Record inward" to enter received & damaged qty.`, [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Record inward', onPress: () => openReceive(po) },
        ]);
        return;
      }
      Alert.alert(
        po.poNo,
        `${label}\n\nBilled ${prog.billed}/${prog.ordered} · Inward ${prog.inward}/${prog.ordered}. Same PO — no new order when plant sells on web.`,
      );
    },
    [openReceive],
  );

  if (loading && !orders.length) {
    return (
      <View style={[tradeDeskScreenStyle(), { paddingTop: insets.top }]}>
        <LoadingState message="Loading factory POs…" />
      </View>
    );
  }

  return (
    <View style={[tradeDeskScreenStyle(), { flex: 1 }]}>
      <DepotChildScreen
        eyebrow="Step 2–4 · Same PO from Stock"
        title="Factory purchase"
      />
      <DepotFactoryPoFlowBanner />
      <DepotPillTabs
        value={tab}
        onChange={setTab}
        options={[
          { id: 'orders', label: `POs (${orders.length})` },
          { id: 'bills', label: 'Inward value' },
        ]}
      />

      {tab === 'orders' ? (
        <DepotPillTabs
          value={orderFilter}
          onChange={(v) => setOrderFilter(v as OrderFilter)}
          options={[
            { id: 'all', label: 'All POs' },
            { id: 'inward', label: `Ready inward (${stats.needsInward})` },
          ]}
        />
      ) : null}

      {tab === 'bills' ? (
        <DepotKpiPair
          left={{ label: 'On order (open)', value: formatInr(onOrderValue), variant: 'forest' }}
          right={{ label: 'Received at depot', value: formatInr(receivedPayable), variant: 'surface' }}
        />
      ) : null}

      <Animated.ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} />}
        contentContainerStyle={{
          paddingHorizontal: spacing.lg,
          paddingBottom: fabBottom + 64,
        }}
        showsVerticalScrollIndicator={false}
      >
        {tab === 'orders' ? (
          visibleOrders.length === 0 ? (
            <Text style={styles.empty}>
              {orderFilter === 'inward'
                ? 'Nothing to inward yet — plant must transfer stock to your depot first.'
                : 'No factory POs. Stock tab → pick SKUs → send PO to plant.'}
            </Text>
          ) : (
            visibleOrders.map((po) => {
              const lines = po.lines ?? [];
              const transferSt = po.linkedTransferStatus ?? null;
              const progressOpts = { transferStatus: transferSt, plantBilled: po.plantBilled };
              const flags = poProgressFlags(po.status, lines, progressOpts);
              const amounts = poAmounts(po);
              const prog = poInwardProgress(po);
              const canReceive = !flags.received && prog.needsInward;
              const invoiceAmt = amounts.received > 0 ? amounts.received : amounts.ordered;
              return (
                <DepotPurchaseOrderCard
                  key={po.id}
                  poNo={po.poNo}
                  status={po.status}
                  orderDate={fmtDate(po.orderDate)}
                  lines={lines}
                  invoiceAmount={invoiceAmt > 0 ? invoiceAmt : undefined}
                  invoiceLabel={amounts.received > 0 ? 'Inward value' : 'PO value'}
                  linkedTransferStatus={transferSt}
                  plantBilled={po.plantBilled}
                  plantBillNo={po.plantBillNo}
                  dispatchNote={
                    po.linkedTransferNo ? `Transfer ${po.linkedTransferNo}` : undefined
                  }
                  onPress={() => onPoCardPress(po)}
                  onReceive={canReceive ? () => openReceive(po) : undefined}
                  receiveLabel="Record inward"
                />
              );
            })
          )
        ) : (
          <>
            {billRows.length === 0 ? (
              <Text style={styles.empty}>No inward recorded yet.</Text>
            ) : (
              billRows.map(({ po, received }) => (
                <View key={po.id} style={styles.billCard}>
                  <View style={styles.billHead}>
                    <Text style={styles.billPo}>{po.poNo}</Text>
                    <Text style={styles.billAmt}>{formatInr(received)}</Text>
                  </View>
                  <Text style={styles.billMeta}>{fmtDate(po.orderDate)} · depot inward</Text>
                </View>
              ))
            )}
          </>
        )}
      </Animated.ScrollView>

      {tab === 'orders' ? (
        <DepotCapsuleFab
          label="New PO (Stock tab)"
          icon="plus"
          bottom={fabBottom}
          onPress={() => navigation.navigate('DepotStock', { openPoSheet: true })}
        />
      ) : null}

      <DepotIcPoReceiveSheet
        visible={Boolean(receivePo)}
        poId={receivePo?.id ?? null}
        poNo={receivePo?.poNo}
        onClose={() => setReceivePo(null)}
        onDone={() => void factoryPos.refresh()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { color: TRADE_DESK.muted, fontSize: 14, marginBottom: spacing.lg, lineHeight: 20 },
  billCard: {
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 18,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
  },
  billHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  billPo: { fontSize: 18, fontWeight: '800', color: TRADE_DESK.text },
  billAmt: { fontSize: 18, fontWeight: '800', color: TRADE_DESK.alert },
  billMeta: { fontSize: 13, color: TRADE_DESK.muted, marginTop: 6 },
});
