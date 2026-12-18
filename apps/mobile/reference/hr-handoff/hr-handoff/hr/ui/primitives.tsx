import React from 'react';
import { Pressable, Text, View, ViewStyle } from 'react-native';
import { ChevronRight, ArrowLeft } from 'lucide-react-native';
import { B, tabular } from '../theme';

export type Tone = 'ok' | 'warn' | 'mute';
const toneBg = { ok: B.greenSoft, warn: B.amberSoft, mute: B.track } as const;
const toneFg = { ok: B.green, warn: B.amber, mute: B.muted } as const;

export const Card = ({ children, style, onPress }: { children: React.ReactNode; style?: ViewStyle; onPress?: () => void }) => {
  const s = { backgroundColor: B.surface, borderRadius: 20, padding: 16, marginBottom: 12, ...style };
  return onPress ? <Pressable onPress={onPress} style={s}>{children}</Pressable> : <View style={s}>{children}</View>;
};
export const Section = ({ title, right }: { title: string; right?: string }) => (
  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 8, marginBottom: 8 }}>
    <Text style={{ fontSize: 17, fontWeight: '800', color: B.ink }}>{title}</Text>{right ? <Text style={{ color: B.muted, fontSize: 12 }}>{right}</Text> : null}
  </View>);
export const Pill = ({ tone = 'ok', children, onPress }: { tone?: Tone; children: string; onPress?: () => void }) => (
  <Pressable disabled={!onPress} onPress={onPress} style={{ backgroundColor: toneBg[tone], borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
    <Text style={{ color: toneFg[tone], fontSize: 12, fontWeight: '800' }}>{children}</Text></Pressable>);
export const Avatar = ({ label, icon, size = 40 }: { label?: string; icon?: React.ReactNode; size?: number }) => (
  <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: B.greenSoft, alignItems: 'center', justifyContent: 'center' }}>
    {icon ?? <Text style={{ color: B.green, fontWeight: '800' }}>{label?.[0]}</Text>}</View>);

/** THE list row. Employees, leave, advances, shifts, payslips, documents all use this. */
export function Row({ title, sub, avatar, icon, right, chevron, pills, onPress }: { title: string; sub?: string; avatar?: string; icon?: React.ReactNode; right?: React.ReactNode; chevron?: boolean; pills?: { tone?: Tone; text: string }[]; onPress?: () => void }) {
  return (
    <Pressable disabled={!onPress} onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: B.line }}>
      {(avatar || icon) && <Avatar label={avatar} icon={icon} />}
      <View style={{ flex: 1 }}>
        <Text style={{ color: B.ink, fontWeight: '800' }}>{title}</Text>
        {sub ? <Text style={{ color: B.muted, fontSize: 12, marginTop: 2 }}>{sub}</Text> : null}
        {pills?.length ? <View style={{ flexDirection: 'row', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>{pills.map((p, i) => <Pill key={i} tone={p.tone}>{p.text}</Pill>)}</View> : null}
      </View>
      {typeof right === 'string' ? <Text style={[{ color: B.ink, fontWeight: '800' }, tabular]}>{right}</Text> : right}
      {chevron ? <ChevronRight size={18} color={B.muted} /> : null}
    </Pressable>);
}
export const RowGroup = ({ children }: { children: React.ReactNode }) => <Card style={{ paddingVertical: 4 }}>{children}</Card>;

export function Btn({ label, onPress, kind = 'secondary', disabled, icon }: { label: string; onPress: () => void; kind?: 'primary' | 'secondary' | 'caution'; disabled?: boolean; icon?: React.ReactNode }) {
  const bg = kind === 'primary' ? B.green : kind === 'caution' ? B.amberSoft : B.surface; const fg = kind === 'primary' ? B.onGreen : kind === 'caution' ? B.amber : B.ink;
  return <Pressable disabled={disabled} onPress={onPress} style={{ minHeight: 48, borderRadius: 16, backgroundColor: bg, opacity: disabled ? 0.5 : 1, marginTop: 8, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', borderWidth: kind === 'secondary' ? 1 : 0, borderColor: B.line }}>
    {icon}<Text style={{ color: fg, fontWeight: '800' }}>{label}</Text></Pressable>;
}
export const ChipRow = ({ items, value, onChange }: { items: { key: string; label: string; count?: number }[]; value: string; onChange: (k: string) => void }) => (
  <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
    {items.map(c => { const on = c.key === value; return (
      <Pressable key={c.key} onPress={() => onChange(c.key)} style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: on ? B.greenDark : B.surface, flexDirection: 'row', gap: 6 }}>
        <Text style={{ color: on ? B.onGreen : B.ink, fontWeight: '800' }}>{c.label}</Text>
        {c.count ? <Text style={{ color: on ? B.onGreen : B.amber, fontWeight: '800' }}>{c.count}</Text> : null}</Pressable>); })}
  </View>);
