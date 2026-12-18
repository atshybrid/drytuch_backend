/** BillsScreen.tsx: list view of bills. Search, payment filters, expandable detail, reprint through the thermal screen. */
import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, LinearTransition, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronDown, Printer, Search, Share2, Undo2, X } from 'lucide-react-native';
import { CountUp, Press, Seg, T, inr } from '../ui';
import { Bill, usePos } from './store';

const MC: Record<string, string> = { Cash: T.leaf, UPI: T.honey, Card: T.blue, Split: T.muted };
const FILTERS = ['All', 'Cash', 'UPI', 'Card', 'Split'];

function BillCard({ b, i, items, onPrint }: { b: Bill; i: number; items: any[]; onPrint: () => void }) {
  const [open, setOpen] = useState(false);
  const r = useSharedValue(0);
  const chev = useAnimatedStyle(() => ({ transform: [{ rotate: `${r.value * 180}deg` }] }));
  const toggle = () => { setOpen(!open); r.value = withSpring(open ? 0 : 1, { damping: 12 }); };
  return (
    <Animated.View entering={FadeInDown.delay(Math.min(i, 8) * 35).springify()} layout={LinearTransition.springify().damping(18)} style={[s.bl, b.fresh && { backgroundColor: T.warnSoft }]}>
      <Pressable onPress={toggle} style={s.b1}>
        <View style={[s.mdot, { backgroundColor: MC[b.m] }]} />
        <View style={{ flex: 1 }}><Text style={s.nm}>{b.c}</Text><Text style={s.mu}>{b.t} · {b.no} · {b.m}</Text></View>
        <Text style={s.amt}>{inr(b.tot)}</Text>
        <Animated.View style={chev}><ChevronDown size={18} color={T.muted} /></Animated.View>
      </Pressable>
      {open && (
        <Animated.View entering={FadeIn.duration(220)} style={s.bi}>
          {b.lines.map(([id, q]) => { const it = items.find((x) => x.id === id); return <View key={id} style={s.ln2}><Text style={s.mu}>{q} × {it.n} {it.z}</Text><Text style={s.lb}>{inr(it.p * q)}</Text></View>; })}
          {b.disc > 0 && <View style={s.ln2}><Text style={s.mu}>Discount</Text><Text style={[s.lb, { color: T.leaf }]}>−{inr(b.disc)}</Text></View>}
          <View style={[s.ln2, s.sum]}><Text style={s.lb}>Total</Text><Text style={s.lb}>{inr(b.tot)}</Text></View>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
            <Press onPress={onPrint} style={[s.btn, { backgroundColor: T.honey, flex: 1.2 }]}><Printer size={18} color={T.honeyInk} /><Text style={[s.btnTx, { color: T.honeyInk }]}>Reprint</Text></Press>
            <Press style={[s.btn, s.ghost, { flex: 1 }]}><Share2 size={18} color={T.ink} /><Text style={s.btnTx}>Share</Text></Press>
            <Press style={[s.btn, s.ghost, { width: 52 }]}><Undo2 size={18} color={T.ink} /></Press>
          </View>
        </Animated.View>
      )}
    </Animated.View>
  );
}

export function BillsScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();
  const { s: st } = usePos();
  const [q, setQ] = useState('');
  const [f, setF] = useState('All');
  const list = useMemo(() => st.bills.filter((b) => (f === 'All' || b.m === f) && (!q || `${b.c} ${b.no} ${b.tot} ${b.m}`.toLowerCase().includes(q.toLowerCase()))), [st.bills, q, f]);
  return (
    <View style={{ flex: 1, backgroundColor: T.bg, paddingTop: insets.top }}>
      <View style={s.hd}>
        <Press onPress={() => navigation.popToTop()} style={s.ib}><X size={22} color={T.ink} strokeWidth={2.2} /></Press>
        <View style={{ flex: 1 }}><Text style={s.h1}>Sales</Text><Text style={s.mu}>Vedic Hivery · 20111</Text></View>
      </View>
      <View style={{ paddingHorizontal: 16, paddingBottom: 10 }}><Seg full options={[['sell', 'Sell'], ['bills', 'Bills']]} value="bills" onChange={(v) => v === 'sell' && navigation.goBack()} /></View>
      <FlatList
        data={list} keyExtractor={(b) => b.no} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 60 }}
        ListHeaderComponent={
          <View>
            <View style={s.kp}>
              <View style={s.k}><Text style={s.mu}>Collected today</Text><CountUp to={st.todayTotal} ms={900} style={s.kv} /></View>
              <View style={s.k}><Text style={s.mu}>Bills</Text><Text style={s.kv}>{14 + st.bills.length}</Text></View>
            </View>
            <View style={s.search}><Search size={20} color={T.muted} /><TextInput value={q} onChangeText={setQ} placeholder="Search bill, customer or amount" placeholderTextColor={T.muted} style={s.in} /></View>
            <View style={{ flexDirection: 'row', gap: 8, paddingBottom: 12 }}>
              {FILTERS.map((k) => (
                <Press key={k} onPress={() => setF(k)} style={[s.chip, f === k && { backgroundColor: T.ink, borderColor: T.ink }]}><Text style={[s.chipTx, f === k && { color: T.surface }]}>{k}</Text></Press>
              ))}
            </View>
          </View>
        }
        ListEmptyComponent={<Text style={[s.mu, { textAlign: 'center', padding: 30 }]}>No bills yet. Complete a sale and it appears here.</Text>}
        renderItem={({ item, index }) => <BillCard b={item} i={index} items={st.items} onPrint={() => navigation.navigate('Print', { no: item.no })} />}
      />
    </View>
  );
}
const s = StyleSheet.create({
  hd: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
  h1: { fontSize: 24, fontWeight: '800', color: T.ink, letterSpacing: -0.5 }, mu: { fontSize: 12, color: T.muted },
  ib: { width: 44, height: 44, borderRadius: 16, borderWidth: 1, borderColor: T.line, backgroundColor: T.surface, alignItems: 'center', justifyContent: 'center' },
  kp: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  k: { flex: 1, backgroundColor: T.surface, borderWidth: 1, borderColor: T.line, borderRadius: 20, padding: 14 },
  kv: { fontSize: 22, fontWeight: '800', color: T.ink, marginTop: 4 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: T.surface, borderWidth: 1, borderColor: T.line, borderRadius: 16, paddingHorizontal: 14, height: 46, marginBottom: 10 },
  in: { flex: 1, color: T.ink, fontSize: 15 },
  chip: { borderWidth: 1, borderColor: T.line, backgroundColor: T.surface, borderRadius: 14, paddingVertical: 8, paddingHorizontal: 14 },
  chipTx: { fontSize: 13, fontWeight: '700', color: T.muted },
  bl: { backgroundColor: T.surface, borderWidth: 1, borderColor: T.line, borderRadius: 20, padding: 12, paddingHorizontal: 14, marginBottom: 8 },
  b1: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  mdot: { width: 10, height: 10, borderRadius: 5 },
  nm: { fontSize: 15, fontWeight: '700', color: T.ink }, amt: { fontSize: 16, fontWeight: '800', color: T.ink },
  bi: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderStyle: 'dashed', borderTopColor: T.line },
  ln2: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 },
  lb: { fontSize: 13, fontWeight: '700', color: T.ink },
  sum: { borderTopWidth: 1, borderTopColor: T.line, marginTop: 6, paddingTop: 8 },
  btn: { borderRadius: 16, paddingVertical: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  btnTx: { fontSize: 15, fontWeight: '800', color: T.ink },
  ghost: { backgroundColor: T.bg, borderWidth: 1, borderColor: T.line },
});
