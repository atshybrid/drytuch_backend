/**
 * PaymentSheet.tsx: step 4. Cash (received + change), UPI QR, card tap, split. Complete creates the bill.
 * Needs react-native-qrcode-svg for the UPI QR.
 */
import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, {
  FadeIn, FadeInDown, SlideInDown, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withSpring, withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import QRCode from 'react-native-qrcode-svg';
import * as Haptics from 'expo-haptics';
import { Banknote, Check, CreditCard, Smartphone, Split } from 'lucide-react-native';
import { CountUp, Press, T, inr } from '../ui';
import { Bill, PayMode, nowLabel, usePos } from './store';

const MODES: { k: PayMode; label: string; Icon: any }[] = [
  { k: 'Cash', label: 'Cash', Icon: Banknote }, { k: 'UPI', label: 'UPI', Icon: Smartphone },
  { k: 'Card', label: 'Card', Icon: CreditCard }, { k: 'Split', label: 'Split', Icon: Split },
];
const UPI_ID = 'vedichivery@upi';

function chips(t: number) {
  const o = [t];
  [100, 500, 1000, 2000].forEach((s) => { const v = Math.ceil(t / s) * s; if (v > t && !o.includes(v) && o.length < 4) o.push(v); });
  return o;
}

function CardTap() {
  const y = useSharedValue(-14);
  useEffect(() => { y.value = withRepeat(withSequence(withTiming(6, { duration: 1100 }), withTiming(-14, { duration: 1100 })), -1); }, []);
  const a = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }, { rotate: `${(y.value + 14) / 20 * 6 - 6}deg` }] }));
  return (
    <View style={s.cardfx}>
      <Animated.View style={[s.cd, a]} />
      <Text style={s.cardTx}>Tap or insert card on the terminal</Text>
    </View>
  );
}

function Pulse() {
  const k = useSharedValue(1);
  useEffect(() => { k.value = withRepeat(withTiming(1.8, { duration: 1200 }), -1); }, []);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: k.value }], opacity: 2 - k.value }));
  return <View style={{ width: 10, height: 10 }}><Animated.View style={[s.pulse, a]} /><View style={s.pulseDot} /></View>;
}

