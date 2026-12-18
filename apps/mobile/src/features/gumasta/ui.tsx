// Shared design tokens + primitives used by pos/*. If your app already has a theme, map T to it — do NOT duplicate.
import React, { useEffect, useState } from 'react';
import { Pressable, StyleProp, Text, TextInput, TextStyle, View, ViewStyle, LayoutChangeEvent } from 'react-native';
import Animated, { useAnimatedProps, useSharedValue, withSpring, withTiming, useAnimatedStyle, Easing } from 'react-native-reanimated';

export const T = {
  // GREEN + EARTH BROWN palette. Key names kept so existing screens keep working.
  bg: '#F4F1E8',        // sand
  surface: '#FFFFFF',
  ink: '#0E1D15',       // deep forest ink
  muted: '#66786C',
  line: '#E6DFCF',
  honey: '#B9793A',     // earth clay brown: primary accent (FAB, active dock, primary buttons)
  honeyInk: '#FFF6E8',  // text on clay
  honeyText: '#8A5A26', // brown text on light surfaces
  leaf: '#2F6B47',      // green
  leafSoft: '#E4F0E7',
  dock: '#13251B',      // forest dark
  bad: '#C23B2E', badSoft: '#FBE9E6',
  warnSoft: '#F3E6D2',  // sand-brown tint
  blue: '#2F6FB5',      // card payments only
  seg: '#ECE5D5', violet: '#7A3A99', violetSoft: '#F3E4F8', blueSoft: '#E6F0FA',
  clay: '#B9793A', clayInk: '#FFF6E8',
};
export const F = { display: 'BricolageGrotesque_700Bold', body: 'Figtree_500Medium', mono: 'IBMPlexMono_500Medium' };

export const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');
export const fmtINR = inr;

const AnimatedInput = Animated.createAnimatedComponent(TextInput);

export function CountUp({ to, ms = 800, style, prefix = '₹' }: { to: number; ms?: number; style?: StyleProp<TextStyle>; prefix?: string }) {
  const v = useSharedValue(0);
  useEffect(() => { v.value = withTiming(to, { duration: ms, easing: Easing.out(Easing.cubic) }); }, [to]);
  const props = useAnimatedProps(() => {
    const n = Math.round(v.value).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return { text: prefix + n, defaultValue: prefix + n } as any;
  });
  return <AnimatedInput editable={false} pointerEvents="none" animatedProps={props} style={[{ padding: 0, fontVariant: ['tabular-nums'], color: T.ink }, style]} />;
}

export function Press({ onPress, style, children, disabled }: { onPress?: () => void; style?: StyleProp<ViewStyle>; children?: React.ReactNode; disabled?: boolean }) {
  const s = useSharedValue(1);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <Pressable disabled={disabled} onPress={onPress}
      onPressIn={() => (s.value = withSpring(0.96, { damping: 15, stiffness: 400 }))}
      onPressOut={() => (s.value = withSpring(1, { damping: 12, stiffness: 300 }))}>
      <Animated.View style={[a, style]}>{children}</Animated.View>
    </Pressable>
  );
}

export function Seg({ options, value, onChange, full }: { options: [string, string][]; value: string; onChange: (v: string) => void; full?: boolean }) {
  const [w, setW] = useState(0);
  const i = Math.max(0, options.findIndex(([k]) => k === value));
  const x = useSharedValue(0);
  const seg = w ? (w - 8) / options.length : 0;
  useEffect(() => { x.value = withSpring(i * seg, { damping: 18, stiffness: 220 }); }, [i, seg]);
  const th = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <View onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}
      style={{ flexDirection: 'row', backgroundColor: '#E6ECE3', borderRadius: 14, padding: 4, alignSelf: full ? 'stretch' : 'flex-start' }}>
      {!!seg && <Animated.View style={[{ position: 'absolute', top: 4, left: 4, width: seg, bottom: 4, borderRadius: 11, backgroundColor: T.surface }, th]} />}
      {options.map(([k, l]) => (
        <Pressable key={k} onPress={() => onChange(k)} style={{ flex: full ? 1 : undefined, paddingVertical: 9, paddingHorizontal: 18, alignItems: 'center' }}>
          <Text style={{ fontWeight: '700', fontSize: 13.5, color: k === value ? T.ink : T.muted }}>{l}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Card({ children, style }: { children?: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ backgroundColor: T.surface, borderRadius: 22, borderWidth: 1, borderColor: T.line, padding: 16 }, style]}>{children}</View>;
}
