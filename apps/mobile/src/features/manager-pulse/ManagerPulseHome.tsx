import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOutRight,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { MfgIcon, type MfgIconName } from '../../components/mfg-icons';
import { greetingForHour } from '../../components/mfg-ui';
import { BILLER_COUNTERS_ATTENTION_SCREEN } from '../../components/branch-biller-counters-sheet';
import type {
  ActivityItem,
  AttentionItem,
  PaymentBreakdown,
  SalesChartPoint,
  StaffSalesRow,
} from '../../hooks/use-branch-dashboard';
import type { BranchSummary } from '../../lib/branch-context';
import { formatInr } from '../../lib/format';
import { useBranchDeskBriefing } from '../../hooks/use-branch-desk-briefing';
import { PULSE_T as T } from './pulse-tokens';
import { PulseCard, PulseCountUp, PulsePress, PulseRing, PulseRingPercent, PulseSeg } from './pulse-ui';
import { PulsePaymentMix, PulseSparkline } from './pulse-sparkline';

const MONTH_TARGET_INR = 50_000;

function daySalesTarget(): number {
  const now = new Date();
  const dim = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const daily = Math.round((MONTH_TARGET_INR / dim) * 1.05);
  return Math.max(25_000, daily);
}

function attentionIcon(item: AttentionItem): MfgIconName {
  if (item.id.includes('counter') || item.id.includes('biller') || item.id.includes('cash')) return 'wallet';
  if (item.id.includes('stock') || item.id.includes('inbound')) return 'truck';
  if (item.id.includes('expense')) return 'wallet';
  if (item.id.includes('attendance')) return 'people';
  if (item.tone === 'danger') return 'alert';
  return 'info';
}

function attentionTone(item: AttentionItem): 'good' | 'warn' | 'due' {
  if (item.tone === 'danger') return 'due';
  if (item.tone === 'warning') return 'warn';
  return 'good';
}

const TONE_BG: Record<'good' | 'warn' | 'due', [string, string]> = {
  good: [T.leafSoft, T.leaf],
  warn: [T.warnSoft, T.honeyText],
  due: [T.badSoft, T.bad],
};

function actionLabel(item: AttentionItem): string {
  if (item.actionLabel) return item.actionLabel;
  if (item.screen === BILLER_COUNTERS_ATTENTION_SCREEN) return 'Approve';
  if (item.id.includes('inbound') || item.id.includes('receive')) return 'Receive';
  if (item.id.includes('expense')) return 'Review';
  return 'Open';
}

function lastSaleLabel(activity: ActivityItem[]): string {
  const sale = activity.find((a) => a.type === 'sale');
  if (!sale?.at) return '—';
  const d = new Date(sale.at);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });
}

export type ManagerPulseHomeProps = {
  userName: string;
  companyName: string;
  branch: BranchSummary;
  attentionItems: AttentionItem[];
  onAttention: (screen: string) => void;
  onBellPress?: () => void;
  onAvatarPress: () => void;
  onOpenSalesReport: () => void;
  todaySales: number;
  mtdSales: number;
  billCount: number;
  payments: PaymentBreakdown;
  salesChart: SalesChartPoint[];
  salesByStaff: StaffSalesRow[];
  activity: ActivityItem[];
  onPressBiller: (staffKey: string) => void;
  deputationNote?: string;
};

