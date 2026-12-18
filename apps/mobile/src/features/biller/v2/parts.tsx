import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { Banknote, Bell, Check, Lock, Receipt, ScanFace, Store } from '../biller-icons';
import { B, inr, tabular } from './theme';
import { BillerHomeData, Bill, PayMode } from './types';
import { ManagerAvatar } from './CloseSheet';

/** Profile header: 54px avatar with green ring (face verified today) + live dot, greeting, name (21px, never all caps), branch, bell. */
export function Header({ d, onBell }: { d: BillerHomeData; onBell: () => void }) {
  const ini = d.user.name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 }}>
      <View
        style={{
          width: 54,
          height: 54,
          borderRadius: 27,
          borderWidth: 3,
          borderColor: d.user.faceVerifiedToday ? B.green : B.track,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: B.surface,
        }}
      >
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            backgroundColor: B.green,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text style={{ color: '#fff', fontWeight: '800', fontSize: 16 }}>{ini}</Text>
        </View>
        {d.attendance.checkedIn && <View style={{ position: 'absolute', right: 1, bottom: 1, width: 13, height: 13, borderRadius: 7, backgroundColor: '#34C27A', borderWidth: 2.5, borderColor: B.bg }} />}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: B.muted, fontSize: 12.5, fontWeight: '600' }}>{d.greeting}</Text>
        <Text numberOfLines={1} style={{ fontSize: 21, fontWeight: '800', color: B.ink, letterSpacing: -0.2 }}>{d.user.name}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><Store size={14} color={B.muted} /><Text style={{ color: B.muted, fontSize: 12.5 }}>{d.user.branchLabel}</Text></View>
      </View>
      <Pressable onPress={onBell} accessibilityLabel="Notifications" style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: B.surface, borderWidth: 1, borderColor: B.line, alignItems: 'center', justifyContent: 'center' }}><Bell size={20} color={B.ink} /></Pressable>
    </View>);
}

const Card = ({ children, style }: { children: React.ReactNode; style?: object }) => (
  <View style={[{ backgroundColor: B.surface, borderWidth: 1, borderColor: B.line, borderRadius: 24, padding: 16, marginBottom: 12 }, style]}>{children}</View>);
const Cap = ({ t }: { t: string }) => <Text style={{ fontSize: 12, fontWeight: '800', letterSpacing: 1.2, color: B.muted }}>{t.toUpperCase()}</Text>;
const sum = (b: Bill[]) => b.reduce((a, x) => a + x.amount, 0);

/** 1. Today card: 118px shift-time ring (time left), big sales number, bills + avg. Ring animates on change. */
export function TodayCard({ d }: { d: BillerHomeData }) {
  const total = d.sales.total, n = d.sales.bills.length;
  // No sales target needed: the ring shows shift time elapsed (shiftStart..shiftEnd).
  const [h0, h1] = [d.attendance.shiftStart, d.attendance.shiftEnd].map(t => parseInt(t, 10) + parseInt(t.split(':')[1] || '0', 10) / 60);
  const pct = Math.min(1, Math.max(0, (d.nowHour - h0) / (h1 - h0))), left = Math.max(0, h1 - d.nowHour), lh = Math.floor(left), lm = Math.round((left - lh) * 60);
  return (
    <Animated.View entering={FadeInDown.duration(350)}><Card style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
      <View
        accessible
        accessibilityLabel={`${lh} hours ${lm} minutes left in shift`}
        style={{
          width: 118,
          height: 118,
          borderRadius: 59,
          borderWidth: 11,
          borderColor: B.track,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: B.bg,
          overflow: 'hidden',
        }}
      >
        <View
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            height: `${Math.round(pct * 100)}%`,
            backgroundColor: B.greenSoft,
          }}
        />
        <Text style={[{ fontSize: 24, fontWeight: '800', color: B.ink }, tabular]}>{lh}h {String(lm).padStart(2, '0')}m</Text>
        <Text style={{ fontSize: 11, fontWeight: '700', color: B.muted, marginTop: 2 }}>left in shift</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Cap t="Sales today" />
        <Text style={[{ fontSize: 30, fontWeight: '800', color: B.ink, letterSpacing: -0.5, marginTop: 4 }, tabular]}>{inr(total)}</Text>
        <Text style={[{ fontSize: 12.5, color: B.muted }, tabular]}>Shift {d.attendance.shiftStart} – {d.attendance.shiftEnd}</Text>
        <View style={{ flexDirection: 'row', gap: 16, marginTop: 10 }}>
          <View><Text style={{ fontSize: 11, fontWeight: '700', color: B.muted }}>Bills</Text><Text style={[{ fontSize: 16, fontWeight: '800', color: B.ink }, tabular]}>{n}</Text></View>
          <View><Text style={{ fontSize: 11, fontWeight: '700', color: B.muted }}>Avg bill</Text><Text style={[{ fontSize: 16, fontWeight: '800', color: B.ink }, tabular]}>{inr(n ? total / n : 0)}</Text></View></View>
      </View>
    </Card></Animated.View>);
}

