import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedProps, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming, Easing, FadeIn, FadeOut } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { T } from '../ui';
const AP = Animated.createAnimatedComponent(Path);

export type ScanState = 'scanning' | 'ok' | 'fail';
/** Full-screen face scan overlay. Show while `visible`; set state ok/fail from your API result. */
export function FaceScanOverlay({ visible, state, title, subtitle }: { visible: boolean; state: ScanState; title: string; subtitle?: string }) {
  const y = useSharedValue(0), d = useSharedValue(80);
  useEffect(() => {
    if (visible && state === 'scanning') { d.value = 80; y.value = withRepeat(withSequence(withTiming(1, { duration: 700, easing: Easing.inOut(Easing.quad) }), withTiming(0, { duration: 700, easing: Easing.inOut(Easing.quad) })), -1); }
    else cancelAnimation(y);
    if (state === 'ok') d.value = withTiming(0, { duration: 600 });
  }, [visible, state]);
  const line = useAnimatedStyle(() => ({ top: `${4 + y.value * 90}%` as any }));
  const tick = useAnimatedProps(() => ({ strokeDashoffset: d.value }));
  if (!visible) return null;
  const col = state === 'ok' ? '#5EDB8F' : state === 'fail' ? T.bad : 'rgba(255,255,255,0.25)';
  return (
    <Animated.View entering={FadeIn} exiting={FadeOut} style={s.bg}>
      <View style={[s.face, { borderColor: col }]}>
        {state === 'scanning' && <Animated.View style={[s.line, line]} />}
        {state === 'ok' && <Svg width={90} height={90} viewBox="0 0 90 90"><AP d="M22 47 L39 63 L69 29" fill="none" stroke="#5EDB8F" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={80} animatedProps={tick} /></Svg>}
      </View>
      <Text style={s.t}>{title}</Text>{!!subtitle && <Text style={s.st}>{subtitle}</Text>}
    </Animated.View>
  );
}
const s = StyleSheet.create({
  bg: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(5,10,7,0.9)', alignItems: 'center', justifyContent: 'center', zIndex: 40 },
  face: { width: 200, height: 240, borderRadius: 120, borderWidth: 3, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  line: { position: 'absolute', left: 0, right: 0, height: 3, backgroundColor: T.honey, shadowColor: T.honey, shadowOpacity: 0.9, shadowRadius: 10, elevation: 6 },
  t: { color: '#fff', fontWeight: '800', fontSize: 18, marginTop: 22, textAlign: 'center' }, st: { color: '#9FB8A8', marginTop: 4, fontSize: 13 },
});
