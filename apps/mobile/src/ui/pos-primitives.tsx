/** POS UI primitives — tokens mapped from manufacturing trade desk theme. */
import React, { useEffect, useState } from 'react';
import {
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextStyle,
  View,
  ViewStyle,
  LayoutChangeEvent,
} from 'react-native';
import Animated, {
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { TRADE_DESK } from '../theme/mfg-tokens';

export const T = {
  bg: TRADE_DESK.heroBg,
  surface: TRADE_DESK.surface,
  ink: TRADE_DESK.text,
  muted: TRADE_DESK.muted,
  line: TRADE_DESK.border,
  honey: TRADE_DESK.forest,
  honeyInk: TRADE_DESK.primaryDark,
  honeyText: TRADE_DESK.forestDeep,
  leaf: TRADE_DESK.forest,
  leafSoft: TRADE_DESK.heroBg,
  /** Dark floating cart / print stage chrome */
  dock: TRADE_DESK.forestDeep,
  onDock: '#F4FAF7',
  onDockMuted: 'rgba(244,250,247,0.72)',
  bad: TRADE_DESK.alert,
  badSoft: '#FBE9E6',
  warnSoft: TRADE_DESK.heroBg,
  blue: '#2F6FB5',
  seg: TRADE_DESK.surfaceMuted,
  violet: '#7A3A99',
  violetSoft: '#F3E4F8',
  blueSoft: '#E6F0FA',
  clay: TRADE_DESK.forest,
  clayInk: TRADE_DESK.primaryDark,
};

export const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');
export const fmtINR = inr;

const AnimatedInput = Animated.createAnimatedComponent(TextInput);

export function CountUp({
  to,
  ms = 800,
  style,
  prefix = '₹',
}: {
  to: number;
  ms?: number;
  style?: StyleProp<TextStyle>;
  prefix?: string;
}) {
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = withTiming(to, { duration: ms, easing: Easing.out(Easing.cubic) });
  }, [to, ms, v]);
  const props = useAnimatedProps(() => {
    const n = Math.round(v.value).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return { text: prefix + n, defaultValue: prefix + n } as { text: string; defaultValue: string };
  });
  return (
    <AnimatedInput
      editable={false}
      pointerEvents="none"
      animatedProps={props}
      style={[{ padding: 0, fontVariant: ['tabular-nums'], color: T.ink }, style]}
    />
  );
}

export function Press({
  onPress,
  style,
  children,
  disabled,
}: {
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
  disabled?: boolean;
}) {
  const s = useSharedValue(1);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  const flat = StyleSheet.flatten(style);
  const flex = flat?.flex;
  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      style={flex != null ? { flex } : undefined}
      onPressIn={() => {
        s.value = withSpring(0.96, { damping: 15, stiffness: 400 });
      }}
      onPressOut={() => {
        s.value = withSpring(1, { damping: 12, stiffness: 300 });
      }}
    >
      <Animated.View style={[a, style]}>{children}</Animated.View>
    </Pressable>
  );
}

export function Seg({
  options,
  value,
  onChange,
  full,
}: {
  options: [string, string][];
  value: string;
  onChange: (v: string) => void;
  full?: boolean;
}) {
  const [w, setW] = useState(0);
  const i = Math.max(0, options.findIndex(([k]) => k === value));
  const x = useSharedValue(0);
  const seg = w ? (w - 8) / options.length : 0;
  useEffect(() => {
    x.value = withSpring(i * seg, { damping: 18, stiffness: 220 });
  }, [i, seg, x]);
  const th = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <View
      onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}
      style={{
        flexDirection: 'row',
        backgroundColor: TRADE_DESK.surfaceMuted,
        borderRadius: 14,
        padding: 4,
        alignSelf: full ? 'stretch' : 'flex-start',
      }}
    >
      {!!seg && (
        <Animated.View
          style={[
            {
              position: 'absolute',
              top: 4,
              left: 4,
              width: seg,
              bottom: 4,
              borderRadius: 11,
              backgroundColor: T.surface,
            },
            th,
          ]}
        />
      )}
      {options.map(([k, l]) => (
        <Pressable
          key={k}
          onPress={() => onChange(k)}
          style={{ flex: full ? 1 : undefined, paddingVertical: 9, paddingHorizontal: 18, alignItems: 'center' }}
        >
          <Text style={{ fontWeight: '700', fontSize: 13.5, color: k === value ? T.ink : T.muted }}>{l}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Card({
  children,
  style,
}: {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      style={[
        { backgroundColor: T.surface, borderRadius: 22, borderWidth: 1, borderColor: T.line, padding: 16 },
        style,
      ]}
    >
      {children}
    </View>
  );
}
