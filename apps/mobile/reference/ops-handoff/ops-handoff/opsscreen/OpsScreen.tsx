// Presentational. Spec: reference/hivery-branch-operations.html. Tabs: "Today" (tasks by urgency + log) and "Report" (compliance, task-wise day strip, recent entries). Filter chips: All | Tools & service | Hygiene.
import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle } from 'react-native-svg';
import { Bike, Camera, Check, FileText, Sparkles, Share2, SimCard, Store, Tv, Zap } from 'lucide-react-native';
import { B, tabular } from './theme';
import { Category, OpsData, OpsTask, SaveLog } from './types';
import { addDays, doneOn, expectedDates, lastLog, logsOf, monthLogs, needsAction, nextDue, statusOf, taskStats } from './opsStats';
import { LogSheet } from './LogSheet';

type Props = { data: OpsData; onShare: () => void; onPickPhoto: () => Promise<string | null>; onSave: (p: SaveLog) => Promise<void> };
const ICON: Record<OpsTask['icon'], any> = { spray: Sparkles, tv: Tv, generator: Zap, bike: Bike, sim: SimCard, other: FileText };
const TONE = { green: [B.greenSoft, B.green], red: [B.redSoft, B.red], amber: [B.amberSoft, B.amber], grey: [B.track, B.muted] } as const;
const fd = (iso: string) => new Date(iso + 'T00:00:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });

export function OpsScreen({ data, onShare, onPickPhoto, onSave }: Props) {
  const [tab, setTab] = useState<'today' | 'report'>('today'); const [f, setF] = useState<'all' | Category>('all'); const [log, setLog] = useState<OpsTask | null>(null);
  const tasks = data.tasks.filter(t => f === 'all' || t.category === f), sts = tasks.map(t => ({ t, s: statusOf(data, t) }));
  const act = sts.filter(x => needsAction(x.s)), done = sts.filter(x => x.s.kind === 'done'), up = sts.filter(x => x.s.kind === 'upcoming'), tot = act.length + done.length;
  const badge = data.tasks.filter(t => ['late', 'overdue'].includes(statusOf(data, t).kind)).length;
  return (
    <View style={{ flex: 1, backgroundColor: B.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 54, paddingBottom: 10 }}>
        <View style={{ flex: 1 }}><Text style={{ fontSize: 22, fontWeight: '800', color: B.ink, letterSpacing: -0.3 }}>Branch operations</Text><View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><Store size={14} color={B.muted} /><Text style={{ color: B.muted, fontSize: 12.5 }}>{data.branchCode} · {fd(data.todayISO)}</Text></View></View>
        <Pressable onPress={onShare} accessibilityLabel="Share report" style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: B.surface, borderWidth: 1, borderColor: B.line, alignItems: 'center', justifyContent: 'center' }}><Share2 size={20} color={B.ink} /></Pressable></View>
      <View style={{ flexDirection: 'row', backgroundColor: B.surface, borderWidth: 1, borderColor: B.line, borderRadius: 14, padding: 3, marginHorizontal: 16, marginBottom: 10 }}>
        {([['today', 'Today'], ['report', 'Report']] as const).map(([k, l]) => <Pressable key={k} onPress={() => setTab(k)} style={{ flex: 1, height: 38, borderRadius: 11, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: tab === k ? B.greenSoft : 'transparent' }}><Text style={{ fontWeight: '700', color: tab === k ? B.green : B.muted }}>{l}</Text>{k === 'today' && badge > 0 && <View style={{ minWidth: 20, height: 20, borderRadius: 10, backgroundColor: B.red, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 }}><Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>{badge}</Text></View>}</Pressable>)}</View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, marginBottom: 12 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
          {([['all', 'All'], ['Tools & service', 'Tools & service'], ['Hygiene', 'Hygiene']] as const).map(([k, l]) => <Pressable key={k} onPress={() => setF(k)} style={{ height: 36, paddingHorizontal: 14, borderRadius: 18, justifyContent: 'center', backgroundColor: f === k ? B.green : B.surface, borderWidth: 1, borderColor: f === k ? B.green : B.line }}><Text style={{ fontWeight: '700', fontSize: 13, color: f === k ? B.onGreen : B.muted }}>{l}</Text></Pressable>)}</ScrollView>
        {tab === 'today' ? <>
          <TodayHero done={done.length} tot={tot} act={act} />
          {act.length > 0 && <><Cap t="Needs action" n={act.length} />{[...act].sort((a, b) => Number(b.s.tone === 'red') - Number(a.s.tone === 'red')).map((x, i) => <TaskCard key={x.t.id} {...x} i={i} data={data} onLog={() => setLog(x.t)} />)}</>}
          {done.length > 0 && <><Cap t="Done today" n={done.length} />{done.map((x, i) => <TaskCard key={x.t.id} {...x} i={i} data={data} onLog={() => setLog(x.t)} />)}</>}
          {up.length > 0 && <><Cap t="Upcoming" n={up.length} />{up.map((x, i) => <TaskCard key={x.t.id} {...x} i={i} data={data} onLog={() => setLog(x.t)} />)}</>}
        </> : <ReportTab data={data} tasks={tasks} onShare={onShare} />}
      </ScrollView>
      {log && <LogSheet key={log.id} visible task={log} dateLabel={new Date(data.todayISO + 'T00:00:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })} timeLabel={data.nowHHmm}
        nextLabel={log.everyDays > 1 ? `Next due: ${fd(addDays(data.todayISO, log.everyDays))} (${log.frequency.toLowerCase()})` : `Next entry due tomorrow by ${log.dueTime ?? 'end of day'}`}
        onPickPhoto={onPickPhoto} onClose={() => setLog(null)} onSave={async p => { await onSave(p); setLog(null); }} />}
    </View>);
}
const Cap = ({ t, n }: { t: string; n?: number }) => <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 16, marginBottom: 8, marginHorizontal: 2 }}><Text style={{ fontSize: 12, fontWeight: '800', letterSpacing: 1.2, color: B.muted }}>{t.toUpperCase()}</Text>{n != null && <View style={{ backgroundColor: B.track, borderRadius: 99, paddingHorizontal: 8 }}><Text style={{ fontWeight: '800', color: B.ink }}>{n}</Text></View>}</View>;
const Pill = ({ tone, text }: { tone: keyof typeof TONE; text: string }) => <View style={{ height: 26, paddingHorizontal: 10, borderRadius: 13, backgroundColor: TONE[tone][0], justifyContent: 'center' }}><Text style={{ fontSize: 12, fontWeight: '800', color: TONE[tone][1] }}>{text}</Text></View>;

