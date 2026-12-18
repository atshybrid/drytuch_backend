import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withSpring, withTiming, Easing } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { GumastaIcon } from '../gumasta-icons';
import { G } from '../gumasta-theme';

export type OrbMode = 'idle' | 'listening' | 'thinking' | 'speaking';

export function VoiceOrb({ mode, level, compact }: { mode: OrbMode; level: Animated.SharedValue<number>; compact?: boolean }) {
  const breathe = useSharedValue(0), spin = useSharedValue(0), size = useSharedValue(1);
  useEffect(() => { size.value = withSpring(compact ? 0.5 : 1, { damping: 14, stiffness: 120 }); }, [compact]);
  useEffect(() => {
    cancelAnimation(breathe); cancelAnimation(spin);
    if (mode === 'idle') breathe.value = withRepeat(withSequence(withTiming(1, { duration: 1700, easing: Easing.inOut(Easing.quad) }), withTiming(0, { duration: 1700, easing: Easing.inOut(Easing.quad) })), -1);
    else if (mode === 'speaking') breathe.value = withRepeat(withSequence(withTiming(1, { duration: 260 }), withTiming(0, { duration: 260 })), -1);
    else breathe.value = withTiming(0);
    if (mode === 'thinking') { spin.value = 0; spin.value = withRepeat(withTiming(360, { duration: 1000, easing: Easing.linear }), -1); } else spin.value = withTiming(0);
  }, [mode]);

  const wrap = useAnimatedStyle(() => ({ transform: [{ scale: size.value }] }));
  const core = useAnimatedStyle(() => ({ transform: [{ scale: 1 + breathe.value * 0.06 + level.value * 0.14 }] }));
  const arc = useAnimatedStyle(() => ({ opacity: mode === 'thinking' ? 1 : 0, transform: [{ rotate: `${spin.value}deg` }] }));
  const ring = (k: number) => useAnimatedStyle(() => ({ opacity: 0.55 - k * 0.12, transform: [{ scale: 0.62 + k * 0.19 + level.value * k * 0.1 }] }));
  const r1 = ring(1), r2 = ring(2), r3 = ring(3);

  return (
    <Animated.View style={[s.wrap, wrap]}>
      {[r1, r2, r3].map((st, i) => <Animated.View key={i} style={[s.ring, st]} />)}
      <Animated.View style={[s.core, core]}>
        <LinearGradient colors={['#4A9B6E', G.leaf, G.leafDark]} start={{ x: 0.3, y: 0.2 }} end={{ x: 0.8, y: 1 }} style={StyleSheet.absoluteFill} />
        <Animated.View style={[s.arc, arc]} />
        <GumastaIcon name="microphone" size={compact ? 28 : 36} color="#fff" />
      </Animated.View>
    </Animated.View>
  );
}
const s = StyleSheet.create({
  wrap: { width: 170, height: 170, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 170, height: 170, borderRadius: 85, borderWidth: 1.5, borderColor: G.leaf },
  core: {
    width: 100,
    height: 100,
    borderRadius: 50,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: G.leafDark,
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 6,
    borderWidth: 3,
    borderColor: '#fff',
  },
  arc: { position: 'absolute', left: -2, top: -2, right: -2, bottom: -2, borderRadius: 54, borderWidth: 3, borderColor: 'transparent', borderTopColor: '#fff', borderRightColor: 'rgba(255,255,255,0.7)' },
});
