import React, { useEffect, useMemo, useState } from 'react';
import { RefreshControl, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useDockScroll } from '../manager-pulse/hive-dock';
import { ScanFace, Store } from './biller-icons';
import { BOTTOM_NAV_SCROLL_PAD } from '../nav/bottom-nav-tokens';
import { CountUp, Card, Press, T } from './ui';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BillerBill, BillerHomeProps, sumPay } from './types';
import { CounterHero } from './components/CounterHero';
import { StatTile } from './components/StatTile';
import { DayTimeline } from './components/DayTimeline';
import { WeekBars, WeekDay } from './components/WeekBars';
import { PaymentMix } from './components/PaymentMix';
import { BillRow } from './components/BillRow';
import { ShortcutRail } from './components/ShortcutRail';
import { DenominationSheet } from './components/DenominationSheet';
import { FaceScanOverlay, ScanState } from './components/FaceScanOverlay';

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const addDays = (iso: string, n: number) => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const nowMinutes = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };

function Section({ title, right, i = 0, children }: { title: string; right?: React.ReactNode; i?: number; children?: React.ReactNode }) {
  return (
    <Animated.View entering={FadeInDown.delay(i * 70).springify().damping(16)}>
      <View style={s.sh}><Text style={s.h3}>{title}</Text>{right}</View>{children}
    </Animated.View>
  );
}

export type BillerHomeViewProps = BillerHomeProps & {
  refreshing?: boolean;
  onRefresh?: () => void;
  shiftBanner?: { title: string; message: string } | null;
};