/** Today hero: ring (done / actionable), "n to do", red pill for late/overdue, amber pill for due later. */
function TodayHero({ done, tot, act }: { done: number; tot: number; act: { s: { tone: string } }[] }) {
  const over = act.filter(x => x.s.tone === 'red').length, C = 2 * Math.PI * 43, pct = tot ? done / tot : 0;
  return (
    <Animated.View entering={FadeInDown.duration(300)} style={{ borderRadius: 22, overflow: 'hidden', marginBottom: 4 }}><LinearGradient colors={[B.greenDark, '#2A5A3A']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: 16, flexDirection: 'row', alignItems: 'center', gap: 16 }}>
      <View accessible accessibilityLabel={`${done} of ${tot} tasks done`} style={{ width: 96, height: 96 }}>
        <Svg width={96} height={96} style={{ transform: [{ rotate: '-90deg' }] }}><Circle cx={48} cy={48} r={43} stroke="rgba(255,255,255,.2)" strokeWidth={10} fill="none" /><Circle cx={48} cy={48} r={43} stroke={B.live} strokeWidth={10} fill="none" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - pct)} /></Svg>
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}><Text style={[{ fontSize: 22, fontWeight: '800', color: '#fff' }, tabular]}>{done}/{tot}</Text><Text style={{ fontSize: 10.5, fontWeight: '700', color: 'rgba(255,255,255,.75)' }}>done today</Text></View></View>
      <View style={{ flex: 1, gap: 6 }}><Text style={{ fontSize: 12, fontWeight: '800', letterSpacing: 1.2, color: 'rgba(255,255,255,.7)' }}>TODAY</Text><Text style={{ fontSize: 22, fontWeight: '800', color: '#fff' }}>{act.length ? `${act.length} to do` : 'All done'}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{over > 0 && <Pill tone="red" text={`${over} late or overdue`} />}{act.length - over > 0 && <Pill tone="amber" text={`${act.length - over} due later today`} />}{!act.length && <Pill tone="green" text="Great work" />}</View></View>
    </LinearGradient></Animated.View>);
}
/** Task card: icon tile (tone follows status), name, frequency tag + category, status pill. Needs action: primary "Log cleaning/work" button + "Last done <date>" for weekly/monthly. Done: green strip "Logged by X · n photos". Upcoming: next due + "Log early". */
function TaskCard({ t, s, i, data, onLog }: { t: OpsTask; s: ReturnType<typeof statusOf>; i: number; data: OpsData; onLog: () => void }) {
  const Icon = ICON[t.icon], [bg, fg] = TONE[s.tone === 'grey' ? 'green' : s.tone], l = lastLog(data, t), hy = t.category === 'Hygiene';
  return (
    <Animated.View entering={FadeInDown.delay(i * 35).duration(300)} style={{ backgroundColor: B.surface, borderWidth: 1, borderColor: B.line, borderRadius: 22, padding: 16, marginBottom: 12 }}>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
        <View style={{ width: 46, height: 46, borderRadius: 15, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}><Icon size={22} color={fg} /></View>
        <View style={{ flex: 1 }}><Text style={{ fontSize: 16, fontWeight: '800', color: B.ink }}>{t.name}</Text><View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 5 }}><View style={{ height: 22, paddingHorizontal: 8, borderRadius: 11, backgroundColor: B.track, justifyContent: 'center' }}><Text style={{ fontSize: 11.5, fontWeight: '800', color: B.muted }}>{t.frequency}</Text></View><Text style={{ color: B.muted, fontSize: 12.5 }}>{t.category}</Text></View></View>
        <Pill tone={s.tone} text={s.text} /></View>
      {s.kind === 'done' && l && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10, padding: 8, paddingHorizontal: 12, borderRadius: 12, backgroundColor: B.greenSoft }}><Check size={16} color={B.green} /><Text style={{ color: B.green, fontWeight: '700', fontSize: 13 }}>Logged by {l.by} · {l.photoCount} photos</Text></View>}
      {s.kind === 'upcoming' && <><Text style={[{ marginTop: 10, color: B.muted, fontSize: 12.5 }, tabular]}>Next due {fd(nextDue(data, t))}{l ? ` · last done ${fd(l.date)}` : ''}</Text><Pressable onPress={onLog} style={btn(B.greenSoft)}><Text style={{ fontWeight: '800', fontSize: 15, color: B.green }}>Log early</Text></Pressable></>}
      {needsAction(s) && <><Pressable onPress={onLog} accessibilityRole="button" style={btn(B.green)}><Camera size={20} color={B.onGreen} /><Text style={{ fontWeight: '800', fontSize: 15, color: B.onGreen }}>Log {hy ? 'cleaning' : 'work'}</Text></Pressable>{t.everyDays > 1 && l && <Text style={{ color: B.muted, fontSize: 12.5, marginTop: 8 }}>Last done {fd(l.date)}</Text>}</>}
    </Animated.View>);
}
const btn = (bg: string) => ({ height: 48, borderRadius: 15, backgroundColor: bg, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', marginTop: 12 } as const);

/** Report: compliance hero (done on time / scheduled), then per task a day strip (green = logged, red = missed, grey = not due, today outlined) with % and "n of m on time · k missed", then recent entries. */
function ReportTab({ data, tasks, onShare }: { data: OpsData; tasks: OpsTask[]; onShare: () => void }) {
  const ss = tasks.map(t => ({ t, ...taskStats(data, t) })), e = ss.reduce((a, x) => a + x.expected, 0), d = ss.reduce((a, x) => a + x.done, 0), logs = monthLogs(data, tasks).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
  const DIM = new Date(Number(data.todayISO.slice(0, 4)), Number(data.todayISO.slice(5, 7)), 0).getDate(), todayN = Number(data.todayISO.slice(8));
  return (<>
    <View style={{ borderRadius: 22, overflow: 'hidden', marginBottom: 4 }}><LinearGradient colors={[B.greenDark, '#2A5A3A']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: 16 }}>
      <Text style={{ fontSize: 12, fontWeight: '800', letterSpacing: 1.2, color: 'rgba(255,255,255,.7)' }}>{data.monthLabel.toUpperCase()} · COMPLIANCE</Text>
      <Text style={[{ fontSize: 38, fontWeight: '800', color: '#fff' }, tabular]}>{e ? Math.round((d / e) * 100) : 0}<Text style={{ fontSize: 18 }}>%</Text></Text>
      <Text style={{ color: 'rgba(255,255,255,.8)', fontSize: 13 }}>{d} of {e} scheduled entries logged on time</Text>
      <View style={{ flexDirection: 'row', marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,.18)' }}>{[['Logged', logs.length], ['Missed', e - d], ['Photos', logs.reduce((a, x) => a + x.photoCount, 0)]].map(([l, v]) => <View key={String(l)} style={{ flex: 1 }}><Text style={{ fontSize: 11.5, fontWeight: '700', color: 'rgba(255,255,255,.7)' }}>{l}</Text><Text style={[{ fontSize: 18, fontWeight: '800', color: '#fff' }, tabular]}>{v}</Text></View>)}</View></LinearGradient></View>
    <Cap t="Task-wise" />
    <View style={{ backgroundColor: B.surface, borderWidth: 1, borderColor: B.line, borderRadius: 22, padding: 16, marginBottom: 12 }}>
      {ss.map(({ t, expected, done, missed }) => { const ex = expectedDates(data, t), ls = logsOf(data, t.id);
        return (
          <View key={t.id} style={{ marginBottom: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}><Text style={{ flex: 1, fontSize: 15, fontWeight: '800', color: B.ink }}>{t.name}</Text><Text style={{ color: B.muted, fontWeight: '600' }}>{t.frequency}</Text><Text style={[{ fontWeight: '800', color: B.ink }, tabular]}>{expected ? Math.round((done / expected) * 100) : 0}%</Text></View>
            <View style={{ flexDirection: 'row', gap: 2, marginTop: 8 }}>
              {Array.from({ length: DIM }, (_, k) => { const n = k + 1, iso = data.todayISO.slice(0, 8) + String(n).padStart(2, '0'), fu = n > todayN, lg = ls.some(x => x.date === iso), miss = ex.includes(iso) && !doneOn(data, t, iso);
                return <View key={n} style={{ flex: 1, height: 16, borderRadius: 4, backgroundColor: fu ? B.track : lg ? B.green : miss ? B.red : B.track, opacity: fu ? 0.4 : miss ? 0.85 : 1, borderWidth: n === todayN ? 2 : 0, borderColor: B.greenSoft }} />; })}</View>
            <Text style={{ color: B.muted, fontSize: 12.5, marginTop: 4 }}>{done} of {expected} on time{missed > 0 ? <Text style={{ color: B.red, fontWeight: '700' }}> · {missed} missed</Text> : null}</Text></View>); })}
      <View style={{ flexDirection: 'row', gap: 14, flexWrap: 'wrap' }}>{[['Logged', B.green], ['Missed', B.red], ['Not due', B.track]].map(([l, c]) => <View key={l} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><View style={{ width: 12, height: 12, borderRadius: 4, backgroundColor: c }} /><Text style={{ color: B.muted, fontSize: 12 }}>{l}</Text></View>)}</View></View>
    <Cap t="Recent entries" />
    <View style={{ backgroundColor: B.surface, borderWidth: 1, borderColor: B.line, borderRadius: 22, paddingHorizontal: 16, marginBottom: 12 }}>
      {logs.slice(0, 6).map((x, i) => { const t = data.tasks.find(q => q.id === x.taskId)!, Icon = ICON[t.icon];
        return <View key={x.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: B.line }}><View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: B.greenSoft, alignItems: 'center', justifyContent: 'center' }}><Icon size={20} color={B.green} /></View>
          <View style={{ flex: 1 }}><Text style={{ fontWeight: '700', fontSize: 14.5, color: B.ink }}>{t.name}</Text><Text style={[{ color: B.muted, fontSize: 12.5 }, tabular]}>{fd(x.date)} · {x.time} · {x.by} · {x.photoCount} {x.photoCount === 1 ? 'photo' : 'photos'}{x.amount ? ` · ₹${x.amount}` : ''}</Text></View></View>; })}</View>
    <Pressable onPress={onShare} style={btn(B.greenSoft)}><Share2 size={18} color={B.green} /><Text style={{ fontWeight: '800', color: B.green }}>Share report PDF</Text></Pressable>
  </>);
}
export default OpsScreen;
