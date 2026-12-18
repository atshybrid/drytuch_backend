import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { B, inr, tabular } from './theme';
import { Cash, DENOMS } from './types';
import { SlideToConfirm } from './SlideToConfirm';

/** Count notes (steppers) -> total -> comparison with yesterday's close -> slide to open. This replaces the old "Count cash drawer" button + separate slider. */
export function CashSheet({ visible, mode, reference, onClose, onConfirm }: { visible: boolean; mode: 'open' | 'close'; reference: number; onClose: () => void; onConfirm: (total: number, cash: Cash) => void }) {
  // open: reference = yesterday's closing cash. close: reference = opening cash + today's cash bills (expected in drawer).
  const isClose = mode === 'close', yesterdayClosed = reference;
  const [c, setC] = useState<Cash>({ 500: 0, 200: 0, 100: 0, 50: 0, 20: 0, 10: 0 }); // reset to zero each time the sheet opens (key it by `visible`)
  const total = DENOMS.reduce((a, d) => a + d * c[d], 0), diff = total - yesterdayClosed;
  const set = (d: (typeof DENOMS)[number], n: number) => setC(s => ({ ...s, [d]: Math.max(0, s[d] + n) }));
  return (
    <Modal transparent animationType="slide" visible={visible} onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(8,18,12,.5)' }} onPress={onClose} />
      <View style={{ maxHeight: '92%', backgroundColor: B.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28 }}>
        <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 9, backgroundColor: B.line, marginTop: 8 }} />
        <View style={{ padding: 20, paddingBottom: 6 }}><Text style={{ fontSize: 21, fontWeight: '800', color: B.ink }}>{isClose ? 'Close counter' : 'Open counter'}</Text><Text style={{ color: B.muted, marginTop: 2 }}>{isClose ? `Count the notes in your drawer. Expected ${inr(reference)}.` : `Count the notes in your drawer. Yesterday closed ${inr(reference)}.`}</Text></View>
        <ScrollView style={{ paddingHorizontal: 20 }}>
          {DENOMS.map(d => (
            <View key={d} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: B.surface, borderWidth: 1, borderColor: B.line, borderRadius: 16, padding: 8, paddingLeft: 14, marginBottom: 8 }}>
              <Text style={[{ fontSize: 17, fontWeight: '800', width: 54, color: B.ink }, tabular]}>₹{d}</Text>
              <Text style={[{ flex: 1, color: B.muted, fontSize: 13 }, tabular]}>{c[d] ? `= ${inr(d * c[d])}` : ''}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: B.bg, borderRadius: 12, padding: 3 }}>
                <Pressable onPress={() => set(d, -1)} accessibilityLabel={`Less ${d}`} style={sb}><Text style={sbt}>−</Text></Pressable>
                <Text style={[{ minWidth: 30, textAlign: 'center', fontWeight: '800', color: B.ink }, tabular]}>{c[d]}</Text>
                <Pressable onPress={() => set(d, 1)} accessibilityLabel={`More ${d}`} style={sb}><Text style={sbt}>+</Text></Pressable></View>
            </View>))}
          <View style={{ backgroundColor: B.surface, borderWidth: 1, borderColor: B.line, borderRadius: 18, padding: 16, marginVertical: 4 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}><Text style={{ color: B.muted, fontWeight: '600' }}>{isClose ? 'Counted cash' : 'Opening cash'}</Text><Text style={[{ fontSize: 26, fontWeight: '800', color: B.ink }, tabular]}>{inr(total)}</Text></View>
            {total > 0 && <View style={{ alignSelf: 'flex-start', marginTop: 8, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: diff === 0 ? B.greenSoft : B.amberSoft }}>
              <Text style={{ fontSize: 12.5, fontWeight: '700', color: diff === 0 ? B.green : B.amber }}>{diff === 0 ? (isClose ? 'Matches expected cash' : 'Matches yesterday’s close') : `${inr(Math.abs(diff))} ${diff < 0 ? 'less' : 'more'} than ${isClose ? 'expected' : 'yesterday’s close'}`}</Text></View>}
          </View>
          <View style={{ height: 12 }} />
        </ScrollView>
        <View style={{ padding: 20, paddingBottom: 30, borderTopWidth: 1, borderTopColor: B.line }}><SlideToConfirm label={isClose ? 'Slide to close counter' : 'Slide to open counter'} disabled={total === 0} onConfirm={() => onConfirm(total, c)} /></View>
      </View>
    </Modal>);
}
const sb = { width: 34, height: 34, borderRadius: 10, backgroundColor: B.surface, alignItems: 'center', justifyContent: 'center' } as const;
const sbt = { fontWeight: '800', fontSize: 17, color: B.ink } as const;