export function ManagerPulseHome({
  userName,
  companyName,
  branch,
  attentionItems,
  onAttention,
  onBellPress,
  onAvatarPress,
  onOpenSalesReport,
  todaySales,
  mtdSales,
  billCount,
  payments,
  salesChart,
  salesByStaff,
  activity,
  onPressBiller,
  deputationNote,
}: ManagerPulseHomeProps) {
  const [mode, setMode] = useState<'day' | 'month'>('day');
  const [scrub, setScrub] = useState<number | null>(null);
  const firstName = userName.split(/\s+/)[0] ?? userName;
  const branchLine = `${companyName} · ${branch.code ?? branch.name}`;

  const series = useMemo(() => {
    const pts = salesChart.map((p) => p.total);
    if (pts.length >= 2) return pts;
    return [0, todaySales];
  }, [salesChart, todaySales]);

  const chartLabels = useMemo(() => salesChart.map((p) => p.label), [salesChart]);

  const amount = mode === 'day' ? todaySales : mtdSales;
  const target = mode === 'day' ? daySalesTarget() : MONTH_TARGET_INR;
  const shown = scrub === null ? amount : series[scrub] ?? amount;
  const pct = Math.min(1, shown / (target || 1));

  const { speaking, speakBriefing, stop } = useBranchDeskBriefing(attentionItems, {
    branchName: branch.name,
    todaySales,
  });

  const mic = useSharedValue(1);
  useEffect(() => {
    mic.value = withRepeat(withSequence(withTiming(1.08, { duration: 900 }), withTiming(1, { duration: 900 })), -1);
  }, [mic]);
  const micA = useAnimatedStyle(() => ({ transform: [{ scale: mic.value }] }));

  const team = useMemo(() => {
    const total = todaySales > 0 ? todaySales : 1;
    return salesByStaff.slice(0, 6).map((r) => ({
      key: r.staffKey,
      name: r.staffName,
      value: r.grandTotal,
      share: Math.round((r.grandTotal / total) * 100),
    }));
  }, [salesByStaff, todaySales]);

  const cap =
    scrub === null
      ? mode === 'day'
        ? 'COLLECTED TODAY'
        : 'COLLECTED THIS MONTH'
      : (chartLabels[scrub] ?? `DAY ${scrub + 1}`).toUpperCase();

  return (
    <View style={styles.wrap}>
      <Animated.View entering={FadeInDown.springify().damping(16)} style={styles.hd}>
        <PulsePress onPress={onAvatarPress} style={{ flex: 1 }}>
          <Text style={styles.mutedTx}>{greetingForHour()}</Text>
          <Text style={styles.h1}>{firstName}</Text>
          <Text style={styles.mutedTx} numberOfLines={1}>
            {branchLine}
          </Text>
        </PulsePress>
        {attentionItems.length > 0 && onBellPress ? (
          <PulsePress onPress={onBellPress} style={styles.ib}>
            <MfgIcon name="bell" size={21} color={T.ink} />
            <View style={styles.dot} />
          </PulsePress>
        ) : (
          <View style={styles.ib}>
            <MfgIcon name="bell" size={21} color={T.muted} />
          </View>
        )}
        <PulsePress
          onPress={() => (speaking ? stop() : void speakBriefing())}
          style={[styles.ib, { backgroundColor: T.clay, borderColor: T.clay }]}
        >
          <Animated.View style={micA}>
            <MfgIcon name="mic" size={21} color={T.clayInk} />
          </Animated.View>
        </PulsePress>
      </Animated.View>

      {deputationNote ? (
        <Text style={[styles.mutedTx, { marginBottom: 10 }]}>{deputationNote}</Text>
      ) : null}

      <Animated.View entering={FadeInDown.delay(70).springify().damping(16)}>
        <PulseCard style={styles.pulse}>
          <PulseSeg
            options={[['day', 'Today'], ['month', 'Month']]}
            value={mode}
            onChange={(m) => {
              setMode(m as 'day' | 'month');
              setScrub(null);
            }}
          />
          <PulsePress onPress={onOpenSalesReport} style={styles.pmain}>
            <View style={{ flex: 1 }}>
              <Text style={styles.cap}>{cap}</Text>
              <PulseCountUp to={shown} ms={scrub === null ? 900 : 120} />
            </View>
            <PulseRing p={pct} size={104} w={9} color={T.leaf}>
              <PulseRingPercent value={pct * 100} />
            </PulseRing>
          </PulsePress>
          <Text style={[styles.mutedTx, { marginTop: 12 }]}>
            {mode === 'day' ? (
              <>
                <Text style={styles.boldTx}>{billCount}</Text> bills · last sale{' '}
                <Text style={styles.boldTx}>{lastSaleLabel(activity)}</Text>
              </>
            ) : (
              <>
                Today <Text style={styles.boldTx}>{formatInr(todaySales)}</Text> ·{' '}
                <Text style={styles.boldTx}>{billCount}</Text> bills today
              </>
            )}
          </Text>
          {mode === 'day' ? (
            <PulseSparkline key="day" series={series} labels={chartLabels} onScrub={setScrub} />
          ) : (
            <View style={{ height: 8 }} />
          )}
          {mode === 'day' ? (
            <PulsePaymentMix cash={payments.cash} upi={payments.upi} card={payments.card} />
          ) : null}
        </PulseCard>
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(140).springify().damping(16)} style={styles.sec}>
        <Text style={styles.h2}>Needs attention</Text>
        {attentionItems.length > 0 ? (
          <View style={styles.cnt}>
            <Text style={styles.cntTx}>{attentionItems.length}</Text>
          </View>
        ) : (
          <View style={{ flex: 1 }} />
        )}
      </Animated.View>

      {attentionItems.length === 0 ? (
        <Animated.View entering={FadeIn} style={styles.clear}>
          <MfgIcon name="check" size={22} color={T.leaf} />
          <Text style={{ color: T.leaf, fontWeight: '700', flex: 1 }}>All clear. Nothing needs you right now.</Text>
        </Animated.View>
      ) : null}

      {attentionItems.map((a, i) => {
        const tone = attentionTone(a);
        const [bg, fg] = TONE_BG[tone];
        const icon = attentionIcon(a);
        return (
          <Animated.View
            key={a.id}
            entering={FadeInDown.delay(200 + i * 70).springify()}
            exiting={FadeOutRight}
            layout={LinearTransition.springify().damping(18)}
            style={styles.acard}
          >
            <View style={[styles.aic, { backgroundColor: bg }]}>
              <MfgIcon name={icon} size={22} color={fg} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.aT}>{a.title}</Text>
              <Text style={styles.mutedTx} numberOfLines={2}>{a.message}</Text>
            </View>
            <PulsePress onPress={() => onAttention(a.screen)} style={styles.act}>
              <Text style={styles.actTx}>{actionLabel(a)}</Text>
            </PulsePress>
          </Animated.View>
        );
      })}

      {team.length > 0 ? (
        <>
          <Animated.View entering={FadeInDown.delay(300).springify()}>
            <Text style={[styles.h2, { marginTop: 24, marginBottom: 10 }]}>Team today</Text>
          </Animated.View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 10 }}
            style={{ marginHorizontal: -16, paddingHorizontal: 16 }}
          >
            {team.map((t, i) => (
              <Animated.View key={t.key || t.name} entering={FadeInDown.delay(340 + i * 70).springify()}>
                <PulsePress onPress={() => t.key && onPressBiller(t.key)} style={styles.mem}>
                  <PulseRing p={t.value / (todaySales || 1)} size={52}>
                    <Text style={styles.ringSm}>{t.name[0]?.toUpperCase() ?? '?'}</Text>
                  </PulseRing>
                  <Text style={styles.boldTx} numberOfLines={1}>{t.name}</Text>
                  <Text style={styles.amt}>{formatInr(t.value)}</Text>
                  <Text style={styles.mutedTx}>{t.share}% of today</Text>
                </PulsePress>
              </Animated.View>
            ))}
          </ScrollView>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 0, paddingHorizontal: 16 },
  hd: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 14 },
  h1: { fontSize: 26, fontWeight: '800', color: T.ink, marginTop: 2 },
  mutedTx: { fontSize: 13, color: T.muted, lineHeight: 18 },
  boldTx: { fontWeight: '700', color: T.ink },
  ib: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: T.bad,
    borderWidth: 1.5,
    borderColor: T.surface,
  },
  pulse: { marginBottom: 4 },
  pmain: { flexDirection: 'row', alignItems: 'center', marginTop: 14, gap: 12 },
  cap: { fontSize: 11, fontWeight: '700', letterSpacing: 0.6, color: T.muted },
  ringTx: { fontSize: 22, fontWeight: '800', color: T.ink },
  ringSm: { fontSize: 16, fontWeight: '800', color: T.ink },
  sec: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 18, marginBottom: 10 },
  h2: { fontSize: 18, fontWeight: '800', color: T.ink },
  cnt: {
    backgroundColor: T.bad,
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  cntTx: { color: '#fff', fontSize: 12, fontWeight: '800' },
  clear: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: T.leafSoft,
    padding: 14,
    borderRadius: 18,
    marginBottom: 8,
  },
  acard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 20,
    padding: 12,
    marginBottom: 10,
  },
  aic: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  aT: { fontSize: 15, fontWeight: '700', color: T.ink },
  act: {
    backgroundColor: T.clay,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
  },
  actTx: { color: T.clayInk, fontSize: 13, fontWeight: '700' },
  mem: {
    width: 120,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 20,
    padding: 12,
    alignItems: 'center',
    gap: 4,
  },
  amt: { fontSize: 15, fontWeight: '800', color: T.ink },
});
