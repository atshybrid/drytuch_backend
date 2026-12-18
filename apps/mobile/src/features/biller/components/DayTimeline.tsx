import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming, Easing } from 'react-native-reanimated';
import { LogIn, LogOut } from '../biller-icons';
import { T } from '../ui';

const LO = 480, HI = 1200; // 08:00 to 20:00 visible range (minutes)
const pc = (m: number) => Math.max(0, Math.min(100, ((m - LO) / (HI - LO)) * 100));

/** Shift timeline: tick labels, now marker, green progress from check-in, pop-in markers. */
export function DayTimeline({ nowMin, checkIn, checkOut }: { nowMin: number; checkIn?: number; checkOut?: number }) {
  const prog = useSharedValue(0);
  const end = checkOut ?? nowMin;
  useEffect(() => { prog.value = withTiming(checkIn != null ? pc(end) - pc(checkIn) : 0, { duration: 1200, easing: Easing.out(Easing.cubic) }); }, [checkIn, end]);
  const bar = useAnimatedStyle(() => ({ width: `${prog.value}%` as any }));
  return (
    <View style={s.wrap}>
      <View style={s.track} />
      {checkIn != null && <Animated.View style={[s.prog, { left: `${pc(checkIn)}%` }, bar]} />}
      <View style={[s.now, { left: `${pc(nowMin)}%` }]} />
      {[600, 720, 840, 960, 1080, 1200].map((m) => <Text key={m} style={[s.tk, { left: `${pc(m)}%` }]}>{m / 60}</Text>)}
      {checkIn != null && <Marker at={pc(checkIn)} color={T.honey}><LogIn size={14} color={T.honeyInk} /></Marker>}
      {checkOut != null && <Marker at={pc(checkOut)} color={T.leaf}><LogOut size={14} color="#fff" /></Marker>}
    </View>
  );
}
function Marker({ at, color, children }: { at: number; color: string; children: React.ReactNode }) {
  const sc = useSharedValue(0);
  useEffect(() => { sc.value = withDelay(200, withSpring(1, { damping: 8, stiffness: 200 })); }, []);
  const st = useAnimatedStyle(() => ({ transform: [{ scale: sc.value }] }));
  return <Animated.View style={[s.mk, { left: `${at}%`, backgroundColor: color }, st]}>{children}</Animated.View>;
}
const s = StyleSheet.create({
  wrap: { height: 46, marginHorizontal: 4 },
  track: { position: 'absolute', left: 0, right: 0, top: 20, height: 6, borderRadius: 4, backgroundColor: T.seg },
  prog: { position: 'absolute', top: 20, height: 6, borderRadius: 4, backgroundColor: T.leaf },
  now: { position: 'absolute', top: 16, width: 2, height: 14, borderRadius: 2, backgroundColor: T.ink },
  tk: { position: 'absolute', top: 32, fontSize: 10, color: T.muted, marginLeft: -6 },
  mk: { position: 'absolute', top: 10, width: 26, height: 26, marginLeft: -13, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
});
