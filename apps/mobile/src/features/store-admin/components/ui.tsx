import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, TextProps, TextStyle, View, ViewStyle, LayoutChangeEvent, ScrollView, StyleProp } from 'react-native';
import Animated, {
  FadeInDown, ZoomIn, interpolateColor, useAnimatedStyle, useSharedValue, withSpring, withTiming, withRepeat, Easing,
} from 'react-native-reanimated';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme } from '../theme/ThemeProvider';
import type { Tone } from '../lib/orders';
import { formatINR } from '../lib/orders';

export type IconName = React.ComponentProps<typeof Feather>['name'];
export const Icon = ({ name, size = 20, color }: { name: IconName; size?: number; color?: string }) => {
  const { c } = useTheme();
  return <Feather name={name} size={size} color={color ?? c.text} />;
};

/* ---------- text ---------- */
type V = 'display' | 'h1' | 'h2' | 'h3' | 'body' | 'bodyStrong' | 'small' | 'label' | 'mono' | 'money';
export function T({ v = 'body', color, style, ...rest }: TextProps & { v?: V; color?: string }) {
  const { c, fonts } = useTheme();
  const base: Record<V, TextStyle> = {
    display: { fontFamily: fonts.display, fontSize: 40, letterSpacing: -1.2, lineHeight: 44 },
    h1: { fontFamily: fonts.display, fontSize: 30, letterSpacing: -0.8, lineHeight: 34 },
    h2: { fontFamily: fonts.displayBold, fontSize: 19, letterSpacing: -0.2 },
    h3: { fontFamily: fonts.displayBold, fontSize: 16 },
    body: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
    bodyStrong: { fontFamily: fonts.bodySemi, fontSize: 14 },
    small: { fontFamily: fonts.body, fontSize: 12, color: c.muted, lineHeight: 16 },
    label: { fontFamily: fonts.bodySemi, fontSize: 11.5, letterSpacing: 0.8, textTransform: 'uppercase', color: c.muted },
    mono: { fontFamily: fonts.mono, fontSize: 12.5 },
    money: { fontFamily: fonts.display, fontSize: 19, fontVariant: ['tabular-nums'] },
  };
  return <Text {...rest} style={[{ color: c.text }, base[v], color ? { color } : null, style]} />;
}

/* ---------- entering animation ---------- */
export const Rise = ({ i = 0, children, style }: { i?: number; children: React.ReactNode; style?: StyleProp<ViewStyle> }) => (
  <Animated.View entering={FadeInDown.delay(Math.min(i * 45, 480)).springify().damping(18)} style={style}>{children}</Animated.View>
);

/* ---------- screen ---------- */
export function Screen({ children, bottomPad = 120, scroll = true }: { children: React.ReactNode; bottomPad?: number; scroll?: boolean }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const pad = { paddingTop: insets.top + 6, paddingHorizontal: 18, paddingBottom: bottomPad + insets.bottom };
  if (!scroll) return <View style={[{ flex: 1, backgroundColor: c.bg }, pad]}>{children}</View>;
  return <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={pad} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">{children}</ScrollView>;
}

export function BigHeader({ title, subtitle, right }: { title: string; subtitle?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <Rise style={styles.bigh}>
      <View style={{ flex: 1 }}>
        <T v="h1">{title}</T>
        {subtitle ? (typeof subtitle === 'string' ? <T v="small" style={{ marginTop: 6 }}>{subtitle}</T> : subtitle) : null}
      </View>
      {right}
    </Rise>
  );
}

export function NavHeader({ title, subtitle, right, mono }: { title: string; subtitle?: string; right?: React.ReactNode; mono?: boolean }) {
  const nav = useNavigation();
  return (
    <View style={styles.navh}>
      <IconBtn name="chevron-left" onPress={() => nav.goBack()} label="Back" />
      <View style={{ flex: 1, minWidth: 0 }}>
        <T v={mono ? 'mono' : 'h3'} numberOfLines={1} style={mono ? { fontSize: 15 } : null}>{title}</T>
        {subtitle ? <T v="small" numberOfLines={1}>{subtitle}</T> : null}
      </View>
      {right ?? <View style={{ width: 42 }} />}
    </View>
  );
}

