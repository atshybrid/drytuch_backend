import React, { useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Stop } from 'react-native-svg';
import { formatInr } from '../../lib/format';
import { PULSE_T as T } from './pulse-tokens';

function buildPath(v: number[], w: number, h: number) {
  if (v.length < 2) return null;
  const mn = Math.min(...v) * 0.72;
  const mx = Math.max(...v);
  const X = (i: number) => (i * w) / (v.length - 1);
  const Y = (x: number) => h - 6 - ((x - mn) / (mx - mn || 1)) * (h - 24);
  let d = `M${X(0)},${Y(v[0])}`;
  let len = 0;
  for (let i = 1; i < v.length; i++) {
    const cx = (X(i - 1) + X(i)) / 2;
    d += ` C${cx},${Y(v[i - 1])} ${cx},${Y(v[i])} ${X(i)},${Y(v[i])}`;
    len += Math.hypot(X(i) - X(i - 1), Y(v[i]) - Y(v[i - 1])) * 1.2;
  }
  return { d, len, X, Y };
}

const AnimatedPath = Animated.createAnimatedComponent(Path);

export function PulseSparkline({
  series,
  labels,
  onScrub,
}: {
  series: number[];
  labels?: string[];
  onScrub: (i: number | null) => void;
}) {
  const [w, setW] = useState(0);
  const [idx, setIdx] = useState<number | null>(null);
  const H = 96;
  const g = useMemo(() => (w && series.length >= 2 ? buildPath(series, w - 12, H) : null), [series, w]);
  const off = useSharedValue(2000);
  useEffect(() => {
    if (!g) return;
    off.value = g.len;
    off.value = withDelay(150, withTiming(0, { duration: 1300, easing: Easing.inOut(Easing.cubic) }));
  }, [g?.len, off]);
  const ap = useAnimatedProps(() => ({ strokeDashoffset: off.value }));

  const at = (x: number) => {
    if (w < 12) return;
    const i = Math.round(Math.max(0, Math.min(1, (x - 6) / (w - 12))) * (series.length - 1));
    setIdx(i);
    onScrub(i);
  };
  const pan = Gesture.Pan()
    .runOnJS(true)
    .minDistance(0)
    .activeOffsetX([-4, 4])
    .failOffsetY([-14, 14])
    .onBegin((e) => at(e.x))
    .onUpdate((e) => at(e.x))
    .onFinalize(() => {
      setIdx(null);
      onScrub(null);
    });

  if (series.length < 2) {
    return <View style={{ height: H, marginTop: 14 }} />;
  }

  return (
    <GestureDetector gesture={pan}>
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height: H, marginTop: 14 }}>
        {g ? (
          <Svg width={w} height={H}>
            <Defs>
              <LinearGradient id="pulseSparkFill" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={T.honey} stopOpacity={0.4} />
                <Stop offset="1" stopColor={T.honey} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <G x={6}>
              <Path d={`${g.d} L${w - 12},${H} L0,${H} Z`} fill="url(#pulseSparkFill)" />
              <AnimatedPath
                d={g.d}
                stroke={T.honey}
                strokeWidth={3}
                strokeLinecap="round"
                fill="none"
                strokeDasharray={[g.len, g.len]}
                animatedProps={ap}
              />
              {idx === null ? (
                <Circle
                  cx={g.X(series.length - 1)}
                  cy={g.Y(series[series.length - 1])}
                  r={5}
                  fill={T.clay}
                  stroke={T.surface}
                  strokeWidth={2.5}
                />
              ) : (
                <>
                  <Line x1={g.X(idx)} x2={g.X(idx)} y1={0} y2={H} stroke={T.muted} strokeWidth={1} strokeDasharray="3 3" />
                  <Circle cx={g.X(idx)} cy={g.Y(series[idx])} r={5} fill={T.honey} stroke={T.surface} strokeWidth={2.5} />
                </>
              )}
            </G>
          </Svg>
        ) : null}
        {idx !== null && labels?.[idx] ? (
          <Text style={{ fontSize: 11, color: T.muted, marginTop: 4 }}>{labels[idx]}</Text>
        ) : null}
      </View>
    </GestureDetector>
  );
}

function MixSeg({ pct, c, i }: { pct: number; c: string; i: number }) {
  const w = useSharedValue(0);
  useEffect(() => {
    w.value = withDelay(300 + i * 100, withTiming(pct, { duration: 900, easing: Easing.out(Easing.cubic) }));
  }, [pct, i, w]);
  const a = useAnimatedStyle(() => ({ width: `${w.value}%` }));
  return <Animated.View style={[{ height: '100%', backgroundColor: c, borderRightWidth: 2, borderRightColor: T.surface }, a]} />;
}

export function PulsePaymentMix({
  cash,
  upi,
  card,
}: {
  cash: number;
  upi: number;
  card: number;
}) {
  const rows = [
    { k: 'Cash', v: cash, c: T.leaf },
    { k: 'UPI', v: upi, c: T.clayText },
    { k: 'Card', v: card, c: T.leafMuted },
  ].filter((r) => r.v > 0);
  const total = rows.reduce((a, b) => a + b.v, 0);
  if (total <= 0) {
    return <Text style={{ color: T.muted, marginTop: 12, fontSize: 13 }}>No payments recorded yet today.</Text>;
  }
  return (
    <View style={{ marginTop: 12 }}>
      <View style={{ flexDirection: 'row', height: 10, borderRadius: 8, overflow: 'hidden', backgroundColor: T.line }}>
        {rows.map((p, i) => (
          <MixSeg key={p.k} pct={(p.v / total) * 100} c={p.c} i={i} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 10 }}>
        {rows.map((p) => (
          <Text key={p.k} style={{ fontSize: 12, color: T.muted }}>
            <Text style={{ color: p.c }}>●</Text> {p.k}{' '}
            <Text style={{ fontWeight: '700', color: T.ink }}>{formatInr(p.v)}</Text>
          </Text>
        ))}
      </View>
    </View>
  );
}
