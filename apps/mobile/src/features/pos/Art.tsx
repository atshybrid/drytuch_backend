/** Art.tsx: product photo or coloured placeholder jar, and the shared stepper. */
import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { Minus, Plus } from './pos-icons';
import { T } from '../../ui/pos-primitives';

export function Jar({ h, size = 46 }: { h: number; size?: number }) {
  return (
    <Svg width={size} height={size * 1.13} viewBox="0 0 46 52">
      <Rect x={9} y={2} width={28} height={9} rx={3} fill={`hsl(${h},40%,30%)`} />
      <Path d="M6 14c0-2 2-3 4-3h26c2 0 4 1 4 3v28c0 5-4 8-8 8H14c-4 0-8-3-8-8z" fill={`hsl(${h},90%,55%)`} />
      <Path d="M6 20h34v16H6z" fill="#fff" opacity={0.88} />
      <Path d="M6 14c0-2 2-3 4-3h26c2 0 4 1 4 3v4H6z" fill={`hsl(${h},95%,42%)`} />
      <Path d="M13 24h20M13 29h13" stroke={`hsl(${h},60%,32%)`} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

export function Art({
  h,
  height,
  width,
  radius = 0,
  jar = 46,
  imageUri,
  tile,
}: {
  h: number;
  height?: number;
  width?: number | string;
  radius?: number;
  jar?: number;
  imageUri?: string;
  /** Full-width card header — photo fills the band edge-to-edge */
  tile?: boolean;
}) {
  const bg = `hsl(${h},85%,92%)`;
  const frame = tile
    ? {
        width: '100%' as const,
        aspectRatio: 1.05,
        borderRadius: radius,
        overflow: 'hidden' as const,
        backgroundColor: bg,
      }
    : {
        height: height ?? 84,
        width: width as number | `${number}%` | undefined,
        borderRadius: radius,
        overflow: 'hidden' as const,
        backgroundColor: bg,
      };

  if (imageUri) {
    return (
      <View style={frame}>
        <Image
          source={{ uri: imageUri }}
          style={StyleSheet.absoluteFillObject}
          resizeMode={tile ? 'cover' : 'contain'}
        />
      </View>
    );
  }
  return (
    <LinearGradient
      colors={[`hsl(${h},85%,90%)`, `hsl(${h},78%,80%)`]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[frame, { alignItems: 'center', justifyContent: 'center' }]}
    >
      <Jar h={h} size={jar} />
    </LinearGradient>
  );
}

export function Stepper({ q, onInc, onDec }: { q: number; onInc: () => void; onDec: () => void }) {
  return (
    <View style={s.stp}>
      <Pressable style={s.b} onPress={onDec} hitSlop={10} accessibilityRole="button" accessibilityLabel="Decrease quantity">
        <Minus size={16} color={T.ink} strokeWidth={2.6} />
      </Pressable>
      <Text style={s.q}>{q}</Text>
      <Pressable style={s.b} onPress={onInc} hitSlop={10} accessibilityRole="button" accessibilityLabel="Increase quantity">
        <Plus size={16} color={T.ink} strokeWidth={2.6} />
      </Pressable>
    </View>
  );
}
const s = StyleSheet.create({
  stp: { flexDirection: 'row', alignItems: 'center', backgroundColor: T.bg, borderRadius: 14, padding: 3, alignSelf: 'flex-start' },
  b: { width: 36, height: 36, borderRadius: 11, backgroundColor: T.surface, alignItems: 'center', justifyContent: 'center' },
  q: { minWidth: 26, textAlign: 'center', fontSize: 15, fontWeight: '800', color: T.ink },
});