/** 2. Day-flow card. 4 steps (Check in, Open, Billing, Close) + hint + ONE primary button that follows the step.
 *  locked -> "Check in" | closed -> "Open counter" | open -> "New bill" + quiet "Close counter" | done -> disabled "Counter closed".
 *  Live (open) state uses the dark green gradient with white button; every other state is a white card with green button. */
export function DayFlowCard({ d, onCheckIn, onOpen, onBill, onClose }: { d: BillerHomeData; onCheckIn: () => void; onOpen: () => void; onBill: () => void; onClose: () => void }) {
  const c = d.counter, st = c.state === 'locked' ? 0 : c.state === 'closed' ? 1 : c.state === 'open' ? 2 : c.state === 'pending' ? 3 : 4, live = c.state === 'open';
  const cashIn = sum(d.sales.bills.filter(b => b.mode === 'Cash')), expected = c.openingCash + cashIn, n = d.sales.bills.length;
  const steps: [string, string][] = [['Check in', d.attendance.time || ''], ['Open', st > 1 ? c.since || '' : ''], ['Billing', st >= 2 ? `${n} bills` : ''], ['Close', st === 4 ? c.closedAt || '' : st === 3 ? 'Pending' : '']];
  const ink = live ? '#fff' : B.ink, mut = live ? 'rgba(255,255,255,.7)' : B.muted;
  const hint = st === 0 ? 'Check in with your face to unlock the counter.' : st === 1 ? 'Count your drawer cash to start billing.'
    : st === 2 ? `Drawer should hold ${inr(expected)} cash. Close at ${d.attendance.shiftEnd}.`
    : st === 3 ? `${inr(c.handover?.amount ?? 0)} cash sent to ${c.handover?.manager.name}. Waiting for them to confirm receipt.`
    : `Received by ${c.handover?.manager.name} at ${c.handover?.receivedAt}. ${!c.closeDiff ? 'Cash matched.' : `Cash was ${inr(Math.abs(c.closeDiff))}${c.closeDiff < 0 ? ' short.' : ' extra.'}`}`;
  const body = (
    <View style={{ padding: 18 }}>
      <View style={{ flexDirection: 'row', marginBottom: 16 }}>
        {steps.map(([l, t], i) => {
          const done = i < st || st === 4, cur = i === st;
          return (
            <View key={l} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
              {i > 0 && <View style={{ position: 'absolute', top: 11, right: '50%', width: '100%', height: 2, backgroundColor: done ? (live ? B.live : B.green) : live ? 'rgba(255,255,255,.2)' : B.track }} />}
              <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 2,
                backgroundColor: done ? (live ? B.live : B.green) : cur && !live ? B.surface : live ? 'transparent' : B.track,
                borderColor: done ? (live ? B.live : B.green) : cur ? (live ? '#fff' : B.amber) : live ? 'rgba(255,255,255,.25)' : B.track }}>
                {done && <Check size={13} strokeWidth={3} color={live ? B.greenDark : B.onGreen} />}</View>
              <Text style={{ fontSize: 12, fontWeight: '700', color: done || cur ? ink : mut }}>{l}</Text>
              <Text style={[{ fontSize: 11, color: mut, marginTop: -4, minHeight: 14 }, tabular]}>{t}</Text>
            </View>);
        })}
      </View>
      <Text style={[{ color: mut, lineHeight: 20, marginBottom: 14 }, tabular]}>{hint}</Text>
      {st === 0 && <Primary icon={<ScanFace size={20} color={B.onGreen} />} label="Check in" onPress={onCheckIn} />}
      {st === 1 && <Primary icon={<Banknote size={20} color={B.onGreen} />} label="Open counter" onPress={onOpen} />}
      {st === 2 && <><Primary icon={<Receipt size={20} color={B.greenDark} />} label="New bill" onPress={onBill} white />
        <Pressable onPress={onClose} style={{ alignItems: 'center', marginTop: 12 }}><Text style={{ fontWeight: '700', fontSize: 13.5, color: 'rgba(255,255,255,.8)' }}>Close counter</Text></Pressable></>}
      {st === 3 && c.handover && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: B.amberSoft, borderRadius: 18, padding: 10, paddingHorizontal: 14 }}>
        <ManagerAvatar m={c.handover.manager} size={34} />
        <View style={{ flex: 1 }}><Text style={{ fontSize: 14.5, fontWeight: '800', color: B.ink }}>Waiting for {c.handover.manager.name.split(' ')[0]}</Text><Text style={{ color: B.amber, fontWeight: '700', fontSize: 11.5 }}>Request sent {c.handover.sentAt}</Text></View>
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: B.amber }} /></View>}
      {st === 4 && <Primary icon={<Lock size={20} color={B.muted} />} label="Counter closed" disabled />}
    </View>);
  return live
    ? <Animated.View entering={FadeInDown.delay(50)} style={{ marginBottom: 12, borderRadius: 26, overflow: 'hidden' }}><LinearGradient colors={[B.greenDark, '#2A5A3A']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>{body}</LinearGradient></Animated.View>
    : <Animated.View entering={FadeInDown.delay(50)} style={{ marginBottom: 12, borderRadius: 26, backgroundColor: B.surface, borderWidth: 1, borderColor: B.line }}>{body}</Animated.View>;
}
const Primary = ({ label, icon, onPress, white, disabled }: { label: string; icon: React.ReactNode; onPress?: () => void; white?: boolean; disabled?: boolean }) => (
  <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" style={({ pressed }) => ({ height: 54, borderRadius: 18, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.98 : 1 }],
    backgroundColor: disabled ? B.track : white ? '#fff' : B.green })}>{icon}<Text style={{ fontSize: 16, fontWeight: '800', color: disabled ? B.muted : white ? B.greenDark : B.onGreen }}>{label}</Text></Pressable>);