/* ---------- press scale ---------- */
const AP = Animated.createAnimatedComponent(Pressable);
export function Press({ onPress, style, children, haptic = true, disabled, label }: {
  onPress?: () => void; style?: StyleProp<ViewStyle>; children: React.ReactNode; haptic?: boolean; disabled?: boolean; label?: string;
}) {
  const s = useSharedValue(1);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <AP
      accessibilityRole="button" accessibilityLabel={label} disabled={disabled}
      onPressIn={() => (s.value = withSpring(0.96, { damping: 15 }))}
      onPressOut={() => (s.value = withSpring(1, { damping: 12 }))}
      onPress={() => { if (haptic) Haptics.selectionAsync(); onPress?.(); }}
      style={[style as any, a, disabled ? { opacity: 0.45 } : null]}
    >{children}</AP>
  );
}

export function IconBtn({ name, onPress, label, dot }: { name: IconName; onPress?: () => void; label: string; dot?: boolean }) {
  const { c } = useTheme();
  return (
    <Press onPress={onPress} label={label} style={[styles.iconbtn, { backgroundColor: c.surface, borderColor: c.line }]}>
      <Icon name={name} size={19} />
      {dot ? <View style={[styles.dot, { backgroundColor: c.bad, borderColor: c.surface }]} /> : null}
    </Press>
  );
}

/* ---------- buttons ---------- */
type BtnKind = 'primary' | 'secondary' | 'ghost' | 'danger';
export function Btn({ title, icon, kind = 'primary', onPress, small, loading, disabled, style }: {
  title: string; icon?: IconName; kind?: BtnKind; onPress?: () => void; small?: boolean; loading?: boolean; disabled?: boolean; style?: ViewStyle;
}) {
  const { c, fonts } = useTheme();
  const bg = { primary: c.primary, secondary: c.surface2, ghost: c.surface, danger: c.badSoft }[kind];
  const fg = { primary: c.onPrimary, secondary: c.text, ghost: c.text, danger: c.bad }[kind];
  return (
    <Press onPress={onPress} disabled={disabled || loading} label={title}
      style={[styles.btn, { backgroundColor: bg, height: small ? 40 : 50, borderRadius: small ? 13 : 16 },
        kind === 'ghost' ? { borderWidth: 1, borderColor: c.line } : null,
        kind === 'primary' ? { shadowColor: c.primary, shadowOpacity: 0.35, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 4 } : null,
        style] as StyleProp<ViewStyle>}>
      {loading ? <Spinner color={fg} /> : icon ? <Feather name={icon} size={small ? 15 : 18} color={fg} /> : null}
      <Text style={{ color: fg, fontFamily: fonts.bodyBold, fontSize: small ? 13.5 : 15 }}>{title}</Text>
    </Press>
  );
}

export function Spinner({ color }: { color: string }) {
  const r = useSharedValue(0);
  useEffect(() => { r.value = withRepeat(withTiming(360, { duration: 700, easing: Easing.linear }), -1, false); }, []);
  const a = useAnimatedStyle(() => ({ transform: [{ rotate: `${r.value}deg` }] }));
  return <Animated.View style={[{ width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: color, borderRightColor: 'transparent' }, a]} />;
}

export function AiBtn({ title, onPress, loading }: { title: string; onPress: () => void; loading?: boolean }) {
  const { c, fonts } = useTheme();
  return (
    <Press onPress={onPress} label={title} style={[styles.ai, { backgroundColor: c.primarySoft }]}>
      {loading ? <Spinner color={c.primaryInk} /> : <Feather name="zap" size={13} color={c.primaryInk} />}
      <Text style={{ color: c.primaryInk, fontFamily: fonts.bodyBold, fontSize: 12 }}>{loading ? 'Working…' : title}</Text>
    </Press>
  );
}

