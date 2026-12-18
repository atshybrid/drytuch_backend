// Screens for the non-owner roles: Packer queue (packer), Shipping home (order manager), Account (ops, packer, accountant).
import React, { useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BigHeader, Btn, Card, CardHeader, Chips, Icon, Note, Pill, Press, Screen, T, ToggleRow } from '../components/ui';
import { ActionRow, AlertBanner, Avatar, EmptyState, IconTile, ListRow, ProfileCard, Thumb } from '../components/blocks';
import { useTheme } from '../theme/ThemeProvider';
import { useApp } from '../store/AppStore';
import { countQueues, formatINR, orderMath, queueOf } from '../lib/orders';
import { formatMobile, PERMISSION_LABELS, ROLES } from '../lib/roles';
import { PICKUPS } from '../data/sample';
import type { Order } from '../data/sample';

/* =========================================================
   PACKER · "To pack" tab
   Shows only paid orders (To pack / Ready for pickup).
   No prices except the COD amount the courier collects.
   ========================================================= */
export function PackScreen() {
  const { c } = useTheme();
  const { orders, account } = useApp();
  const nav = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<'pack' | 'ready'>('pack');
  const q = countQueues(orders);
  const list = orders.filter((o) => queueOf(o) === tab);
  return (
    <FlatList
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={{ paddingTop: insets.top + 6, paddingHorizontal: 18, paddingBottom: 120 + insets.bottom, gap: 10 }}
      data={list} keyExtractor={(o) => o.id}
      ListHeaderComponent={
        <View>
          <BigHeader title="To pack" subtitle={`${q.pack + q.ready} parcels today · ${PICKUPS[0].name}`} right={<Avatar name={account.name} size="sm" />} />
          <Chips items={[{ key: 'pack' as const, label: 'To pack', count: q.pack }, { key: 'ready' as const, label: 'Ready for pickup', count: q.ready }]} value={tab} onChange={setTab} />
          <T v="small" style={{ marginTop: 10 }}>{tab === 'pack' ? 'Only paid orders show here. Pack the items, then tap Mark as packed.' : 'Packed and waiting for Delhivery. Print the label and hand over at pickup.'}</T>
        </View>
      }
      ListEmptyComponent={<EmptyState icon="check-circle" tone="ok" title="All caught up" body="New paid orders appear here automatically." />}
      renderItem={({ item, index }) => (
        <Animated.View entering={FadeInDown.delay(Math.min(index * 45, 400)).springify().damping(18)} layout={LinearTransition}>
          <PackCard o={item} onPress={() => nav.navigate('OrderDetail', { id: item.id })} />
        </Animated.View>
      )}
    />
  );
}

function PackCard({ o, onPress }: { o: Order; onPress: () => void }) {
  const { c } = useTheme();
  const { products } = useApp();
  const m = orderMath(o, products);
  return (
    <Press onPress={onPress} label={`Order ${o.id}`} style={[styles.card, { backgroundColor: c.surface, borderColor: c.line }]}>
      <View style={styles.between}><T v="mono">{o.id}</T><T v="small">{o.placedAgo === 'now' ? 'Just now' : `${o.placedAgo} ago`}</T></View>
      {o.items.map((it, i) => {
        const p = products.find((x) => x.id === it.productId)!;
        return (
          <View key={i} style={styles.between}>
            <Thumb p={p} size={46} />
            <View style={{ flex: 1 }}><T v="bodyStrong">{p.name}</T><T v="small">{p.category}</T></View>
            <T v="h2" color={c.primaryInk}>×{it.qty}</T>
          </View>
        );
      })}
      {o.note ? <Note tone="info" icon="message-square" title="Customer note" body={o.note} /> : null}
      <View style={styles.between}>
        <View style={{ flex: 1 }}><T v="bodyStrong">{o.customer.split(' ')[0]} · {o.city} {o.pincode}</T><T v="small">{o.method === 'COD' ? 'COD parcel' : 'Prepaid parcel'}</T></View>
        {o.method === 'COD' ? <Pill tone="warn" label={`Collect ${formatINR(m.balance)}`} /> : <Pill tone="ok" label="Prepaid" />}
      </View>
    </Press>
  );
}

/* =========================================================
   ORDER MANAGER · "Shipping" tab
   In-transit parcels, packed orders waiting for pickup, pickup locations.
   ========================================================= */
