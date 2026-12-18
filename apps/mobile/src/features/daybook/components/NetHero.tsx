import React, { useEffect, useState } from 'react';
import { LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { CountUp, T, inr } from '../../biller/ui';
import type { Period } from '../types';

const OPT: [Period, string][] = [['today', 'Today'], ['7d', '7 days'], ['month', 'This month']];

export function NetHero({
  net,
  inn,
  out,
  period,
  onPeriod,
}: {
  net: number;
  inn: number;
  out: number;
  period: Period;
  onPeriod: (p: Period) => void;
}) {
  const [pos, setPos] = useState<Record<string, { x: number; w: number }>>({});
  const x = useSharedValue(0);
  const w = useSharedValue(0);
  useEffect(() => {
    const p = pos[period];
    if (p) {
      x.value = withSpring(p.x, { damping: 16, stiffness: 190 });
      w.value = withSpring(p.w, { damping: 16, stiffness: 190 });
    }
  }, [period, pos, x, w]);
  const th = useAnimatedStyle(() => ({ width: w.value, transform: [{ translateX: x.value }] }));
  return (
    <View style={s.hero}>
      <LinearGradient
        colors={['#2A5A41', T.dock]}
        start={{ x: 0.9, y: 0 }}
        end={{ x: 0.2, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <View style={s.seg}>
        <Animated.View style={[s.thumb, th]} />
        {OPT.map(([k, l]) => (
          <Pressable
            key={k}
            onPress={() => onPeriod(k)}
            onLayout={(e: LayoutChangeEvent) => {
              const { x: lx, width } = e.nativeEvent.layout;
              setPos((p) => ({ ...p, [k]: { x: lx, w: width } }));
            }}
            style={s.opt}
          >
            <Text style={[s.ot, period === k && { color: T.honeyInk }]}>{l}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={s.lb}>NET BALANCE</Text>
      <CountUp to={net} ms={900} style={s.big} />
      <Text style={s.eq}>
        Money in <Text style={s.b}>{inr(inn)}</Text> − Money out <Text style={s.b}>{inr(out)}</Text>
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  hero: { borderRadius: 28, padding: 16, paddingBottom: 18, overflow: 'hidden', marginTop: 14 },
  seg: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 999,
    padding: 3,
  },
  thumb: {
    position: 'absolute',
    top: 3,
    bottom: 3,
    left: 0,
    borderRadius: 999,
    backgroundColor: T.honey,
  },
  opt: { paddingHorizontal: 13, paddingVertical: 6 },
  ot: { fontSize: 12.5, fontWeight: '700', color: '#9FB8A8' },
  lb: { marginTop: 14, color: '#9FB8A8', fontSize: 11.5, letterSpacing: 1.4, fontWeight: '700' },
  big: { color: '#fff', fontSize: 44, fontWeight: '800', letterSpacing: -1.3 },
  eq: { color: '#9FB8A8', fontSize: 12.5, marginTop: 6 },
  b: { color: '#fff', fontWeight: '800' },
});
