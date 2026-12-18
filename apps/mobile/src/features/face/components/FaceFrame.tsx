import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedProps, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withSpring, withTiming, Easing, cancelAnimation } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient as LG, Path, Stop } from 'react-native-svg';
import { T } from '../ui';

const AP = Animated.createAnimatedComponent(Path);
export const VF_W = 250, VF_H = 330, OK = '#5EDB8F', BAD = '#E5604F';
export type FaceStage = 'idle' | 'align' | 'scan' | 'live' | 'match' | 'success' | 'fail';
const OVAL = 'M125 13 A112 152 0 1 1 124.9 13';
const RING_LEN = 520;

/**
 * Viewfinder: oval camera window (children = <CameraView/>), progress ring, corner brackets,
 * scanning sweep + mesh dots, fail shake, success glow. Drive it with `stage` and `progress` (0..1).
 */
export function FaceFrame({ stage, progress, children }: { stage: FaceStage; progress: number; children: React.ReactNode }) {
  const p = useSharedValue(0), dash = useSharedValue(0), sweep = useSharedValue(0), shake = useSharedValue(0), glow = useSharedValue(0);
  useEffect(() => { p.value = withTiming(progress, { duration: 900, easing: Easing.out(Easing.cubic) }); }, [progress]);
  useEffect(() => { dash.value = withRepeat(withTiming(-28, { duration: 1200, easing: Easing.linear }), -1); }, []);
  useEffect(() => {
    cancelAnimation(sweep);
    if (stage === 'scan') sweep.value = withRepeat(withSequence(withTiming(1, { duration: 1500, easing: Easing.inOut(Easing.quad) }), withTiming(0, { duration: 0 })), -1);
    else sweep.value = 0;
    glow.value = withTiming(stage === 'success' ? 1 : 0, { duration: 500 });
    if (stage === 'fail') shake.value = withSequence(withTiming(-9, { duration: 60 }), withTiming(9, { duration: 90 }), withTiming(-9, { duration: 90 }), withTiming(9, { duration: 90 }), withTiming(0, { duration: 60 }));
  }, [stage]);

  const ring = useAnimatedProps(() => ({ strokeDashoffset: RING_LEN * (1 - p.value) }));
  const guide = useAnimatedProps(() => ({ strokeDashoffset: dash.value }));
  const sw = useAnimatedStyle(() => ({ opacity: stage === 'scan' ? 1 : 0, transform: [{ translateY: -60 + sweep.value * (300 + 60) }] }));
  const wrap = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));
  const gl = useAnimatedStyle(() => ({ shadowOpacity: 0.45 * glow.value }));
  const ringColor = stage === 'fail' ? BAD : OK;
  const bracket = stage === 'success' ? OK : stage === 'fail' ? BAD : stage === 'align' ? T.honey : '#9FB8A8';

  return (
    <Animated.View style={[s.vf, wrap]}>
      <Animated.View style={[s.cam, { shadowColor: OK, shadowRadius: 40 }, gl]}>
        {children}
        <Animated.View pointerEvents="none" style={[s.sweep, sw]}>
          <Svg width="100%" height={60}><Defs><LG id="g" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={OK} stopOpacity={0} /><Stop offset="0.5" stopColor={OK} stopOpacity={0.4} /><Stop offset="1" stopColor={OK} stopOpacity={0} /></LG></Defs><Path d="M0 0H300V60H0Z" fill="url(#g)" /></Svg>
        </Animated.View>
      </Animated.View>
      <Svg width={VF_W} height={VF_H} viewBox={`0 0 ${VF_W} ${VF_H}`} style={StyleSheet.absoluteFill} pointerEvents="none">
        {stage === 'align' || stage === 'idle'
          ? <AP d={OVAL} fill="none" stroke={T.honey} strokeWidth={3} strokeDasharray="6 8" animatedProps={guide} />
          : null}
        <Path d={OVAL} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth={5} />
        <AP
          d={OVAL}
          fill="none"
          stroke={ringColor}
          strokeWidth={5}
          strokeLinecap="round"
          strokeDasharray={`${RING_LEN}`}
          animatedProps={ring}
        />
        <Path d="M4 50V16Q4 4 16 4H50M246 50V16Q246 4 234 4H200M4 280v34q0 12 12 12h34M246 280v34q0 12-12 12h-34" fill="none" stroke={bracket} strokeWidth={3} strokeLinecap="round" />
      </Svg>
    </Animated.View>
  );
}
const s = StyleSheet.create({
  vf: { width: VF_W, height: VF_H },
  cam: { position: 'absolute', left: 15, top: 15, width: 220, height: 300, borderRadius: 110, overflow: 'hidden', backgroundColor: '#0B1710', shadowOffset: { width: 0, height: 0 }, elevation: 10 },
  sweep: { position: 'absolute', left: 0, right: 0, height: 60 },
});