export function ShipHomeScreen() {
  const { orders, products } = useApp();
  const nav = useNavigation<any>();
  const transit = orders.filter((o) => queueOf(o) === 'transit');
  const ready = orders.filter((o) => queueOf(o) === 'ready');
  return (
    <Screen>
      <BigHeader title="Shipping" subtitle="Delhivery B2C · live mode" />
      <Card>
        <CardHeader title="In transit" right={<Pill tone="info" label={String(transit.length)} />} />
        {transit.length === 0 ? <T v="small">Nothing in transit.</T> : transit.map((o, i) => {
          const m = orderMath(o, products);
          return (
            <ListRow key={o.id} first={i === 0} mono left={<IconTile name="truck" />} title={`${o.customer} · ${o.city}`} subtitle={`AWB ${o.awb}`}
              right={o.method === 'COD' && o.paymentStatus === 'PARTIAL' ? <Pill tone="warn" label={`${formatINR(m.balance)} COD`} /> : <Pill tone="ok" label="Prepaid" />}
              onPress={() => nav.navigate('OrderDetail', { id: o.id })} />
          );
        })}
      </Card>
      <AlertBanner i={1} tone="info" icon="package" title={`${ready.length} packed orders waiting for pickup`} body="Create AWBs in one tap from Ready to ship."
        onPress={() => nav.navigate('OrdersTab', { screen: 'Orders', params: { queue: 'ready' } })} />
      <Card i={2}>
        <CardHeader title="Pickup locations" />
        {PICKUPS.map((p, i) => (
          <ListRow key={p.key} first={i === 0} left={<IconTile name="map-pin" />} title={p.name} subtitle={p.sub} right={i === 0 ? <Pill tone="primary" label="Default" /> : null} />
        ))}
      </Card>
    </Screen>
  );
}

/* =========================================================
   ACCOUNT tab (order manager, packer, accountant)
   Profile, what this role can/can't do, MPIN & app lock, log out.
   ========================================================= */
export function AccountScreen() {
  const { c, dark, setMode, store } = useTheme();
  const { account, role, signOut, lock } = useApp();
  const nav = useNavigation<any>();
  const r = ROLES[role];
  const [alerts, setAlerts] = useState(true);
  return (
    <Screen>
      <BigHeader title="Account" />
      <ProfileCard name={account.name} lines={[formatMobile(account.mobile)]} role={role} extra={store.name} />
      <Card i={1}>
        <CardHeader title="Your access" right={<T v="mono" color={c.muted} style={{ fontSize: 11 }}>{r.code}</T>} />
        {PERMISSION_LABELS.map(([k, l], i) => {
          const yes = r.perms.includes(k);
          return (
            <View key={k} style={[styles.perm, { borderTopColor: c.line, borderTopWidth: i ? 1 : 0 }]}>
              <Icon name={yes ? 'check' : 'x'} size={15} color={yes ? c.ok : c.bad} />
              <T color={yes ? c.text : c.muted}>{l}</T>
            </View>
          );
        })}
        <T v="small" style={{ marginTop: 10 }}>Need more access? Ask the store owner to change your role in Team & roles.</T>
      </Card>
      <Card i={2}>
        <ToggleRow first title="Dark mode" body="Brand color adapts automatically." value={dark} onChange={(v) => setMode(v ? 'dark' : 'light')} />
        <ToggleRow title={role === 'ca' ? 'Monthly filing reminder' : 'New order alerts'} body={role === 'ca' ? 'Reminder on the 8th, before the GSTR-1 due date.' : 'Push notification for every paid order.'} value={alerts} onChange={setAlerts} />
        <ActionRow title="Change MPIN" body="4 digits, used with your mobile number."><Btn title="Change" kind="secondary" small onPress={() => nav.navigate('ChangeMpin')} /></ActionRow>
        <ActionRow title="Lock app now" body="Asks for MPIN or fingerprint to open again."><Btn title="Lock" icon="lock" kind="secondary" small onPress={lock} /></ActionRow>
      </Card>
      {role === 'packer' && <Note tone="info" icon="shield" title="Customer phone numbers are hidden" body="Packers see delivery addresses only. The order manager handles customer calls." />}
      <Btn title="Log out" icon="log-out" kind="ghost" style={{ marginTop: 14 }} onPress={signOut} />
      <T v="small" style={{ textAlign: 'center', marginTop: 18 }}>Gumasta Store · v2.3</T>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { padding: 14, borderRadius: 20, borderWidth: 1, gap: 10 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  perm: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
});