/* ---------- surfaces ---------- */
export function Card({ children, style, i = 0 }: { children: React.ReactNode; style?: ViewStyle; i?: number }) {
  const { c } = useTheme();
  return <Rise i={i} style={StyleSheet.flatten([styles.card, { backgroundColor: c.surface, borderColor: c.line }, style])}>{children}</Rise>;
}
export function CardHeader({ title, right }: { title: string; right?: React.ReactNode }) {
  return <View style={styles.cardh}><T v="h3">{title}</T>{right}</View>;
}

export function Pill({ label, tone = 'neutral', icon }: { label: string; tone?: Tone; icon?: IconName }) {
  const { c, fonts } = useTheme();
  const map: Record<Tone, [string, string]> = {
    ok: [c.ok, c.okSoft], warn: [c.warn, c.warnSoft], bad: [c.bad, c.badSoft], info: [c.info, c.infoSoft],
    primary: [c.primaryInk, c.primarySoft], neutral: [c.muted, c.surface2],
  };
  const [fg, bg] = map[tone];
  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      {icon ? <Feather name={icon} size={11} color={fg} /> : null}
      <Text style={{ color: fg, fontFamily: fonts.bodyBold, fontSize: 11 }}>{label}</Text>
    </View>
  );
}

export function Note({ tone, icon, title, body }: { tone: 'ok' | 'warn' | 'bad' | 'info'; icon: IconName; title: string; body?: string }) {
  const { c, fonts } = useTheme();
  const fg = c[tone]; const bg = c[(tone + 'Soft') as 'okSoft'];
  return (
    <View style={[styles.note, { backgroundColor: bg }]}>
      <Feather name={icon} size={18} color={fg} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: fg, fontFamily: fonts.bodyBold, fontSize: 13 }}>{title}</Text>
        {body ? <Text style={{ color: fg, fontFamily: fonts.body, fontSize: 12, lineHeight: 16, opacity: 0.92 }}>{body}</Text> : null}
      </View>
    </View>
  );
}

export function KV({ k, v, strong }: { k: string; v: React.ReactNode; strong?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={[styles.kv, { borderTopColor: c.line, borderStyle: strong ? 'solid' : 'dashed' }]}>
      <T v="small" style={{ fontSize: 13.5 }}>{k}</T>
      {typeof v === 'string' ? <T v={strong ? 'money' : 'bodyStrong'} style={strong ? { fontSize: 17 } : null}>{v}</T> : v}
    </View>
  );
}

/* ---------- chips ---------- */
export function Chips<K extends string>({ items, value, onChange }: { items: { key: K; label: string; count?: number }[]; value: K; onChange: (k: K) => void }) {
  const { c, fonts } = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -18, marginTop: 12 }} contentContainerStyle={{ paddingHorizontal: 18, gap: 8 }}>
      {items.map((it) => {
        const on = it.key === value;
        return (
          <Press key={it.key} onPress={() => onChange(it.key)} label={it.label}
            style={[styles.chip, { backgroundColor: on ? c.text : c.surface, borderColor: on ? c.text : c.line }]}>
            <Text style={{ color: on ? c.bg : c.text, fontFamily: fonts.bodySemi, fontSize: 13 }}>{it.label}</Text>
            {it.count != null ? (
              <View style={[styles.chipCount, { backgroundColor: on ? 'rgba(255,255,255,0.18)' : c.surface2 }]}>
                <Text style={{ color: on ? c.bg : c.muted, fontFamily: fonts.bodyBold, fontSize: 11 }}>{it.count}</Text>
              </View>
            ) : null}
          </Press>
        );
      })}
    </ScrollView>
  );
}

