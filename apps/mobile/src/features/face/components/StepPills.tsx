import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';
import { T } from '../ui';
import type { FaceStage } from './FaceFrame';

const ORDER: FaceStage[] = ['align', 'scan', 'live', 'match'];
const LABEL: Record<string, string> = { align: 'Align', scan: 'Scan', live: 'Liveness', match: 'Match' };
/** Progress pills: done = green outline, current = clay, upcoming = dim. */
export function StepPills({ stage }: { stage: FaceStage }) {
  const k = stage === 'success' ? 4 : ORDER.indexOf(stage);
  return (
    <View style={s.row}>
      {ORDER.map((st, i) => {
        const done = i < k, on = i === k;
        return (
          <Animated.View key={st} layout={LinearTransition.springify()} style={[s.p, done && s.done, on && { backgroundColor: T.honey }]}>
            <Text style={[s.t, done && { color: '#5EDB8F' }, on && { color: T.honeyInk }]}>{LABEL[st]}</Text>
          </Animated.View>
        );
      })}
    </View>
  );
}
const s = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, marginTop: 12 },
  p: { paddingHorizontal: 11, paddingVertical: 7, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: 'transparent' },
  done: { borderColor: 'rgba(94,219,143,0.35)' }, t: { color: '#9FB8A8', fontSize: 11.5, fontWeight: '700' },
});
