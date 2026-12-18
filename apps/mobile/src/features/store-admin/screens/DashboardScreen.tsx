import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';
import Svg, { Circle, Polyline } from 'react-native-svg';
import { useNavigation } from '@react-navigation/native';
import { Btn, Card, CardHeader, CountUp, Icon, IconBtn, Pill, Press, Rise, Screen, T } from '../components/ui';
import { ProductArt } from '../components/ProductArt';
import { AlertBanner, Avatar, ListRow, Thumb } from '../components/blocks';
import { useTheme } from '../theme/ThemeProvider';
import { useApp } from '../store/AppStore';
import { USE_SAMPLE } from '../api/client';
import { WEEK_SALES } from '../data/sample';
import { countQueues, formatINR, initials, orderMath, Queue, STATUS_LABEL } from '../lib/orders';
import { withAlpha } from '../theme/color';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const greet = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };

export default function DashboardScreen() {
  const { c, fonts, store } = useTheme();
  const { orders, products, account, can, dashboardStats, deskQueueCounts } = useApp();
  const nav = useNavigation<any>();
  const localQ = countQueues(orders);
  const q = deskQueueCounts
    ? { ...localQ, ...deskQueueCounts, delivered: localQ.delivered, cancelled: localQ.cancelled }
    : localQ;
  const low = products.filter((p) => p.stock <= 5);
  const prepayPending = orders.filter((o) => o.method === 'COD' && o.paymentStatus === 'PENDING' && o.status !== 'CANCELLED').length;
  const todaySales = USE_SAMPLE ? 6284 : (dashboardStats?.todayRevenue ?? 0);
  const monthSales = USE_SAMPLE ? 84210 : (dashboardStats?.monthRevenue ?? 0);
  const todayOrderCount = USE_SAMPLE ? 7 : (dashboardStats?.todayOrders ?? 0);
  const productCount = USE_SAMPLE ? products.length : (dashboardStats?.productCount ?? products.length);
  const weekBars = USE_SAMPLE ? WEEK_SALES : [0, 0, 0, 0, 0, 0, todaySales];
  const max = Math.max(...weekBars, 1);
  const openQueue = (k: Queue) => nav.navigate('OrdersTab', { screen: 'Orders', params: { queue: k } });

  return (
    <Screen>
      <Rise style={styles.top}>
        <View style={styles.brand}>
          <View style={[styles.logo, { backgroundColor: c.primary }]}><Text style={{ color: c.onPrimary, fontFamily: fonts.display, fontSize: 17 }}>{store.short}</Text></View>
          <View><T v="small">{greet()}, {account.name.split(' ')[0]}</T><T v="h2">{store.name}</T></View>
        </View>
        <IconBtn name="bell" label="Notifications" dot onPress={() => openQueue('pack')} />
      </Rise>

      {can('revenue') ? <Rise i={1}>
        <LinearGradient colors={[c.primary, c.primaryDeep]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
          <View style={[styles.glow, { backgroundColor: withAlpha(c.accent, 0.45) }]} />
          <Text style={{ color: c.onPrimary, opacity: 0.82, fontFamily: fonts.body, fontSize: 12.5 }}>Today's sales</Text>
          <CountUp to={todaySales} v="display" style={{ color: c.onPrimary, marginVertical: 4 }} />
          <View style={[styles.delta, { backgroundColor: withAlpha(c.onPrimary, 0.16) }]}>
            <Text style={{ color: c.onPrimary, fontFamily: fonts.bodySemi, fontSize: 12.5 }}>
              {todayOrderCount} order{todayOrderCount === 1 ? '' : 's'} today · live from store API
            </Text>
          </View>
          <Svg width={120} height={56} viewBox="-4 0 128 56" style={styles.spark}>
            <Polyline points={weekBars.map((v, i) => `${i * 20},${52 - (v / max) * 44}`).join(' ')} stroke={c.onPrimary} strokeWidth={2.5} fill="none" strokeLinejoin="round" strokeLinecap="round" />
            <Circle cx={120} cy={52 - (weekBars[6] / max) * 44} r={4} fill={c.onPrimary} />
          </Svg>
          <View style={[styles.heroRow, { borderTopColor: withAlpha(c.onPrimary, 0.2) }]}>
            {[['This month', monthSales, true], ['Orders', orders.length, false], ['Products', productCount, false]].map(([l, v, m]) => (
              <View key={l as string} style={{ flex: 1 }}>
                <Text style={{ color: c.onPrimary, opacity: 0.78, fontFamily: fonts.body, fontSize: 11.5 }}>{l as string}</Text>
                <CountUp to={v as number} money={m as boolean} style={{ color: c.onPrimary, fontSize: 17 }} />
              </View>
            ))}
          </View>
        </LinearGradient>
      </Rise> : <OpsHero />}

      <Rise i={2} style={styles.secH}><T v="h3">Needs attention</T><Press onPress={() => nav.navigate('OrdersTab')} haptic={false}><T v="bodyStrong" color={c.primaryInk}>All orders</T></Press></Rise>
      <Rise i={3} style={styles.qgrid}>
        {([['unpaid', 'Unpaid', 'alert-triangle', c.bad, c.badSoft], ['pack', 'To pack', 'package', c.primaryInk, c.primarySoft],
          ['ready', 'Ready to ship', 'truck', c.info, c.infoSoft], ['transit', 'In transit', 'map-pin', c.ok, c.okSoft]] as const).map(([k, l, ic, fg, bg]) => (
          <Press key={k} onPress={() => openQueue(k)} label={l} style={[styles.qt, { backgroundColor: c.surface, borderColor: c.line }]}>
            <View style={styles.qtop}><View style={[styles.qi, { backgroundColor: bg }]}><Icon name={ic} size={17} color={fg} /></View><Icon name="chevron-right" size={16} color={c.muted} /></View>
            <CountUp to={q[k]} money={false} v="h1" style={{ fontSize: 26 }} />
            <T v="small" style={{ fontSize: 12.5 }}>{l}</T>
          </Press>
        ))}
      </Rise>

      {prepayPending > 0 && (
        <AlertBanner i={4} tone="warn" icon="alert-triangle" title={`${prepayPending} COD orders awaiting prepay`}
          body="Don't pack until the customer pays the delivery fee online." onPress={() => openQueue('unpaid')} />
      )}

      {can('revenue') && (USE_SAMPLE || todaySales > 0 || monthSales > 0) && <Card i={5}>
        <CardHeader title="This week" right={<T v="small">{formatINR(weekBars.reduce((a, b) => a + b, 0))} · paid orders</T>} />
        <View style={styles.bars}>
          {weekBars.map((v, i) => <Bar key={i} i={i} pct={v / max} today={i === 6} label={DAYS[i]} value={v} />)}
        </View>
      </Card>}

      <Card i={6}>
        <CardHeader title="Low stock" right={<Pill tone="warn" label={`${low.length} at 5 or fewer`} />} />
        {low.map((p, i) => (
          <ListRow key={p.id} first={i === 0} left={<Thumb p={p} />} title={p.name} subtitle={`${p.stock === 0 ? 'Out of stock' : `${p.stock} left`} · ${p.category}`}
            right={can('products') ? <Btn title="Restock" kind="secondary" small onPress={() => nav.navigate('ProductsTab', { screen: 'ProductEditor', params: { id: p.id } })} /> : null} />
        ))}
      </Card>

      <Card i={7}>
        <CardHeader title="Recent orders" />
        {orders.slice(0, 4).map((o, i) => {
          const m = orderMath(o, products);
          return (
            <ListRow key={o.id} first={i === 0} mono left={<Avatar name={o.customer} size="sm" />} title={o.customer} subtitle={o.id}
              right={<View style={{ alignItems: 'flex-end', gap: 5 }}><T v="bodyStrong">{formatINR(m.total)}</T><Pill {...STATUS_LABEL[o.status]} /></View>}
              onPress={() => nav.navigate('OrdersTab', { screen: 'OrderDetail', params: { id: o.id }, initial: false })} />
          );
        })}
      </Card>
    </Screen>
  );
}

/** Order manager sees workload, not revenue. */
function OpsHero() {
  const { c, fonts } = useTheme();
  const { orders, products } = useApp();
  const q = countQueues(orders);
  const due = orders.filter((o) => o.paymentStatus === 'PARTIAL' && o.status !== 'CANCELLED').reduce((s, o) => s + orderMath(o, products).balance, 0);
  return (
    <Rise i={1}>
      <LinearGradient colors={[c.primary, c.primaryDeep]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
        <View style={[styles.glow, { backgroundColor: withAlpha(c.accent, 0.45) }]} />
        <Text style={{ color: c.onPrimary, opacity: 0.82, fontFamily: fonts.body, fontSize: 12.5 }}>To dispatch today</Text>
        <CountUp to={q.pack + q.ready} money={false} v="display" style={{ color: c.onPrimary, marginVertical: 4 }} />
        <View style={[styles.delta, { backgroundColor: withAlpha(c.onPrimary, 0.16) }]}>
          <Text style={{ color: c.onPrimary, fontFamily: fonts.bodySemi, fontSize: 12.5 }}>{q.pack} to pack · {q.ready} ready for pickup</Text>
        </View>
        <View style={[styles.heroRow, { borderTopColor: withAlpha(c.onPrimary, 0.2) }]}>
          {[['In transit', String(q.transit)], ['Unpaid', String(q.unpaid)], ['COD to collect', formatINR(due)]].map(([l, v]) => (
            <View key={l} style={{ flex: 1 }}>
              <Text style={{ color: c.onPrimary, opacity: 0.78, fontFamily: fonts.body, fontSize: 11.5 }}>{l}</Text>
              <T v="money" style={{ color: c.onPrimary, fontSize: 17 }}>{v}</T>
            </View>
          ))}
        </View>
      </LinearGradient>
    </Rise>
  );
}

function Bar({ i, pct, today, label, value }: { i: number; pct: number; today: boolean; label: string; value: number }) {
  const { c, fonts } = useTheme();
  const h = useSharedValue(0);
  useEffect(() => { h.value = withDelay(i * 60, withSpring(pct, { damping: 16 })); }, [pct]);
  const a = useAnimatedStyle(() => ({ height: `${h.value * 82}%` }));
  return (
    <View style={styles.bar}>
      {today && <Text style={{ position: 'absolute', top: -4, fontFamily: fonts.bodyBold, fontSize: 11, color: c.primaryInk }}>{formatINR(value)}</Text>}
      <Animated.View style={[{ width: '100%', borderTopLeftRadius: 9, borderTopRightRadius: 9, borderBottomLeftRadius: 5, borderBottomRightRadius: 5, backgroundColor: today ? c.primary : c.primarySoft }, a]} />
      <Text style={{ fontFamily: fonts.bodySemi, fontSize: 11, color: today ? c.text : c.muted }}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 6, paddingBottom: 16 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  logo: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  hero: { borderRadius: 26, padding: 20, paddingBottom: 16, overflow: 'hidden' },
  glow: { position: 'absolute', right: -60, top: -60, width: 200, height: 200, borderRadius: 100 },
  delta: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  spark: { position: 'absolute', right: 14, top: 22, opacity: 0.9 },
  heroRow: { flexDirection: 'row', gap: 8, marginTop: 18, paddingTop: 14, borderTopWidth: 1 },
  secH: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 22, marginBottom: 10 },
  qgrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  qt: { width: '48.4%', padding: 14, borderRadius: 20, borderWidth: 1, gap: 10 },
  qtop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  qi: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  alert: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12, padding: 14, borderRadius: 18 },
  bars: { flexDirection: 'row', gap: 8, alignItems: 'flex-end', height: 130, paddingTop: 18 },
  bar: { flex: 1, height: '100%', justifyContent: 'flex-end', alignItems: 'center', gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11 },
  thumb: { width: 44, height: 44, borderRadius: 12, overflow: 'hidden' },
  av: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
});