const MODES: [PayMode, string][] = [['Cash', B.green], ['UPI', B.copper], ['Card', B.slate]];
/** 3. Payments: one 14px stacked bar (2px gaps, rounded ends) + 3 legend rows (swatch, name, "n bills · %", amount) + "Expected cash in drawer" chip while open.
 *  Hidden until the first bill. Text stays in ink/muted, never the series color. */
export function PaymentsCard({ d }: { d: BillerHomeData }) {
  const total = d.sales.total, bills = d.sales.bills;
  const expected = d.counter.openingCash + sum(bills.filter(b => b.mode === 'Cash'));
  return (
    <Card>
      <Cap t="Payments" />
      <View style={{ flexDirection: 'row', gap: 2, height: 14, marginVertical: 12 }}>
        {MODES.map(([m, col], i) => <View key={m} style={{ flex: Math.max(0.02, sum(bills.filter(b => b.mode === m))), backgroundColor: col, borderTopLeftRadius: i === 0 ? 7 : 0, borderBottomLeftRadius: i === 0 ? 7 : 0, borderTopRightRadius: i === 2 ? 7 : 0, borderBottomRightRadius: i === 2 ? 7 : 0 }} />)}
      </View>
      {MODES.map(([m, col], i) => { const bs = bills.filter(b => b.mode === m), v = sum(bs);
        return (
          <View key={m} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, borderTopWidth: i ? 1 : 0, borderTopColor: B.line }}>
            <View style={{ width: 12, height: 12, borderRadius: 4, backgroundColor: col }} />
            <Text style={{ flex: 1, fontWeight: '600', color: B.ink }}>{m}</Text>
            <Text style={[{ color: B.muted, fontSize: 12.5 }, tabular]}>{bs.length} bills · {total ? Math.round((v / total) * 100) : 0}%</Text>
            <Text style={[{ fontWeight: '800', color: B.ink }, tabular]}>{inr(v)}</Text>
          </View>); })}
      {d.counter.state === 'open' && <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8, padding: 12, borderRadius: 14, backgroundColor: B.greenSoft }}>
        <Text style={{ fontWeight: '700', fontSize: 13, color: B.green }}>Expected cash in drawer</Text><Text style={[{ fontWeight: '700', fontSize: 13, color: B.green }, tabular]}>{inr(expected)}</Text></View>}
    </Card>);
}

