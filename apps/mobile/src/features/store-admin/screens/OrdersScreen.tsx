import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useNavigation, useRoute } from '@react-navigation/native';
import { BigHeader, Chips, Icon, Pill, Press, SearchBox, T } from '../components/ui';
import { EmptyState } from '../components/blocks';
import { useTheme } from '../theme/ThemeProvider';
import { useApp } from '../store/AppStore';
import { countQueues, formatINR, orderMath, orderShortId, paymentBadge, Queue, QUEUE_HELP, QUEUES, queueOf, STATUS_LABEL } from '../lib/orders';
import type { Order } from '../data/sample';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function OrdersScreen() {
  const { c } = useTheme();
  const { orders } = useApp();
  const nav = useNavigation<any>();
  const route = useRoute<any>();
  const insets = useSafeAreaInsets();
  const [queue, setQueue] = useState<Queue | 'all'>(route.params?.queue ?? 'all');
  const [q, setQ] = useState('');
  useEffect(() => { if (route.params?.queue) setQueue(route.params.queue); }, [route.params?.queue]);

  const counts = countQueues(orders);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return orders.filter((o) => (queue === 'all' || queueOf(o) === queue) && (!s || [o.id, o.customer, o.phone, o.email].join(' ').toLowerCase().includes(s)));
  }, [orders, queue, q]);

  return (
    <FlatList
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={{ paddingTop: insets.top + 6, paddingHorizontal: 18, paddingBottom: 120 + insets.bottom, gap: 10 }}
      data={list}
      keyExtractor={(o) => o.id}
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={
        <View style={{ marginBottom: 2 }}>
          <BigHeader title="Orders" subtitle={<LiveDot />} />
          <SearchBox value={q} onChange={setQ} placeholder="Order no., name, phone or email" />
          <Chips items={QUEUES.map((x) => ({ ...x, count: x.key === 'all' ? orders.length : counts[x.key as Queue] }))} value={queue} onChange={setQueue} />
          {queue !== 'all' ? <T v="small" style={{ marginTop: 10, marginHorizontal: 2 }}>{QUEUE_HELP[queue]}</T> : null}
        </View>
      }
      ListEmptyComponent={<EmptyState icon="inbox" title="No orders here" body={q ? 'Try another order number, name or phone.' : 'Orders in this queue will show up here.'} />}
      renderItem={({ item }) => (
        <View style={styles.orderRow}>
          <OrderCard o={item} onPress={() => nav.navigate('OrderDetail', { id: item.id })} />
        </View>
      )}
    />
  );
}

function LiveDot() {
  const { c } = useTheme();
  const s = useSharedValue(1);
  useEffect(() => { s.value = withRepeat(withTiming(2.2, { duration: 1400 }), -1, false); }, []);
  const ring = useAnimatedStyle(() => ({ transform: [{ scale: s.value }], opacity: 2.2 - s.value }));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 6 }}>
      <View style={{ width: 8, height: 8 }}>
        <Animated.View style={[{ position: 'absolute', width: 8, height: 8, borderRadius: 4, backgroundColor: c.ok }, ring]} />
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.ok }} />
      </View>
      <T v="small">Live · refreshes every 12s</T>
    </View>
  );
}

export function OrderCard({ o, onPress }: { o: Order; onPress: () => void }) {
  const { c } = useTheme();
  const { products } = useApp();
  const m = orderMath(o, products);
  const n = o.items.reduce((s, i) => s + i.qty, 0);
  return (
    <Press onPress={onPress} label={`Order ${orderShortId(o.id)}`} style={[styles.card, { backgroundColor: c.surface, borderColor: c.line }]}>
      <View style={styles.top}>
        <View style={styles.idRow}>
          <T v="bodyStrong" numberOfLines={1} style={{ fontSize: 13, letterSpacing: 0.4, flexShrink: 1 }}>{orderShortId(o.id)}</T>
          <Icon name="chevron-right" size={16} color={c.muted} />
        </View>
        <T v="small" style={styles.ago}>{o.placedAgo === 'now' ? 'Just now' : `${o.placedAgo} ago`}</T>
      </View>
      <View style={styles.mid}>
        <View style={{ flex: 1, gap: 3 }}>
          <T v="bodyStrong" style={{ fontSize: 15 }}>{o.customer}</T>
          <T v="small">{o.city} · {n} item{n > 1 ? 's' : ''} · {o.method === 'COD' ? 'COD' : 'Prepaid'}</T>
        </View>
        <T v="money">{formatINR(m.total)}</T>
      </View>
      <View style={styles.pills}><Pill {...STATUS_LABEL[o.status]} /><Pill {...paymentBadge(o, m.balance, m.prepay)} icon={o.paymentStatus === 'PAID' ? 'check' : undefined} /></View>
    </Press>
  );
}

const styles = StyleSheet.create({
  orderRow: { gap: 10 },
  card: { padding: 14, borderRadius: 20, borderWidth: 1, gap: 10 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  idRow: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 4 },
  ago: { flexShrink: 0 },
  mid: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
