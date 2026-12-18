import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withRepeat, withTiming, Easing } from 'react-native-reanimated';
import { GumastaIcon } from '../gumasta-icons';
import { G } from '../gumasta-theme';

function Dot({ done }: { done: boolean }) {
  const r = useSharedValue(0);
  useEffect(() => { if (!done) r.value = withRepeat(withTiming(360, { duration: 700, easing: Easing.linear }), -1); }, [done]);
  const st = useAnimatedStyle(() => ({ transform: [{ rotate: `${r.value}deg` }] }));
  return done
    ? <Animated.View entering={FadeIn} style={[s.d, s.dDone]}><GumastaIcon name="check" size={12} color="#fff" /></Animated.View>
    : <Animated.View style={[s.d, { borderColor: G.leaf, borderTopColor: 'transparent' }, st]} />;
}

export function ThinkingSteps({ steps, finished, stepMs = 480 }: { steps: string[]; finished: boolean; stepMs?: number }) {
  const [n, setN] = useState(1);
  useEffect(() => { const t = setInterval(() => setN((x) => Math.min(steps.length, x + 1)), stepMs); return () => clearInterval(t); }, [steps.length, stepMs]);
  return (
    <View style={s.box}>
      {steps.slice(0, n).map((x, i) => {
        const done = finished || i < n - 1;
        return (
          <Animated.View entering={FadeIn.duration(300)} key={`${x}-${i}`} style={s.r}>
            <Dot done={done} />
            <Text style={[s.t, done && s.tDone]}>{x}</Text>
          </Animated.View>
        );
      })}
    </View>
  );
}
const s = StyleSheet.create({
  box: {
    gap: 8,
    padding: 12,
    borderRadius: 16,
    backgroundColor: G.surface,
    borderWidth: 1,
    borderColor: G.line,
    alignSelf: 'flex-start',
    maxWidth: '92%',
  },
  r: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  t: { color: G.muted, fontSize: 13.5 },
  tDone: { color: G.ink, fontWeight: '600' },
  d: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: G.leafMuted },
  dDone: { backgroundColor: G.leaf, borderColor: G.leaf, alignItems: 'center', justifyContent: 'center' },
});