/** 4. Insights card with a segmented control: "By hour" | "Top items".
 *  By hour: 10 bars (10..19), 112px tall, 5px rounded tops, single green hue; current hour full opacity, others 45%, empty = track grey 3px stub.
 *  Tap a bar to select it (ring) and show "12:00-13:00 · ₹3,900 · 5 bills" below. Top items: 5 horizontal bars sorted by amount, direct amount labels. */
export function InsightsCard({ d }: { d: BillerHomeData }) {
  const [tab, setTab] = useState<'h' | 'i'>('h');
  const cur = Math.floor(d.nowHour);
  const [sel, setSel] = useState<number | null>(null);
  const hours = Array.from({ length: 10 }, (_, i) => 10 + i).map(h => {
    const bs = d.sales.bills.filter(b => parseInt(b.time, 10) === h);
    return { h, v: sum(bs), c: bs.length };
  });
  const peakHour = hours.reduce((a, b) => (b.v > a.v ? b : a), hours[0]!);
  const defaultHour = cur >= 10 && cur <= 19 ? cur : peakHour.h;
  const s = sel ?? defaultHour;
  const mx = Math.max(1, ...hours.map(x => x.v));
  const x = hours.find(y => y.h === s) ?? hours[0]!;
  const items: Record<string, number> = {}; d.sales.bills.forEach(b => (b.items?.length ? b.items : [{ name: b.topItem || 'Items', amount: b.amount }]).forEach(i => { items[i.name] = (items[i.name] || 0) + i.amount; }));
  const top = Object.entries(items).sort((a, b) => b[1] - a[1]).slice(0, 5);
  return (
    <Card>
      <View style={{ flexDirection: 'row', backgroundColor: B.bg, borderRadius: 12, padding: 3, marginBottom: 14 }}>
        {([['h', 'By hour'], ['i', 'Top items']] as const).map(([k, l]) => <Pressable key={k} onPress={() => setTab(k)} style={{ flex: 1, height: 34, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: tab === k ? B.surface : 'transparent' }}><Text style={{ fontWeight: '700', fontSize: 13, color: tab === k ? B.ink : B.muted }}>{l}</Text></Pressable>)}
      </View>
      {tab === 'h' ? <>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: 112, borderBottomWidth: 1, borderBottomColor: B.line }}>
          {hours.map(y => <Pressable key={y.h} onPress={() => setSel(y.h)} accessibilityLabel={`${y.h}:00 ${inr(y.v)}`} style={{ flex: 1, height: '100%', justifyContent: 'flex-end' }}>
            <View style={{ height: y.v ? `${Math.max(6, (y.v / mx) * 100)}%` : 3, borderTopLeftRadius: 5, borderTopRightRadius: 5, backgroundColor: y.v ? B.green : B.track, opacity: !y.v || y.h === cur || y.h === s ? 1 : 0.45, borderWidth: y.h === s && y.v ? 2 : 0, borderColor: B.greenSoft }} /></Pressable>)}
        </View>
        <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>{hours.map(y => <Text key={y.h} style={[{ flex: 1, textAlign: 'center', fontSize: 10.5, color: B.muted, fontWeight: '600' }, tabular]}>{y.h}</Text>)}</View>
        <Text style={[{ marginTop: 10, fontSize: 13, color: B.muted }, tabular]}><Text style={{ color: B.ink, fontWeight: '800' }}>{x.h}:00–{x.h + 1}:00</Text> · {inr(x.v)} · {x.c} {x.c === 1 ? 'bill' : 'bills'}{x.h === cur ? ' · now' : ''}</Text>
      </> : top.length === 0 ? (
        <Text style={{ textAlign: 'center', color: B.muted, paddingVertical: 12 }}>No line items yet — totals will appear after itemized bills.</Text>
      ) : top.map(([n, v]) => {
        const maxV = top[0]![1] || 1;
        return (
        <View key={n} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 }}>
          <Text numberOfLines={1} style={{ width: 130, fontWeight: '600', fontSize: 13.5, color: B.ink }}>{n}</Text>
          <View style={{ flex: 1, height: 10, borderRadius: 6, backgroundColor: B.track, overflow: 'hidden' }}><View style={{ width: `${(v / maxV) * 100}%`, height: '100%', backgroundColor: B.green, borderTopRightRadius: 6, borderBottomRightRadius: 6 }} /></View>
          <Text style={[{ minWidth: 62, textAlign: 'right', fontWeight: '800', fontSize: 13.5, color: B.ink }, tabular]}>{inr(v)}</Text>
        </View>);
      })}
    </Card>);
}

