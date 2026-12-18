/**
 * ReviewScreen.tsx: step 3. Swipe a line left to remove, optional discount (% or ₹), live total, then payment.
 * Needs react-native-gesture-handler (GestureHandlerRootView at the app root).
 */
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import Animated, {
  FadeInDown, FadeOut, LinearTransition, interpolate, runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { ArrowRight, ChevronLeft, Percent, Trash2, User } from 'lucide-react-native';
import { CountUp, Press, Seg, T, inr } from '../ui';
import { Art, Stepper } from './Art';
import { usePos } from './store';
import { PaymentSheet } from './PaymentSheet';

const OPEN = -90;

function Line({ it, q, onSet, onRemove }: any) {
  const x = useSharedValue(0);
  const pan = Gesture.Pan().activeOffsetX([-8, 8]).failOffsetY([-12, 12])
    .onUpdate((e) => { x.value = Math.min(0, e.translationX); })
    .onEnd(() => {
      if (x.value < OPEN) { x.value = withTiming(-420, { duration: 220 }, () => runOnJS(onRemove)()); runOnJS(Haptics.notificationAsync)(Haptics.NotificationFeedbackType.Warning); }
      else x.value = withSpring(0, { damping: 16 });
    });
  const a = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const del = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [0, -24], [0, 1], 'clamp') }));
  return (
    <Animated.View exiting={FadeOut.duration(200)} layout={LinearTransition.springify().damping(18)} style={s.wrap}>
      <Animated.View style={[s.del, del]}><Trash2 size={18} color="#fff" /><Text style={s.delTx}>Remove</Text></Animated.View>
      <GestureDetector gesture={pan}>
        <Animated.View style={[s.ln, a]}>
          <Art h={it.h} height={48} width={48} radius={14} jar={28} />
          <View style={{ flex: 1 }}>
            <Text style={s.nm}>{it.n}</Text>
            <Text style={s.mu}>{it.z} · {inr(it.p)}</Text>
            <View style={{ marginTop: 6 }}><Stepper q={q} onInc={() => onSet(q + 1)} onDec={() => onSet(q - 1)} /></View>
          </View>
          <Text style={s.amt}>{inr(it.p * q)}</Text>
        </Animated.View>
      </GestureDetector>
    </Animated.View>
  );
}

