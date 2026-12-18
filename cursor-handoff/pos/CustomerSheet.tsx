/** CustomerSheet.tsx: step 2, pick or add a customer in a bottom sheet. */
import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeInDown, LinearTransition, SlideInDown, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowRight, Check, Search, User, UserPlus } from 'lucide-react-native';
import { Press, T, inr } from '../ui';
import { usePos } from './store';

function Tick({ on }: { on: boolean }) {
  const sc = useSharedValue(on ? 1 : 0);
  React.useEffect(() => { sc.value = withSpring(on ? 1 : 0, { damping: 9 }); }, [on]);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: sc.value }] }));
  return <Animated.View style={[s.ck, a]}><Check size={14} color={T.honeyInk} strokeWidth={3} /></Animated.View>;
}

export function CustomerSheet({ visible, next, onClose, onDone }: { visible: boolean; next: boolean; onClose: () => void; onDone: () => void }) {
  const { s: st, d } = usePos();
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const [nm, setNm] = useState('');
  const [ph, setPh] = useState('');
  const list = st.customers.filter((c) => !q || `${c.n} ${c.ph}`.toLowerCase().includes(q.toLowerCase()));
  const add = () => {
    if (!nm.trim()) return;
    d({ t: 'addCust', c: { id: Date.now(), n: nm.trim(), ph: ph.trim() || 'No phone', due: 0 } });
    setNm(''); setPh(''); setAdding(false); setQ('');
  };
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={s.scrim} onPress={onClose} />
      <Animated.View entering={SlideInDown.springify().damping(18)} style={[s.sheet, { paddingBottom: insets.bottom + 16 }]}>
        <View style={s.grab} />
        <View style={s.sh}><Text style={s.h3}>Select customer</Text>{next && <Text style={s.mu}>Step 2 of 4</Text>}</View>
        <View style={s.search}><Search size={20} color={T.muted} /><TextInput value={q} onChangeText={setQ} placeholder="Search name or phone" placeholderTextColor={T.muted} style={s.in} /></View>
        <ScrollView style={{ maxHeight: 330 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {list.map((c, i) => {
            const on = st.cust.id === c.id;
            return (
              <Animated.View key={c.id} entering={FadeInDown.delay(i * 35).springify()} layout={LinearTransition.springify()}>
                <Press onPress={() => d({ t: 'cust', c })} style={[s.cl, on && s.clOn]}>
                  <View style={s.av}>{c.walkin ? <User size={18} color={T.leaf} /> : <Text style={s.avTx}>{c.n[0]}</Text>}</View>
                  <View style={{ flex: 1 }}><Text style={s.nm}>{c.n}</Text><Text style={s.mu}>{c.ph}</Text></View>
                  {c.due > 0 && <View style={s.due}><Text style={s.dueTx}>{inr(c.due)} due</Text></View>}
                  <Tick on={on} />
                </Press>
              </Animated.View>
            );
          })}
        </ScrollView>
        <Press onPress={() => setAdding(!adding)} style={[s.cl, { borderStyle: 'dashed', borderColor: T.line, borderWidth: 1.5 }]}>
          <View style={[s.av, { backgroundColor: T.warnSoft }]}><UserPlus size={18} color={T.honeyText} /></View>
          <View style={{ flex: 1 }}><Text style={s.nm}>Add new customer</Text><Text style={s.mu}>Name and phone</Text></View>
        </Press>
        {adding && (
          <Animated.View entering={FadeInDown.springify()}>
            <TextInput value={nm} onChangeText={setNm} placeholder="Customer name" placeholderTextColor={T.muted} style={s.field} />
            <TextInput value={ph} onChangeText={setPh} placeholder="Phone number" keyboardType="phone-pad" placeholderTextColor={T.muted} style={s.field} />
            <Press onPress={add} style={[s.btn, { backgroundColor: T.honey, paddingVertical: 13, marginBottom: 8 }]}><Text style={[s.btnTx, { color: T.honeyInk, fontSize: 15 }]}>Add customer</Text></Press>
          </Animated.View>
        )}
        <Press onPress={onDone} style={[s.btn, { backgroundColor: T.honey }]}>
          <Text style={[s.btnTx, { color: T.honeyInk }]}>{next ? `Continue with ${st.cust.walkin ? 'walk-in' : st.cust.n.split(' ')[0]}` : 'Done'}</Text>
          {next && <ArrowRight size={18} color={T.honeyInk} strokeWidth={2.6} />}
        </Press>
      </Animated.View>
    </Modal>
  );
}
const s = StyleSheet.create({
  scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(4,10,6,.55)' },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: T.surface, borderTopLeftRadius: 30, borderTopRightRadius: 30, padding: 16, paddingTop: 10 },
  grab: { width: 40, height: 4, borderRadius: 2, backgroundColor: T.line, alignSelf: 'center', marginBottom: 14 },
  sh: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 12 },
  h3: { fontSize: 22, fontWeight: '800', color: T.ink },
  mu: { fontSize: 13, color: T.muted },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: T.bg, borderWidth: 1, borderColor: T.line, borderRadius: 16, paddingHorizontal: 14, height: 46, marginBottom: 12 },
  in: { flex: 1, color: T.ink, fontSize: 15 },
  cl: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1.5, borderColor: 'transparent', backgroundColor: T.bg, borderRadius: 18, padding: 10, paddingHorizontal: 12, marginBottom: 8 },
  clOn: { borderColor: T.honey, backgroundColor: T.warnSoft },
  av: { width: 40, height: 40, borderRadius: 14, backgroundColor: T.leafSoft, alignItems: 'center', justifyContent: 'center' },
  avTx: { color: T.leaf, fontWeight: '800', fontSize: 16 },
  nm: { fontSize: 15, fontWeight: '700', color: T.ink },
  due: { backgroundColor: T.badSoft, borderRadius: 10, paddingVertical: 4, paddingHorizontal: 9 },
  dueTx: { color: T.bad, fontSize: 11, fontWeight: '700' },
  ck: { width: 24, height: 24, borderRadius: 12, backgroundColor: T.honey, alignItems: 'center', justifyContent: 'center' },
  field: { borderWidth: 1, borderColor: T.line, backgroundColor: T.bg, color: T.ink, borderRadius: 16, padding: 13, fontSize: 16, fontWeight: '600', marginBottom: 8 },
  btn: { borderRadius: 20, paddingVertical: 17, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 6 },
  btnTx: { fontSize: 17, fontWeight: '800' },
});
