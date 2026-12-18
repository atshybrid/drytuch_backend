import React from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, SharedValue } from 'react-native-reanimated';
import { G } from '../gumasta-theme';

const N = 26;
function Bar({ level, i }: { level: SharedValue<number>; i: number }) {
  const st = useAnimatedStyle(() => ({ height: 4 + level.value * 30 * Math.abs(Math.sin(i * 0.7 + level.value * 6)) }));
  return <Animated.View style={[s.b, st]} />;
}

export function Waveform({ level }: { level: SharedValue<number> }) {
  return <View style={s.row}>{Array.from({ length: N }, (_, i) => <Bar key={i} level={level} i={i} />)}</View>;
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3, height: 34 },
  b: { width: 3, borderRadius: 2, backgroundColor: G.leaf },
});