/* ---------- segmented with sliding indicator ---------- */
export function Segmented<K extends string>({ items, value, onChange }: { items: { key: K; label: string }[]; value: K; onChange: (k: K) => void }) {
  const { c, fonts } = useTheme();
  const [w, setW] = useState(0);
  const idx = items.findIndex((i) => i.key === value);
  const x = useSharedValue(0);
  const segW = (w - 8) / items.length;
  useEffect(() => { x.value = withSpring(idx * segW, { damping: 20, stiffness: 220 }); }, [idx, segW]);
  const a = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <View onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)} style={[styles.seg, { backgroundColor: c.surface2 }]}>
      {w > 0 && <Animated.View style={[styles.segInd, { width: segW, backgroundColor: c.surface }, a]} />}
      {items.map((it) => (
        <Pressable key={it.key} accessibilityRole="tab" accessibilityState={{ selected: it.key === value }}
          onPress={() => { Haptics.selectionAsync(); onChange(it.key); }} style={styles.segBtn}>
          <Text style={{ fontFamily: fonts.bodySemi, fontSize: 13, color: it.key === value ? c.text : c.muted }}>{it.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/* ---------- switch ---------- */
export function Switch({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  const { c } = useTheme();
  const p = useSharedValue(value ? 1 : 0);
  useEffect(() => { p.value = withSpring(value ? 1 : 0, { damping: 14, stiffness: 260 }); }, [value]);
  const track = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(p.value, [0, 1], [c.line, c.primary]) }));
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: p.value * 16 }] }));
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: value }}
      onPress={() => { Haptics.selectionAsync(); onChange(!value); }}>
      <Animated.View style={[styles.sw, track]}>
        <Animated.View style={[styles.knob, { backgroundColor: c.surface }, knob]} />
      </Animated.View>
    </Pressable>
  );
}

export function ToggleRow({ title, body, value, onChange, first }: { title: string; body?: string; value: boolean; onChange: (v: boolean) => void; first?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={[styles.tog, { borderTopColor: c.line, borderTopWidth: first ? 0 : 1 }]}>
      <View style={{ flex: 1, gap: 2 }}><T v="bodyStrong">{title}</T>{body ? <T v="small">{body}</T> : null}</View>
      <Switch value={value} onChange={onChange} label={title} />
    </View>
  );
}

/* ---------- inputs ---------- */
export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (s: string) => void; placeholder: string }) {
  const { c, fonts } = useTheme();
  const [focus, setFocus] = useState(false);
  return (
    <View style={[styles.search, { backgroundColor: c.surface, borderColor: focus ? c.primary : c.line }]}>
      <Feather name="search" size={17} color={c.muted} />
      <TextInput value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={c.muted}
        onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
        style={{ flex: 1, color: c.text, fontFamily: fonts.body, fontSize: 14 }} returnKeyType="search" />
      {value ? <Pressable onPress={() => onChange('')} accessibilityLabel="Clear search"><Feather name="x" size={16} color={c.muted} /></Pressable> : null}
    </View>
  );
}

export function Field({ label, value, onChangeText, placeholder, multiline, keyboardType, right, shimmer, secure }: {
  label: string; value: string; onChangeText?: (s: string) => void; placeholder?: string; multiline?: boolean;
  keyboardType?: 'default' | 'numeric' | 'email-address' | 'phone-pad'; right?: React.ReactNode; shimmer?: boolean; secure?: boolean;
}) {
  const { c, fonts } = useTheme();
  const [focus, setFocus] = useState(false);
  return (
    <View style={{ marginTop: 12, gap: 6, flex: 1 }}>
      <View style={styles.cardh0}><T v="small" style={{ fontFamily: fonts.bodySemi }}>{label}</T>{right}</View>
      <View>
        <TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={c.muted}
          multiline={multiline} keyboardType={keyboardType} secureTextEntry={secure}
          onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
          style={[styles.inp, { color: c.text, fontFamily: fonts.body, backgroundColor: focus ? c.surface : c.surface2, borderColor: focus ? c.primary : c.line },
            multiline ? { minHeight: 96, paddingTop: 11, textAlignVertical: 'top' } : null]} />
        {shimmer ? <Shimmer /> : null}
      </View>
    </View>
  );
}