export const StatTiles = ({ items }: { items: { label: string; value: string | number; warn?: boolean }[] }) => (
  <View style={{ flexDirection: 'row', gap: 8 }}>{items.map(i => (
    <View key={i.label} style={{ flex: 1, backgroundColor: B.bg, borderRadius: 14, padding: 10 }}>
      <Text style={{ color: B.muted, fontSize: 11 }}>{i.label}</Text>
      <Text style={[{ fontSize: 22, fontWeight: '800', color: i.warn ? B.amber : B.ink }, tabular]}>{i.value}</Text></View>))}</View>);
export const KV = ({ k, v }: { k: string; v: string }) => (
  <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: B.line }}>
    <Text style={{ color: B.muted }}>{k}</Text><Text style={[{ color: B.ink, fontWeight: '800', flexShrink: 1, textAlign: 'right' }, tabular]}>{v}</Text></View>);
export const Hint = ({ children }: { children: string }) => <Text style={{ color: B.muted, fontSize: 12, marginVertical: 8 }}>{children}</Text>;
/** warn = needs action (amber). lock = permission missing (grey). info = neutral. */
export const Banner = ({ kind = 'warn', title, body, onPress }: { kind?: 'warn' | 'lock' | 'info'; title?: string; body: string; onPress?: () => void }) => (
  <Pressable disabled={!onPress} onPress={onPress} style={{ backgroundColor: kind === 'warn' ? B.amberSoft : B.track, borderRadius: 16, padding: 14, marginBottom: 12, borderLeftWidth: kind === 'warn' ? 4 : 0, borderLeftColor: B.amber }}>
    {title ? <Text style={{ color: kind === 'warn' ? B.amber : B.ink, fontWeight: '800' }}>{title}</Text> : null}<Text style={{ color: B.ink, fontSize: 13 }}>{body}</Text></Pressable>);
export const EmptyState = ({ title = 'All clear', body = 'Nothing waiting here.' }) => (
  <Card style={{ alignItems: 'center' }}><Text style={{ fontWeight: '800', color: B.green }}>{title}</Text><Text style={{ color: B.muted }}>{body}</Text></Card>);
export const PageHeader = ({ title, sub, onBack, action }: { title: string; sub?: string; onBack?: () => void; action?: React.ReactNode }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 }}>
    {onBack ? <Pressable onPress={onBack} accessibilityLabel="Back" style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: B.surface, alignItems: 'center', justifyContent: 'center' }}><ArrowLeft size={20} color={B.ink} /></Pressable> : null}
    <View style={{ flex: 1 }}><Text style={{ fontSize: onBack ? 24 : 26, fontWeight: '800', color: B.ink }}>{title}</Text>{sub ? <Text style={{ color: B.muted, fontSize: 12 }}>{sub}</Text> : null}</View>{action}</View>);
/** Draft -> Approved -> Paid. Reused for payroll run and (optionally) incentive run DRAFT/FINALIZED/PAID. */
export const Stepper3 = ({ at, labels = ['Draft', 'Approved', 'Paid'] }: { at: 0 | 1 | 2; labels?: [string, string, string] }) => (
  <View>
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>{[0, 1, 2].map(i => (
      <React.Fragment key={i}>{i ? <View style={{ flex: 1, height: 3, backgroundColor: i <= at ? B.green : B.track }} /> : null}
        <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: i <= at ? B.green : B.track }} /></React.Fragment>))}</View>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>{labels.map(l => <Text key={l} style={{ color: B.muted, fontSize: 11 }}>{l}</Text>)}</View></View>);
