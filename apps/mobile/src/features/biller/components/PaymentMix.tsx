import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming, Easing } from 'react-native-reanimated';
import { T, inr } from '../ui';

export const PAY_COLOR = { cash: T.leaf, upi: T.violet, card: T.blue } as const;
export const PAY_LABEL = { cash: 'Cash', upi: 'UPI', card: 'Card' } as const;
type Mix = { cash: number; upi: number; card: number };

function Seg({ v, total, color }: { v: number; total: number; color: string }) {
  const f = useSharedValue(0);
  useEffect(() => { f.value = withTiming(total ? v / total : 0, { duration: 800, easing: Easing.out(Easing.cubic) }); }, [v, total]);
  const st = useAnimatedStyle(() => ({ flex: f.value }));
  return <Animated.View style={[{ backgroundColor: color, borderRadius: 6 }, st]} />;
}

/** Cash/UPI/Card split bar + legend. onDark uses light legend text (for the hero). */
export function PaymentMix({ mix, onDark, height = 8 }: { mix: Mix; onDark?: boolean; height?: number }) {
  const total = mix.cash + mix.upi + mix.card;
  const keys = ['cash', 'upi', 'card'] as const;
  return (
    <View>
      <View style={{ flexDirection: 'row', height, gap: 2, borderRadius: 6, overflow: 'hidden', backgroundColor: onDark ? 'rgba(255,255,255,0.1)' : T.seg }}>
        {keys.map((k) => <Seg key={k} v={mix[k]} total={total} color={PAY_COLOR[k]} />)}
      </View>
      <View style={s.lg}>
        {keys.map((k) => (
          <Text key={k} style={[s.t, { color: onDark ? '#9FB8A8' : T.muted }]}>
            <Text style={{ color: PAY_COLOR[k] }}>● </Text>{PAY_LABEL[k]} <Text style={{ fontWeight: '800', color: onDark ? '#fff' : T.ink }}>{inr(mix[k])}</Text>
          </Text>
        ))}
      </View>
    </View>
  );
}
const s = StyleSheet.create({ lg: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }, t: { fontSize: 12 } });