export function Shimmer() {
  const { c } = useTheme();
  const o = useSharedValue(0.35);
  useEffect(() => { o.value = withRepeat(withTiming(0.9, { duration: 650 }), -1, true); }, []);
  const a = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: c.primarySoft, borderRadius: 13 }, a]} />;
}

/* ---------- animated number ---------- */
export function CountUp({ to, money = true, style, v = 'money' }: { to: number; money?: boolean; style?: TextStyle; v?: V }) {
  const [n, setN] = useState(0);
  const raf = useRef<number | undefined>(undefined);
  useEffect(() => {
    const t0 = Date.now();
    const tick = () => {
      const k = Math.min(1, (Date.now() - t0) / 950);
      setN(to * (1 - Math.pow(1 - k, 3)));
      if (k < 1) raf.current = requestAnimationFrame(tick);
    };
    tick();
    return () => { if (raf.current) cancelAnimationFrame(raf.current); };
  }, [to]);
  return <T v={v} style={style}>{money ? formatINR(n) : Math.round(n)}</T>;
}

/* ---------- toast ---------- */
export function ToastHost({ toast }: { toast: { id: number; text: string } | null }) {
  const { c, fonts } = useTheme();
  const insets = useSafeAreaInsets();
  const y = useSharedValue(30); const o = useSharedValue(0);
  useEffect(() => {
    if (!toast) return;
    y.value = withSpring(0, { damping: 14 }); o.value = withTiming(1, { duration: 200 });
    const t = setTimeout(() => { y.value = withTiming(30); o.value = withTiming(0); }, 2200);
    return () => clearTimeout(t);
  }, [toast?.id]);
  const a = useAnimatedStyle(() => ({ opacity: o.value, transform: [{ translateY: y.value }] }));
  if (!toast) return null;
  return (
    <Animated.View pointerEvents="none" style={[styles.toast, { backgroundColor: c.text, bottom: insets.bottom + 96 }, a]}>
      <Feather name="check-circle" size={16} color={c.ok} />
      <Text style={{ color: c.bg, fontFamily: fonts.bodySemi, fontSize: 13 }}>{toast.text}</Text>
    </Animated.View>
  );
}

/* ---------- bottom action bar ---------- */
export function ActionBar({ children }: { children: React.ReactNode }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Animated.View entering={FadeInDown.springify()} style={[styles.abar, { paddingBottom: insets.bottom + 14, backgroundColor: c.bg, borderTopColor: c.line }]}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bigh: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, paddingTop: 10, paddingBottom: 14 },
  navh: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 6, paddingBottom: 14 },
  iconbtn: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  dot: { position: 'absolute', top: 9, right: 10, width: 9, height: 9, borderRadius: 5, borderWidth: 2 },
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 16 },
  ai: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 11, paddingVertical: 7, borderRadius: 999 },
  card: { borderWidth: 1, borderRadius: 22, padding: 16, marginTop: 14 },
  cardh: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, gap: 8 },
  cardh0: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 999, alignSelf: 'flex-start' },
  note: { flexDirection: 'row', gap: 10, padding: 13, borderRadius: 16, marginTop: 12 },
  kv: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 9, borderTopWidth: 1 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 13, paddingVertical: 8, borderRadius: 999, borderWidth: 1 },
  chipCount: { minWidth: 20, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999, alignItems: 'center' },
  seg: { flexDirection: 'row', padding: 4, borderRadius: 15, marginTop: 16 },
  segInd: { position: 'absolute', top: 4, bottom: 4, left: 4, borderRadius: 11, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  segBtn: { flex: 1, alignItems: 'center', paddingVertical: 10 },
  sw: { width: 42, height: 26, borderRadius: 13, padding: 3 },
  knob: { width: 20, height: 20, borderRadius: 10, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 2 },
  tog: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, height: 46, borderRadius: 15, borderWidth: 1 },
  inp: { minHeight: 46, paddingHorizontal: 13, borderRadius: 13, borderWidth: 1, fontSize: 14 },
  toast: { position: 'absolute', alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 16, zIndex: 99 },
  abar: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 12, flexDirection: 'row', gap: 8, borderTopWidth: StyleSheet.hairlineWidth },
});
export const ui = styles;

