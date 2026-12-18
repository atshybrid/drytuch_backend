import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { CountUp, T } from '../ui';
import { Sparkline } from './Sparkline';

/** Small KPI tile: label, animated value, optional sparkline. */
export function StatTile({ label, value, money, spark, color = T.leaf, index = 0 }:
  { label: string; value: number; money?: boolean; spark?: number[]; color?: string; index?: number }) {
  return (
    <Animated.View entering={FadeInDown.delay(index * 70).springify().damping(16)} style={s.t}>
      <Text style={s.l}>{label}</Text>
      {money ? <CountUp to={value} ms={700} style={s.v} /> : <CountUp to={value} ms={600} prefix="" style={s.v} />}
      <View style={{ height: 22, marginTop: 6 }}>{spark && <Sparkline data={spark} color={color} />}</View>
    </Animated.View>
  );
}
const s = StyleSheet.create({
  t: { flex: 1, backgroundColor: T.surface, borderRadius: 22, padding: 14, borderWidth: 1, borderColor: T.line, shadowColor: '#13251B', shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 2 },
  l: { color: T.muted, fontSize: 11.5 },
  v: { fontSize: 22, fontWeight: '800', color: T.ink, marginTop: 2 },
});
