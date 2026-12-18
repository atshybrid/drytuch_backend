import React, { useState } from 'react';
import { StyleSheet, Text, View, LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring, withRepeat, withTiming, interpolate } from 'react-native-reanimated';
import * as Haptics from '../../pos/pos-haptics';
import { ChevronRight } from '../biller-icons';
import { T } from '../ui';

const K = 48, PAD = 5;
/** Slide-to-confirm. Calls onComplete once at >85%. Springs back if `onComplete` returns false. Reusable for close counter, refund, etc. */
export function SlideToAct({ label, onComplete, tone = 'dark' }:
  { label: string; onComplete: () => boolean | void | Promise<boolean | void>; tone?: 'dark' | 'light' }) {
  const [w, setW] = useState(0);
  const max = Math.max(0, w - K - PAD * 2);
  const x = useSharedValue(0);
  const shim = useSharedValue(0);
  React.useEffect(() => { shim.value = withRepeat(withTiming(1, { duration: 2200 }), -1, false); }, []);

  const finish = async () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const ok = await onComplete();
    if (ok === false) x.value = withSpring(0, { damping: 14 }); else setTimeout(() => (x.value = withSpring(0)), 400);
  };
  const pan = Gesture.Pan()
    .activeOffsetX([-12, 12])
    .failOffsetY([-18, 18])
    .onChange((e) => { x.value = Math.max(0, Math.min(max, x.value + e.changeX)); })
    .onEnd(() => {
      if (x.value > max * 0.85) { x.value = withSpring(max, { damping: 16 }); runOnJS(finish)(); }
      else x.value = withSpring(0, { damping: 14, stiffness: 220 });
    });

  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const fill = useAnimatedStyle(() => ({ width: K + PAD * 2 + x.value }));
  const txt = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [0, max * 0.5], [interpolate(shim.value, [0, 0.5, 1], [0.55, 1, 0.55]), 0], 'clamp') }));
  const bg = tone === 'dark' ? 'rgba(255,255,255,0.08)' : T.seg;

  return (
    <View style={[s.track, { backgroundColor: bg }]} onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}>
      <Animated.View style={[s.fill, fill]} />
      <Animated.Text style={[s.tx, { color: tone === 'dark' ? '#CFE0D5' : T.muted }, txt]}>{label}</Animated.Text>
      <GestureDetector gesture={pan}>
        <Animated.View style={[s.knob, knob]}><ChevronRight size={22} color={T.honeyInk} /></Animated.View>
      </GestureDetector>
    </View>
  );
}
const s = StyleSheet.create({
  track: { height: K + PAD * 2, borderRadius: 30, overflow: 'hidden', justifyContent: 'center' },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: T.honey, borderRadius: 30 },
  tx: { textAlign: 'center', fontWeight: '700', fontSize: 14.5, paddingLeft: K },
  knob: { position: 'absolute', left: PAD, top: PAD, width: K, height: K, borderRadius: K / 2, backgroundColor: T.honey, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'rgba(255,255,255,0.35)' },
});