/* ---------- code entry with the phone's own number keyboard ---------- */
/**
 * Boxes for MPIN / OTP. A real TextInput (number-pad) sits invisibly over the boxes, so the
 * system keyboard, SMS autofill (iOS oneTimeCode / Android sms-otp) and paste all work.
 */
export function CodeInput({ length, value, onChange, masked = true, autoFocus = true, oneTimeCode, state, label, editable = true }: {
  length: number; value: string; onChange: (v: string) => void; masked?: boolean; autoFocus?: boolean;
  oneTimeCode?: boolean; state?: 'error' | 'success'; label: string; editable?: boolean;
}) {
  const ref = useRef<TextInput>(null);
  const [focused, setFocused] = useState(false);
  useEffect(() => { if (autoFocus && editable) { const t = setTimeout(() => ref.current?.focus(), 250); return () => clearTimeout(t); } }, [autoFocus, editable]);
  useEffect(() => { if (state === 'success') ref.current?.blur(); }, [state]);
  return (
    <Pressable onPress={() => ref.current?.focus()} accessibilityLabel={label} style={{ alignSelf: 'center' }}>
      <View style={{ flexDirection: 'row', gap: length > 4 ? 8 : 12 }} pointerEvents="none">
        {Array.from({ length }).map((_, i) => (
          <CodeBox key={i} char={value[i]} masked={masked} active={focused && i === Math.min(value.length, length - 1) && value.length < length}
            state={state} wide={length <= 4} />
        ))}
      </View>
      <TextInput
        ref={ref} value={value} editable={editable}
        onChangeText={(t) => onChange(t.replace(/\D/g, '').slice(0, length))}
        keyboardType="number-pad" inputMode="numeric" maxLength={length}
        textContentType={oneTimeCode ? 'oneTimeCode' : 'none'} autoComplete={oneTimeCode ? 'sms-otp' : 'off'}
        importantForAutofill={oneTimeCode ? 'yes' : 'no'} secureTextEntry={false} caretHidden contextMenuHidden={masked}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
        accessibilityLabel={label}
        style={[StyleSheet.absoluteFill, { opacity: 0.011, color: 'transparent', fontSize: 16 }]}
      />
    </Pressable>
  );
}

function CodeBox({ char, masked, active, state, wide }: { char?: string; masked: boolean; active: boolean; state?: 'error' | 'success'; wide: boolean }) {
  const { c, fonts } = useTheme();
  const filled = char != null;
  const border = state === 'error' ? c.bad : state === 'success' ? c.ok : filled || active ? c.primary : c.line;
  const bg = state === 'success' ? c.okSoft : filled ? c.primarySoft : c.surface2;
  const blink = useSharedValue(1);
  useEffect(() => { blink.value = active ? withRepeat(withTiming(0, { duration: 500 }), -1, true) : 1; }, [active]);
  const caret = useAnimatedStyle(() => ({ opacity: blink.value }));
  return (
    <View style={{ width: wide ? 56 : 44, height: wide ? 64 : 54, borderRadius: wide ? 18 : 14, borderWidth: 1.5, borderColor: border, backgroundColor: bg,
      alignItems: 'center', justifyContent: 'center', ...(active ? { shadowColor: c.primary, shadowOpacity: 0.25, shadowRadius: 6, elevation: 2 } : null) }}>
      {filled ? (
        masked
          ? <Animated.View entering={ZoomIn.springify().damping(10)} style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: state === 'success' ? c.ok : c.primaryInk }} />
          : <Animated.Text entering={ZoomIn.springify().damping(10)} style={{ color: c.primaryInk, fontFamily: fonts.displayBold, fontSize: 21 }}>{char}</Animated.Text>
      ) : active ? <Animated.View style={[{ width: 2, height: 24, borderRadius: 1, backgroundColor: c.primary }, caret]} /> : null}
    </View>
  );
}