export default function BillerHome(p: BillerHomeViewProps) {
  const insets = useSafeAreaInsets();
  const [sheet, setSheet] = useState(false);
  const [openAfterCount, setOpenAfterCount] = useState(false);
  const [cash, setCash] = useState(p.counter.openingCash);
  const [sel, setSel] = useState(-1);
  const [scan, setScan] = useState<{ on: boolean; st: ScanState; title: string }>({ on: false, st: 'scanning', title: '' });
  const onScroll = useDockScroll();

  useEffect(() => {
    setCash(p.counter.openingCash);
  }, [p.counter.openingCash]);

  const days: WeekDay[] = useMemo(() => Array.from({ length: 7 }, (_, i) => {
    const date = addDays(p.todayISO, i - 6);
    return { date, label: DAY[new Date(date + 'T00:00:00').getDay()], total: sumPay(p.bills.filter((b) => b.date === date)) };
  }), [p.bills, p.todayISO]);
  const today = p.bills.filter((b) => b.date === p.todayISO);
  const picked = sel < 0 ? p.bills : p.bills.filter((b) => b.date === days[sel].date);
  const mix = (bs: BillerBill[]) => ({ cash: sumPay(bs, 'cash'), upi: sumPay(bs, 'upi'), card: sumPay(bs, 'card') });
  const perDay = days.map((d) => p.bills.filter((b) => b.date === d.date));
  const grouped = useMemo(() => {
    const g: Record<string, BillerBill[]> = {};
    [...p.bills].sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time)).forEach((b) => (g[b.date] ||= []).push(b));
    return Object.entries(g);
  }, [p.bills]);

  const faceCheck = async () => {
    if (p.onFaceAttendance) {
      p.onFaceAttendance();
      return;
    }
    const kind = p.attendance.checkInMin == null ? 'in' : 'out';
    if (!p.onFaceCheck) return;
    setScan({ on: true, st: 'scanning', title: 'Look at the camera' });
    const [ok] = await Promise.all([p.onFaceCheck(kind), new Promise((r) => setTimeout(r, 1900))]);
    setScan({ on: true, st: ok ? 'ok' : 'fail', title: ok ? (kind === 'in' ? 'Checked in' : 'Checked out') : 'Face not matched. Try again' });
    setTimeout(() => setScan((x) => ({ ...x, on: false })), 1400);
  };
  const a = p.attendance, nowMin = nowMinutes();
  const worked = a.checkInMin != null ? (a.checkOutMin ?? nowMin) - a.checkInMin : 0;
  const d = new Date(p.todayISO + 'T00:00:00');
  const hour = new Date().getHours();

  return (
    <View style={{ flex: 1, backgroundColor: T.bg }}>
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={[s.scr, { paddingBottom: insets.bottom + BOTTOM_NAV_SCROLL_PAD + 16 }]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          p.onRefresh ? (
            <RefreshControl refreshing={Boolean(p.refreshing)} onRefresh={p.onRefresh} tintColor={T.leaf} />
          ) : undefined
        }
      >
        <Animated.View entering={FadeInDown.springify()} style={s.top}>
          <View style={{ flex: 1 }}>
            <Text style={s.hi}>{hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'}</Text>
            <Text style={s.nm}>{p.user.name}</Text>
            <View style={s.br}>
              <Store size={14} color={T.muted} />
              <Text style={s.brt}>{p.branch.name} · {p.branch.code}</Text>
            </View>
            {p.contextLine ? <Text style={s.ctx}>{p.contextLine}</Text> : null}
          </View>
          <View style={s.av}><Text style={s.avt}>{p.user.name[0]}</Text><View style={s.avd} /></View>
        </Animated.View>

        {p.shiftBanner?.title ? (
          <View style={s.banner}>
            <Text style={s.bannerTitle}>{p.shiftBanner.title}</Text>
            <Text style={s.bannerMsg}>{p.shiftBanner.message}</Text>
          </View>
        ) : null}

        <Animated.View entering={FadeInDown.delay(70).springify().damping(16)} style={{ marginTop: 16 }}>
          <CounterHero
            isOpen={p.counter.isOpen} openingCash={cash} yesterdayClosed={p.counter.yesterdayClosed} openedAt={p.counter.openedAt}
            dateLabel={`${d.getDate()} ${d.toLocaleString('en', { month: 'short' })}`}
            drawer={p.counter.drawerTotal ?? p.counter.openingCash + mix(today).cash}
            mix={mix(today)}
            onOpen={async () => {
              if (cash <= 0) {
                setOpenAfterCount(true);
                setSheet(true);
                return false;
              }
              const ok = await p.onOpenCounter(cash);
              return ok !== false;
            }}
            onCountCash={() => {
              setOpenAfterCount(false);
              setSheet(true);
            }}
            onNewBill={p.onNewBill}
            onClose={p.onCloseCounter}
          />
        </Animated.View>

        <View style={s.pul}>
          <StatTile index={2} label="Bills" value={today.length} spark={perDay.map((x) => x.length)} color={T.leaf} />
          <StatTile index={3} label="Sales today" value={sumPay(today)} money spark={perDay.map((x) => sumPay(x))} color={T.leaf} />
          <StatTile
            index={4}
            label="Avg bill"
            value={today.length ? sumPay(today) / today.length : 0}
            money
            spark={perDay.map((x) => (x.length ? sumPay(x) / x.length : 0))}
            color={T.leaf}
          />
        </View>

        <Section i={4} title="My day" right={<Text style={s.sub}>Shift {hm(a.shiftStartMin)} – {hm(a.shiftEndMin)}</Text>}>
          <Card>
            <DayTimeline nowMin={nowMin} checkIn={a.checkInMin} checkOut={a.checkOutMin} />
            <View style={s.cio}>
              <View style={s.cb}><Text style={s.cl}>Check in</Text><Text style={s.cv}>{a.checkInMin != null ? hm(a.checkInMin) : '—'}</Text></View>
              <View style={s.cb}><Text style={s.cl}>Check out</Text><Text style={s.cv}>{a.checkOutMin != null ? hm(a.checkOutMin) : '—'}</Text></View>
              <View style={s.cb}><Text style={s.cl}>Worked</Text><Text style={s.cv}>{Math.floor(worked / 60)}h {String(worked % 60).padStart(2, '0')}m</Text></View>
            </View>
            <Press onPress={faceCheck} disabled={a.checkOutMin != null} style={[s.face, a.checkInMin != null && a.checkOutMin == null && { backgroundColor: T.warnSoft }, a.checkOutMin != null && { opacity: 0.5 }]}>
              <ScanFace size={20} color={a.checkInMin != null && a.checkOutMin == null ? T.ink : '#EAF2EC'} />
              <Text style={[s.ft, a.checkInMin != null && a.checkOutMin == null && { color: T.ink }]}>{a.checkInMin == null ? 'Face check-in' : a.checkOutMin == null ? 'Face check-out' : 'Shift complete'}</Text>
            </Press>
          </Card>
        </Section>

        <Section i={5} title="Last 7 days" right={<Text style={s.sub}>tap or drag a bar</Text>}>
          <Card>
            <View style={s.tip}>
              <View><CountUp to={sumPay(picked)} ms={500} style={s.tv} /><Text style={s.sub}>{picked.length} {picked.length === 1 ? 'bill' : 'bills'}</Text></View>
              <Text style={s.tl}>{sel < 0 ? 'All week' : `${days[sel].label} · ${days[sel].date.slice(5)}`}</Text>
            </View>
            <WeekBars days={days} selected={sel < 0 ? -1 : sel} onSelect={(i) => setSel(i === sel ? -1 : i)} />
            <View style={{ marginTop: 16 }}><PaymentMix mix={mix(picked)} height={10} /></View>
          </Card>
        </Section>

        <Section i={6} title="Recent bills" right={<Press onPress={p.onViewAll}><Text style={s.link}>View all</Text></Press>}>
          {grouped.map(([date, bs]) => (
            <View key={date}>
              <Text style={s.day}>{date === p.todayISO ? 'Today' : date}</Text>
              {bs.map((b) => <BillRow key={b.id} bill={b} onReprint={() => p.onReprint(b)} onShare={() => p.onShare(b)} />)}
            </View>
          ))}
        </Section>

        <Section i={7} title="Shortcuts"><ShortcutRail onPress={p.onShortcut} /></Section>
      </Animated.ScrollView>

      <DenominationSheet
        visible={sheet}
        onClose={() => setSheet(false)}
        initial={cash}
        onSave={(total) => {
          setCash(total);
          setSheet(false);
          if (openAfterCount && !p.counter.isOpen) {
            setOpenAfterCount(false);
            void p.onOpenCounter(total);
          }
        }}
      />
      {!p.onFaceAttendance ? (
        <FaceScanOverlay visible={scan.on} state={scan.st} title={scan.title} subtitle={`${p.user.name} · ${p.branch.name}`} />
      ) : null}
    </View>
  );
}
const s = StyleSheet.create({
  scr: { padding: 16, paddingTop: 22 },
  top: { flexDirection: 'row', alignItems: 'center' }, hi: { color: T.muted, fontSize: 13 }, nm: { fontSize: 28, fontWeight: '800', color: T.ink, letterSpacing: -0.5 },
  br: { flexDirection: 'row', gap: 6, alignItems: 'center', marginTop: 4 },
  brt: { color: T.muted, fontSize: 12.5 },
  ctx: { color: T.honeyText, fontSize: 11.5, marginTop: 4, fontWeight: '600' },
  banner: { marginTop: 12, backgroundColor: T.warnSoft, borderRadius: 16, borderWidth: 1, borderColor: T.line, padding: 12 },
  bannerTitle: { fontWeight: '800', color: T.ink, fontSize: 13 },
  bannerMsg: { color: T.muted, fontSize: 12, marginTop: 4 },
  av: { width: 46, height: 46, borderRadius: 16, backgroundColor: T.leafSoft, alignItems: 'center', justifyContent: 'center' }, avt: { color: T.leaf, fontWeight: '800', fontSize: 18 },
  avd: { position: 'absolute', right: -2, top: -2, width: 12, height: 12, borderRadius: 6, backgroundColor: T.leaf, borderWidth: 2, borderColor: T.bg },
  pul: { flexDirection: 'row', gap: 10, marginTop: 12 },
  sh: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 24, marginBottom: 10, paddingHorizontal: 2 },
  h3: { fontSize: 18, fontWeight: '800', color: T.ink }, sub: { fontSize: 12, color: T.muted, fontWeight: '600' }, link: { color: T.leaf, fontWeight: '700', fontSize: 13 },
  cio: { flexDirection: 'row', gap: 10, marginTop: 6 }, cb: { flex: 1, backgroundColor: T.bg, borderRadius: 16, padding: 10 },
  cl: { color: T.muted, fontSize: 11.5 }, cv: { fontSize: 18, fontWeight: '800', color: T.ink, marginTop: 2 },
  face: { marginTop: 12, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: T.leaf, borderRadius: 18, paddingVertical: 15 },
  ft: { color: '#fff', fontWeight: '700' },
  tip: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }, tv: { fontSize: 26, fontWeight: '800', color: T.ink }, tl: { fontWeight: '700', color: T.ink },
  day: { fontSize: 11, letterSpacing: 1.3, textTransform: 'uppercase', color: T.muted, fontWeight: '700', marginTop: 14, marginBottom: 6, marginLeft: 2 },
});
