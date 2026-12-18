import React, { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { PULSE_T as T } from './pulse-tokens';

export function fmtINRWorklet(n: number) {
  'worklet';
  const s = String(Math.round(n));
  let out = '';
  let cnt = 0;
  for (let i = s.length - 1; i >= 0; i--) {
    out = s[i] + out;
    cnt++;
    if (i > 0 && (cnt === 3 || (cnt > 3 && (cnt - 3) % 2 === 0))) out = ',' + out;
  }
  return '₹' + out;
}

const AnimatedInput = Animated.createAnimatedComponent(TextInput);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export function PulseCountUp({ to, style, ms = 1000 }: { to: number; style?: StyleProp<ViewStyle>; ms?: number }) {
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = withTiming(to, { duration: ms, easing: Easing.out(Easing.cubic) });
  }, [to, ms, v]);
  const props = useAnimatedProps(() => {
    const t = fmtINRWorklet(v.value);
    return { text: t, defaultValue: t } as { text: string; defaultValue: string };
  });
  return (
    <AnimatedInput
      editable={false}
      pointerEvents="none"
      underlineColorAndroid="transparent"
      animatedProps={props}
      style={[{ padding: 0, color: T.ink, fontSize: 36, fontWeight: '800' }, style]}
    />
  );
}

export function PulsePress({
  onPress,
  style,
  children,
  scale = 0.96,
}: {
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
  scale?: number;
}) {
  const s = useSharedValue(1);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => {
        s.value = withSpring(scale, { damping: 15 });
      }}
      onPressOut={() => {
        s.value = withSpring(1, { damping: 12 });
      }}
    >
      <Animated.View style={[a, style]}>{children}</Animated.View>
    </Pressable>
  );
}

export function PulseRing({
  p,
  size = 52,
  w = 5,
  color = T.leaf,
  children,
}: {
  p: number;
  size?: number;
  w?: number;
  color?: string;
  children?: React.ReactNode;
}) {
  const r = (size - w) / 2;
  const C = 2 * Math.PI * r;
  const off = useSharedValue(C);
  useEffect(() => {
    off.value = withDelay(300, withTiming(C * (1 - Math.min(1, Math.max(0, p))), { duration: 1000, easing: Easing.out(Easing.cubic) }));
  }, [p, C, off]);
  const ap = useAnimatedProps(() => ({ strokeDashoffset: off.value }));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={T.line} strokeWidth={w} fill="none" />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={w}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={C}
          animatedProps={ap}
        />
      </Svg>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <View style={pulseStyles.ringCenter}>{children}</View>
      </View>
    </View>
  );
}

/** Target % label inside the honey ring (avoids clipping on Android). */
export function PulseRingPercent({ value }: { value: number }) {
  const pct = Math.round(Math.min(100, Math.max(0, value)));
  return (
    <View style={pulseStyles.ringCenter}>
      <Text style={pulseStyles.ringPct} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.65}>
        {pct}
        <Text style={pulseStyles.ringPctSuffix}>%</Text>
      </Text>
    </View>
  );
}

export function PulseSeg({
  options,
  value,
  onChange,
}: {
  options: [string, string][];
  value: string;
  onChange: (v: string) => void;
}) {
  const [w, setW] = useState(0);
  const idx = Math.max(0, options.findIndex((o) => o[0] === value));
  const cell = w > 0 ? (w - 6) / options.length : 0;
  const x = useSharedValue(0);
  useEffect(() => {
    if (cell > 0) x.value = withSpring(idx * cell, { damping: 14, stiffness: 180 });
  }, [idx, cell, x]);
  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={pulseStyles.seg}>
      {w > 0 && cell > 0 ? <Animated.View style={[pulseStyles.thumb, { width: cell }, thumb]} /> : null}
      {options.map((o) => (
        <Pressable key={o[0]} style={pulseStyles.segBtn} onPress={() => onChange(o[0])}>
          <Text style={[pulseStyles.segTx, o[0] === value && { color: T.clayInk }]}>{o[1]}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function PulseCard({ style, children }: { style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  return <View style={[pulseStyles.card, style]}>{children}</View>;
}

const pulseStyles = StyleSheet.create({
  ringCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    paddingHorizontal: 6,
  },
  ringPct: {
    fontSize: 20,
    fontWeight: '800',
    color: T.ink,
    textAlign: 'center',
    lineHeight: 24,
    ...(Platform.OS === 'android' ? { includeFontPadding: false } : {}),
  },
  ringPctSuffix: {
    fontSize: 13,
    fontWeight: '700',
    color: T.muted,
  },
  seg: { flexDirection: 'row', backgroundColor: T.bg, borderRadius: 14, padding: 3, alignSelf: 'flex-start' },
  thumb: { position: 'absolute', top: 3, bottom: 3, left: 3, borderRadius: 11, backgroundColor: T.clay },
  segBtn: { paddingVertical: 9, paddingHorizontal: 16, alignItems: 'center', flexGrow: 1 },
  segTx: { fontSize: 13, fontWeight: '700', color: T.muted },
  card: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 24,
    padding: 14,
  },
});