export function ReviewScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();
  const { s: st, d, c } = usePos();
  const [pay, setPay] = useState(false);
  const paid = useRef(false);
  const h = useSharedValue(st.disc.on ? 1 : 0);
  useEffect(() => { h.value = withSpring(st.disc.on ? 1 : 0, { damping: 16, stiffness: 140 }); }, [st.disc.on]);
  const box = useAnimatedStyle(() => ({ height: h.value * 158, opacity: h.value, overflow: 'hidden' }));
  useEffect(() => { if (c.count === 0 && !paid.current) navigation.goBack(); }, [c.count]);
  const quick = st.disc.type === 'pct' ? [5, 10, 15] : [50, 100, 200];
  const w = st.cust.walkin;

  return (
    <View style={{ flex: 1, backgroundColor: T.bg, paddingTop: insets.top }}>
      <View style={s.hd}>
        <Press onPress={() => navigation.goBack()} style={s.ib}><ChevronLeft size={22} color={T.ink} strokeWidth={2.2} /></Press>
        <View style={{ flex: 1 }}><Text style={s.h1}>Review order</Text><Text style={s.mu}>{c.count} {c.count === 1 ? 'item' : 'items'} · {st.cust.n}</Text></View>
      </View>
      <View style={s.steps}>{[0, 1, 2, 3].map((i) => <StepBar key={i} on={i < (pay ? 4 : 3)} />)}</View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 140 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Animated.View entering={FadeInDown.springify()} style={s.card}>
          <View style={s.crow}>
            <View style={s.av}>{w ? <User size={18} color={T.leaf} /> : <Text style={s.avTx}>{st.cust.n[0]}</Text>}</View>
            <View style={{ flex: 1 }}><Text style={s.nm}>{st.cust.n}</Text><Text style={s.mu}>{st.cust.ph}{st.cust.due ? ` · ${inr(st.cust.due)} due` : ''}</Text></View>
            <Pressable onPress={() => navigation.goBack()}><Text style={s.lnk}>Change</Text></Pressable>
          </View>
        </Animated.View>

        {c.lines.map((l) => (
          <Line key={l.it.id} it={l.it} q={l.q} onSet={(n: number) => d({ t: 'qty', id: l.it.id, q: n })} onRemove={() => d({ t: 'qty', id: l.it.id, q: 0 })} />
        ))}
        <Text style={s.hint}>Swipe a line left to remove it</Text>

        <Animated.View entering={FadeInDown.delay(120).springify()} style={s.card}>
          <View style={s.crow}>
            <View style={[s.av, { backgroundColor: T.warnSoft }]}><Percent size={20} color={T.honeyText} /></View>
            <View style={{ flex: 1 }}><Text style={s.nm}>Add discount</Text><Text style={s.mu}>Percent or rupees off the bill</Text></View>
            <Switch value={st.disc.on} onValueChange={(on) => d({ t: 'disc', d: { on } })} trackColor={{ true: T.leaf, false: T.line }} thumbColor="#fff" />
          </View>
          <Animated.View style={box}>
            <View style={{ paddingTop: 14 }}>
              <View style={{ flexDirection: 'row', gap: 10, marginBottom: 10 }}>
                <View style={{ width: 112 }}><Seg full options={[['pct', '%'], ['amt', '₹']]} value={st.disc.type} onChange={(v) => d({ t: 'disc', d: { type: v as any, val: 0 } })} /></View>
                <View style={s.dinp}>
                  <Text style={s.dpre}>{st.disc.type === 'pct' ? '%' : '₹'}</Text>
                  <TextInput
                    keyboardType="number-pad" placeholder="0" placeholderTextColor={T.muted} style={s.dval}
                    value={st.disc.val ? String(st.disc.val) : ''}
                    onChangeText={(t) => { let n = parseInt(t.replace(/\D/g, ''), 10) || 0; if (st.disc.type === 'pct') n = Math.min(100, n); d({ t: 'disc', d: { val: n } }); }}
                  />
                </View>
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {quick.map((v) => (
                  <Press key={v} onPress={() => d({ t: 'disc', d: { val: v } })} style={[s.chip, st.disc.val === v && { backgroundColor: T.ink, borderColor: T.ink }]}>
                    <Text style={[s.chipTx, st.disc.val === v && { color: T.surface }]}>{st.disc.type === 'pct' ? `${v}%` : `₹${v}`}</Text>
                  </Press>
                ))}
              </View>
              {c.disc > 0 && <Animated.Text entering={FadeInDown} style={s.save}>✓ Customer saves {inr(c.disc)}</Animated.Text>}
            </View>
          </Animated.View>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(180).springify()} style={s.card}>
          <View style={s.r}><Text style={s.mu2}>Subtotal · {c.count} {c.count === 1 ? 'item' : 'items'}</Text><Text style={s.rb}>{inr(c.sub)}</Text></View>
          {c.disc > 0 && <Animated.View entering={FadeInDown} layout={LinearTransition} style={s.r}><Text style={s.mu2}>Discount{st.disc.type === 'pct' ? ` (${st.disc.val}%)` : ''}</Text><Text style={[s.rb, { color: T.leaf }]}>−{inr(c.disc)}</Text></Animated.View>}
          <View style={s.tot}><Text style={s.totL}>Total</Text><CountUp to={c.total} ms={450} style={s.totV} /></View>
        </Animated.View>
      </ScrollView>
      <View style={[s.foot, { paddingBottom: insets.bottom + 12 }]}>
        <Press onPress={() => setPay(true)} style={s.btn}>
          <Text style={s.btnTx}>Choose payment · {inr(c.total)}</Text><ArrowRight size={18} color={T.honeyInk} strokeWidth={2.6} />
        </Press>
      </View>
      <PaymentSheet visible={pay} onClose={() => setPay(false)} onPaid={(bill) => { paid.current = true; setPay(false); d({ t: 'complete', bill }); navigation.replace('Print', { no: bill.no }); }} />
    </View>
  );
}

