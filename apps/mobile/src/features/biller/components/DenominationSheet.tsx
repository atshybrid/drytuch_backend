import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import * as Haptics from '../../pos/pos-haptics';
import { CountUp, Press, T } from '../ui';
import { BottomSheet } from './BottomSheet';

const NOTES = [500, 200, 100, 50, 20, 10];
/** Count cash by note. onSave(total). Reusable for opening/closing cash. */
export function DenominationSheet({ visible, onClose, onSave, initial = 0, title = 'Count opening cash' }:
  { visible: boolean; onClose: () => void; onSave: (total: number) => void; initial?: number; title?: string }) {
  const [q, setQ] = useState<Record<number, number>>(() => { let r = initial; const o: Record<number, number> = {}; NOTES.forEach((n) => { o[n] = Math.floor(r / n); r -= o[n] * n; }); return o; });
  const total = NOTES.reduce((a, n) => a + n * (q[n] || 0), 0);
  const bump = (n: number, d: number) => { Haptics.selectionAsync(); setQ({ ...q, [n]: Math.max(0, (q[n] || 0) + d) }); };
  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <Text style={s.h}>{title}</Text><Text style={s.p}>Tap + for every note in the drawer.</Text>
      <View style={s.g}>
        {NOTES.map((n) => (
          <View key={n} style={s.cell}>
            <Text style={s.b}>₹{n}</Text>
            <View style={s.st}>
              <Press onPress={() => bump(n, -1)} style={s.sb}><Text style={s.sbt}>−</Text></Press>
              <Text style={s.q}>{q[n] || 0}</Text>
              <Press onPress={() => bump(n, 1)} style={s.sb}><Text style={s.sbt}>+</Text></Press>
            </View>
          </View>
        ))}
      </View>
      <View style={s.tot}><Text style={s.tl}>Opening cash</Text><CountUp to={total} ms={300} style={{ fontSize: 26, fontWeight: '800', color: T.ink }} /></View>
      <Press onPress={() => onSave(total)} style={s.cta}><Text style={s.ct}>Save amount</Text></Press>
    </BottomSheet>
  );
}
const s = StyleSheet.create({
  h: { fontSize: 20, fontWeight: '800', color: T.ink }, p: { color: T.muted, fontSize: 13, marginTop: 2, marginBottom: 12 },
  g: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: { width: '31.5%', backgroundColor: T.bg, borderRadius: 16, padding: 10, alignItems: 'center' },
  b: { fontSize: 16, fontWeight: '800', color: T.ink },
  st: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6, width: '100%' },
  sb: { width: 28, height: 28, borderRadius: 14, backgroundColor: T.surface, borderWidth: 1, borderColor: T.line, alignItems: 'center', justifyContent: 'center' },
  sbt: { fontSize: 16, fontWeight: '800', color: T.ink }, q: { fontWeight: '700', color: T.ink, minWidth: 16, textAlign: 'center' },
  tot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginVertical: 14, paddingHorizontal: 2 },
  tl: { fontWeight: '700', color: T.ink },
  cta: { backgroundColor: T.honey, borderRadius: 20, paddingVertical: 16, alignItems: 'center' }, ct: { color: T.honeyInk, fontWeight: '800', fontSize: 15 },
});
