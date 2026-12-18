import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { T, inr } from '../../biller/ui';
import type { DayBookEntry } from '../types';
import { computeTotals } from '../types';
import { EntryRow } from './EntryRow';

function Mix({ inn, out }: { inn: number; out: number }) {
  const a = useSharedValue(0);
  const b = useSharedValue(0);
  const t = Math.max(inn + out, 1);
  useEffect(() => {
    a.value = withTiming(inn / t, { duration: 1000, easing: Easing.out(Easing.cubic) });
    b.value = withTiming(out / t, { duration: 1000, easing: Easing.out(Easing.cubic) });
  }, [inn, out, a, b]);
  const sa = useAnimatedStyle(() => ({ flex: a.value }));
  const sb = useAnimatedStyle(() => ({ flex: b.value }));
  return (
    <View style={s.mx}>
      <Animated.View style={[{ backgroundColor: T.leaf }, sa]} />
      <Animated.View style={[{ backgroundColor: T.bad }, sb]} />
    </View>
  );
}

export function DayGroup({
  label,
  entries,
  includeTransfers,
  index,
  onOpen,
}: {
  label: string;
  entries: DayBookEntry[];
  includeTransfers: boolean;
  index: number;
  onOpen: (e: DayBookEntry) => void;
}) {
  const t = computeTotals(entries, includeTransfers);
  return (
    <Animated.View entering={FadeInDown.delay(index * 70).springify().damping(16)} style={s.card}>
      <View style={s.h}>
        <View style={s.r}>
          <Text style={s.d}>{label}</Text>
          <View style={[s.net, { backgroundColor: t.net >= 0 ? T.leafSoft : T.badSoft }]}>
            <Text style={[s.nt, { color: t.net >= 0 ? T.leaf : T.bad }]}>
              Net {t.net >= 0 ? '+' : '−'}
              {inr(Math.abs(t.net))}
            </Text>
          </View>
        </View>
        <Text style={s.sm}>
          {entries.length} entries In{' '}
          <Text style={{ color: T.leaf, fontWeight: '800' }}>{inr(t.inn)}</Text> Out{' '}
          <Text style={{ color: T.bad, fontWeight: '800' }}>{inr(t.out)}</Text>
        </Text>
        <Mix inn={t.inn} out={t.out} />
      </View>
      {entries.map((e, i) => (
        <EntryRow key={e.id} e={e} index={i} onOpen={onOpen} />
      ))}
    </Animated.View>
  );
}

const s = StyleSheet.create({
  card: {
    backgroundColor: T.surface,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: T.line,
    marginTop: 12,
    overflow: 'hidden',
  },
  h: { padding: 16, paddingBottom: 12 },
  r: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  d: { fontSize: 17, fontWeight: '800', color: T.ink },
  net: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  nt: { fontWeight: '800', fontSize: 13 },
  sm: { fontSize: 12, color: T.muted, marginTop: 4 },
  mx: { flexDirection: 'row', height: 6, borderRadius: 3, overflow: 'hidden', gap: 2, marginTop: 10 },
});