function StepBar({ on }: { on: boolean }) {
  const p = useSharedValue(0);
  useEffect(() => { p.value = withTiming(on ? 1 : 0, { duration: 600 }); }, [on]);
  const a = useAnimatedStyle(() => ({ width: `${p.value * 100}%` }));
  return <View style={s.step}><Animated.View style={[{ height: '100%', backgroundColor: T.honey }, a]} /></View>;
}

const s = StyleSheet.create({
  hd: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
  h1: { fontSize: 24, fontWeight: '800', color: T.ink, letterSpacing: -0.5 },
  mu: { fontSize: 12, color: T.muted }, mu2: { fontSize: 14, color: T.muted },
  ib: { width: 44, height: 44, borderRadius: 16, borderWidth: 1, borderColor: T.line, backgroundColor: T.surface, alignItems: 'center', justifyContent: 'center' },
  steps: { flexDirection: 'row', gap: 6, paddingHorizontal: 16, paddingBottom: 6 },
  step: { flex: 1, height: 5, borderRadius: 3, backgroundColor: T.line, overflow: 'hidden' },
  card: { backgroundColor: T.surface, borderWidth: 1, borderColor: T.line, borderRadius: 24, padding: 14, marginBottom: 12 },
  crow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  av: { width: 40, height: 40, borderRadius: 14, backgroundColor: T.leafSoft, alignItems: 'center', justifyContent: 'center' },
  avTx: { color: T.leaf, fontWeight: '800', fontSize: 16 },
  nm: { fontSize: 15, fontWeight: '700', color: T.ink },
  lnk: { color: T.leaf, fontWeight: '700', fontSize: 14 },
  wrap: { marginBottom: 8, borderRadius: 18, overflow: 'hidden' },
  del: { ...StyleSheet.absoluteFillObject, backgroundColor: T.bad, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', paddingRight: 22, gap: 8 },
  delTx: { color: '#fff', fontWeight: '800', fontSize: 14 },
  ln: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: T.surface, borderWidth: 1, borderColor: T.line, borderRadius: 18, padding: 10 },
  amt: { fontSize: 15, fontWeight: '800', color: T.ink, minWidth: 60, textAlign: 'right' },
  hint: { fontSize: 12, color: T.muted, textAlign: 'center', marginTop: 2, marginBottom: 12 },
  dinp: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: T.bg, borderWidth: 1, borderColor: T.line, borderRadius: 16, paddingHorizontal: 14 },
  dpre: { color: T.muted, fontWeight: '700' },
  dval: { flex: 1, color: T.ink, fontSize: 22, fontWeight: '800', paddingVertical: 10 },
  chip: { borderWidth: 1, borderColor: T.line, backgroundColor: T.surface, borderRadius: 14, paddingVertical: 8, paddingHorizontal: 14 },
  chipTx: { fontSize: 13, fontWeight: '700', color: T.muted },
  save: { marginTop: 10, fontSize: 13, fontWeight: '700', color: T.leaf },
  r: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5 },
  rb: { fontSize: 14, fontWeight: '800', color: T.ink },
  tot: { borderTopWidth: 1, borderTopColor: T.line, borderStyle: 'dashed', marginTop: 6, paddingTop: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  totL: { fontSize: 14, fontWeight: '700', color: T.ink },
  totV: { fontSize: 30, fontWeight: '800', color: T.ink, textAlign: 'right' },
  foot: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 12, backgroundColor: T.bg },
  btn: { backgroundColor: T.honey, borderRadius: 20, paddingVertical: 17, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  btnTx: { color: T.honeyInk, fontSize: 17, fontWeight: '800' },
});