/** 5. Recent bills: last 4, newest first. Empty state before the first bill. */
export function RecentBills({ d }: { d: BillerHomeData }) {
  const bs = d.sales.bills.slice(0, 4);
  return (<>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginHorizontal: 2, marginBottom: 8 }}><Text style={{ fontSize: 17, fontWeight: '800', color: B.ink }}>Recent bills</Text><Text style={{ fontSize: 12.5, color: B.muted, fontWeight: '600' }}>{d.sales.bills.length} today</Text></View>
    <Card style={{ paddingVertical: 6 }}>
      {bs.map((b, i) => <View key={b.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, borderTopWidth: i ? 1 : 0, borderTopColor: B.line }}>
        <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: B.greenSoft, alignItems: 'center', justifyContent: 'center' }}><Receipt size={18} color={B.green} /></View>
        <View style={{ flex: 1 }}><Text style={{ fontSize: 14.5, fontWeight: '700', color: B.ink }}>{b.label}</Text><Text style={{ fontSize: 12.5, color: B.muted }}>{b.time} · {b.mode}</Text></View>
        <Text style={[{ fontWeight: '800', color: B.green }, tabular]}>{inr(b.amount)}</Text></View>)}
    </Card></>);
}
export const EmptyDay = ({ checkedIn }: { checkedIn: boolean }) => <Card><Text style={{ textAlign: 'center', color: B.muted, lineHeight: 20 }}>No bills yet. {checkedIn ? 'Open the counter to start billing.' : 'Check in to start your day.'}</Text></Card>;
