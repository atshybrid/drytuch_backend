import React, { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { ArrowDownLeft, ArrowUpRight } from '../daybook-icons';
import { CountUp, T } from '../../biller/ui';

export const IN = { fg: T.leaf, bg: T.leafSoft };
export const OUT = { fg: T.bad, bg: T.badSoft };

function Share({ pct, color }: { pct: number; color: string }) {
  const w = useSharedValue(0);
  useEffect(() => {
    w.value = withTiming(pct, { duration: 1000, easing: Easing.out(Easing.cubic) });
  }, [pct, w]);
  const st = useAnimatedStyle(() => ({ width: `${w.value * 100}%` as `${number}%` }));
  return (
    <View style={s.track}>
      <Animated.View style={[{ height: '100%', borderRadius: 3, backgroundColor: color }, st]} />
    </View>
  );
}

function Card({
  kind,
  amount,
  count,
  share,
  selected,
  onPress,
  index,
}: {
  kind: 'in' | 'out';
  amount: number;
  count: number;
  share: number;
  selected: boolean;
  onPress: () => void;
  index: number;
}) {
  const c = kind === 'in' ? IN : OUT;
  const Icon = kind === 'in' ? ArrowDownLeft : ArrowUpRight;
  const sc = useSharedValue(1);
  const st = useAnimatedStyle(() => ({ transform: [{ scale: sc.value }] }));
  return (
    <Animated.View entering={FadeInDown.delay(index * 80).springify().damping(16)} style={[{ flex: 1 }, st]}>
      <Pressable
        onPress={onPress}
        onPressIn={() => {
          sc.value = withSpring(0.97);
        }}
        onPressOut={() => {
          sc.value = withSpring(1, { damping: 10 });
        }}
        style={[s.card, { backgroundColor: c.bg, borderColor: selected ? c.fg : 'transparent' }]}
      >
        <View style={s.top}>
          <View style={[s.ar, { backgroundColor: c.fg }]}>
            <Icon size={18} color="#fff" />
          </View>
          <Text style={[s.n, { color: c.fg }]}>{count} entries</Text>
        </View>
        <CountUp to={amount} ms={800} style={[s.a, { color: c.fg }]} />
        <Text style={[s.l, { color: c.fg }]}>{kind === 'in' ? 'MONEY IN' : 'MONEY OUT'}</Text>
        <Share pct={share} color={c.fg} />
      </Pressable>
    </Animated.View>
  );
}

export function FlowCards({
  inn,
  out,
  nIn,
  nOut,
  filter,
  onFilter,
}: {
  inn: number;
  out: number;
  nIn: number;
  nOut: number;
  filter: 'all' | 'in' | 'out' | 'tf';
  onFilter: (f: 'in' | 'out') => void;
}) {
  const m = Math.max(inn, out, 1);
  return (
    <View style={s.row}>
      <Card
        kind="in"
        amount={inn}
        count={nIn}
        share={inn / m}
        selected={filter === 'in'}
        onPress={() => onFilter('in')}
        index={0}
      />
      <Card
        kind="out"
        amount={out}
        count={nOut}
        share={out / m}
        selected={filter === 'out'}
        onPress={() => onFilter('out')}
        index={1}
      />
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10, marginTop: 12 },
  card: { borderRadius: 24, padding: 14, borderWidth: 1.5 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  ar: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  n: { fontSize: 11.5, fontWeight: '700', opacity: 0.85 },
  a: { fontSize: 27, fontWeight: '800', letterSpacing: -0.6, marginTop: 10 },
  l: { fontSize: 11.5, fontWeight: '800', letterSpacing: 1.2, marginTop: 2 },
  track: { height: 5, borderRadius: 3, backgroundColor: 'rgba(0,0,0,0.08)', marginTop: 10, overflow: 'hidden' },
});