export function PaymentSheet({ visible, onClose, onPaid }: { visible: boolean; onClose: () => void; onPaid: (b: Bill) => void }) {
  const { s: st, c } = usePos();
  const insets = useSafeAreaInsets();
  const t = c.total;
  const [mode, setMode] = useState<PayMode>('Cash');
  const [recv, setRecv] = useState(t);
  const [split, setSplit] = useState(Math.round(t / 2 / 10) * 10);
  const [done, setDone] = useState<Bill | null>(null);
  useEffect(() => { if (visible) { setMode('Cash'); setRecv(t); setSplit(Math.round(t / 2 / 10) * 10); setDone(null); } }, [visible]);

  const ok = mode === 'Cash' ? recv >= t : mode === 'Split' ? split > 0 && split < t : true;
  const complete = () => {
    const bill: Bill = {
      no: `B-${st.nextNo}`, t: nowLabel(), c: st.cust.n, ph: st.cust.ph, m: mode, tot: t, sub: c.sub, disc: c.disc,
      dtype: st.disc.on ? st.disc.type : '', dval: st.disc.on ? st.disc.val : 0,
      lines: c.lines.map((l) => [l.it.id, l.q]),
      ...(mode === 'Cash' ? { recv, chg: recv - t } : {}), ...(mode === 'Split' ? { sc: split, su: t - split } : {}),
    };
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setDone(bill);
    setTimeout(() => onPaid(bill), 1100);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={s.scrim} onPress={done ? undefined : onClose} />
      <Animated.View entering={SlideInDown.springify().damping(18)} style={[s.sheet, { paddingBottom: insets.bottom + 16 }]}>
        <View style={s.grab} />
        {done ? (
          <Animated.View entering={FadeIn} style={s.done}>
            <Animated.View entering={FadeInDown.springify()} style={s.tick}><Check size={34} color="#fff" strokeWidth={3.4} /></Animated.View>
            <Text style={s.dh}>Sale complete</Text>
            <Text style={s.mu}>{done.no} · {inr(done.tot)} · {done.m}</Text>
          </Animated.View>
        ) : (
          <>
            <View style={s.sh}><Text style={s.h3}>Payment</Text><CountUp to={t} ms={300} style={{ fontSize: 20, fontWeight: '800', color: T.ink }} /></View>
            <View style={s.pm}>
              {MODES.map(({ k, label, Icon }) => {
                const on = mode === k;
                return (
                  <Press key={k} onPress={() => { Haptics.selectionAsync(); setMode(k); }} style={[s.pt, on && s.ptOn]}>
                    <View style={[s.pic, on && { backgroundColor: T.honey }]}><Icon size={22} color={on ? T.honeyInk : T.leaf} /></View>
                    <Text style={s.ptTx}>{label}</Text>
                    {on && <Animated.View entering={FadeIn} style={s.ck}><Check size={13} color={T.honeyInk} strokeWidth={3} /></Animated.View>}
                  </Press>
                );
              })}
            </View>

            {mode === 'Cash' && (
              <Animated.View entering={FadeInDown.springify()}>
                <TextInput style={s.big} keyboardType="number-pad" value={String(recv || '')} onChangeText={(x) => setRecv(parseInt(x.replace(/\D/g, ''), 10) || 0)} />
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  {chips(t).map((v, i) => (
                    <Press key={v} onPress={() => setRecv(v)} style={[s.chip, recv === v && { backgroundColor: T.ink, borderColor: T.ink }]}>
                      <Text style={[s.chipTx, recv === v && { color: T.surface }]}>{i === 0 ? 'Exact' : inr(v)}</Text>
                    </Press>
                  ))}
                </View>
                <View style={[s.chg, { backgroundColor: ok ? T.leafSoft : T.warnSoft }]}>
                  <Text style={{ fontWeight: '700', color: ok ? T.leaf : T.honeyText }}>{ok ? 'Change to return' : 'Short by'}</Text>
                  <Text style={{ fontSize: 20, fontWeight: '800', color: ok ? T.leaf : T.honeyText }}>{inr(Math.abs(recv - t))}</Text>
                </View>
              </Animated.View>
            )}
            {mode === 'UPI' && (
              <Animated.View entering={FadeInDown.springify()} style={s.qr}>
                <View style={s.qrBox}><QRCode value={`upi://pay?pa=${UPI_ID}&pn=Vedic%20Hivery&am=${t}&cu=INR`} size={104} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={s.nm}>{UPI_ID}</Text><Text style={s.mu}>Customer scans and pays {inr(t)}</Text>
                  <View style={s.wait}><Pulse /><Text style={s.waitTx}>Waiting for payment</Text></View>
                </View>
              </Animated.View>
            )}
            {mode === 'Card' && <Animated.View entering={FadeInDown.springify()}><CardTap /></Animated.View>}
            {mode === 'Split' && (
              <Animated.View entering={FadeInDown.springify()}>
                <Text style={s.nm}>Cash part</Text><Text style={[s.mu, { marginBottom: 8 }]}>The rest goes to UPI</Text>
                <TextInput style={s.big} keyboardType="number-pad" value={String(split || '')} onChangeText={(x) => setSplit(parseInt(x.replace(/\D/g, ''), 10) || 0)} />
                <View style={[s.chg, { backgroundColor: ok ? T.leafSoft : T.warnSoft }]}>
                  <Text style={{ fontWeight: '700', color: ok ? T.leaf : T.honeyText }}>UPI part</Text>
                  <Text style={{ fontSize: 20, fontWeight: '800', color: ok ? T.leaf : T.honeyText }}>{ok ? inr(t - split) : `Enter 1 to ${inr(t - 1)}`}</Text>
                </View>
              </Animated.View>
            )}
            <Press onPress={ok ? complete : undefined} style={[s.btn, !ok && { opacity: 0.35 }]}>
              <Text style={s.btnTx}>Complete sale · {inr(t)}</Text>
            </Press>
          </>
        )}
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
  mu: { fontSize: 13, color: T.muted }, nm: { fontSize: 15, fontWeight: '700', color: T.ink },
  pm: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 14 },
  pt: { width: '48%', borderWidth: 1.5, borderColor: T.line, backgroundColor: T.bg, borderRadius: 20, padding: 14, gap: 12 },
  ptOn: { borderColor: T.honey, backgroundColor: T.warnSoft },
  pic: { width: 40, height: 40, borderRadius: 14, backgroundColor: T.surface, alignItems: 'center', justifyContent: 'center' },
  ptTx: { fontSize: 15, fontWeight: '800', color: T.ink },
  ck: { position: 'absolute', top: 10, right: 10, width: 22, height: 22, borderRadius: 11, backgroundColor: T.honey, alignItems: 'center', justifyContent: 'center' },
  big: { borderWidth: 1, borderColor: T.line, backgroundColor: T.bg, color: T.ink, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 12, fontSize: 28, fontWeight: '800', marginBottom: 10 },
  chip: { borderWidth: 1, borderColor: T.line, backgroundColor: T.surface, borderRadius: 14, paddingVertical: 8, paddingHorizontal: 14 },
  chipTx: { fontSize: 13, fontWeight: '700', color: T.muted },
  chg: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10, padding: 12, paddingHorizontal: 14, borderRadius: 16, marginBottom: 14 },
  qr: { flexDirection: 'row', gap: 14, alignItems: 'center', marginBottom: 14 },
  qrBox: { backgroundColor: '#fff', padding: 8, borderRadius: 14, borderWidth: 1, borderColor: T.line },
  wait: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  waitTx: { fontSize: 13, fontWeight: '700', color: T.honeyText },
  pulse: { position: 'absolute', width: 10, height: 10, borderRadius: 5, backgroundColor: T.honey },
  pulseDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: T.honey },
  cardfx: { height: 110, borderRadius: 18, backgroundColor: T.bg, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', marginBottom: 14 },
  cd: { width: 120, height: 76, borderRadius: 12, backgroundColor: T.leaf, shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 10, shadowOffset: { width: 0, height: 8 } },
  cardTx: { position: 'absolute', bottom: 8, fontSize: 12, color: T.muted, fontWeight: '600' },
  btn: { backgroundColor: T.honey, borderRadius: 20, paddingVertical: 17, alignItems: 'center' },
  btnTx: { color: T.honeyInk, fontSize: 17, fontWeight: '800' },
  done: { alignItems: 'center', gap: 10, paddingVertical: 34 },
  tick: { width: 68, height: 68, borderRadius: 34, backgroundColor: T.leaf, alignItems: 'center', justifyContent: 'center' },
  dh: { fontSize: 24, fontWeight: '800', color: T.ink },
});
