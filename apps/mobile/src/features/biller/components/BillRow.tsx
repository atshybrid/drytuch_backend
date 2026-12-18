import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';
import { IndianRupee, Printer, Share2, Split } from '../biller-icons';
import { Press, T, inr } from '../ui';
import type { BillerBill, PayKey } from '../types';
import { PAY_LABEL } from './PaymentMix';

const SOFT = { cash: T.leafSoft, upi: T.violetSoft, card: T.blueSoft } as const;
const FG = { cash: T.leaf, upi: T.violet, card: T.blue } as const;

/** Expandable bill row. Collapsed: icon, number, time, total. Expanded: payment chips + Reprint/Share. */
export function BillRow({ bill, onReprint, onShare }: { bill: BillerBill; onReprint: () => void; onShare: () => void }) {
  const [open, setOpen] = useState(false);
  const keys = Object.keys(bill.pay) as PayKey[];
  const split = keys.length > 1, k = split ? 'upi' : keys[0];
  return (
    <Animated.View layout={LinearTransition.springify().damping(18)} style={s.card}>
      <Pressable style={s.row} onPress={() => setOpen(!open)}>
        <View style={[s.ic, { backgroundColor: SOFT[k] }]}>{split ? <Split size={18} color={FG[k]} /> : <IndianRupee size={18} color={FG[k]} />}</View>
        <View style={{ flex: 1 }}><Text style={s.n}>{bill.no}</Text><Text style={s.t}>{bill.time} · {split ? 'Split' : PAY_LABEL[k]}</Text></View>
        <Text style={s.a}>{inr(bill.total)}</Text>
      </Pressable>
      {open && (
        <Animated.View entering={FadeIn.duration(250)} style={s.ex}>
          <View style={s.chips}>{keys.map((x) => <View key={x} style={[s.chip, { backgroundColor: SOFT[x] }]}><Text style={{ color: FG[x], fontWeight: '700', fontSize: 12 }}>{PAY_LABEL[x]} {inr(bill.pay[x]!)}</Text></View>)}</View>
          <View style={s.acts}>
            <Press onPress={onReprint} style={[s.btn, { backgroundColor: T.honey, flex: 1.2 }]}><Printer size={16} color={T.honeyInk} /><Text style={[s.bt, { color: T.honeyInk }]}>Reprint</Text></Press>
            <Press onPress={onShare} style={[s.btn, { backgroundColor: T.bg, flex: 1 }]}><Share2 size={16} color={T.ink} /><Text style={s.bt}>Share</Text></Press>
          </View>
        </Animated.View>
      )}
    </Animated.View>
  );
}
const s = StyleSheet.create({
  card: { backgroundColor: T.surface, borderRadius: 20, borderWidth: 1, borderColor: T.line, marginBottom: 8, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 13 },
  ic: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  n: { fontWeight: '700', fontSize: 14, color: T.ink }, t: { fontSize: 11.5, color: T.muted },
  a: { fontSize: 17, fontWeight: '800', color: T.ink },
  ex: { paddingHorizontal: 14, paddingBottom: 14 },
  chips: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' }, chip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  acts: { flexDirection: 'row', gap: 8, marginTop: 10 },
  btn: { flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', paddingVertical: 10, borderRadius: 14 },
  bt: { fontWeight: '700', fontSize: 13, color: T.ink },
});
