/**
 * PaymentSheet.tsx: step 4. Cash (received + change), UPI QR, card tap, split. Complete creates the bill.
 * Needs react-native-qrcode-svg for the UPI QR.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Dimensions, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, {
  useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming,
} from 'react-native-reanimated';
import { PosBottomSheet } from './PosBottomSheet';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from './pos-haptics';
import { Banknote, Check, CreditCard, Smartphone, Split } from './pos-icons';
import { Press, T, inr } from '../../ui/pos-primitives';
import { Bill, PayMode, TenderMode, nowLabel, usePos } from './store';

const TENDER_MODES: TenderMode[] = ['Cash', 'UPI', 'Card'];

function pickOtherMode(current: TenderMode, avoid: TenderMode): TenderMode {
  return TENDER_MODES.find((m) => m !== avoid) ?? (current === 'Cash' ? 'UPI' : 'Cash');
}

function SplitModePick({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: TenderMode;
  onChange: (m: TenderMode) => void;
  disabled?: TenderMode;
}) {
  return (
    <View style={{ marginBottom: 10 }}>
      <Text style={s.mu}>{label}</Text>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
        {TENDER_MODES.map((m) => {
          const off = disabled === m;
          const on = value === m;
          return (
            <Press
              key={m}
              onPress={off ? undefined : () => { Haptics.selectionAsync(); onChange(m); }}
              style={[s.chip, on && { backgroundColor: T.ink, borderColor: T.ink }, off && { opacity: 0.35 }]}
            >
              <Text style={[s.chipTx, on && { color: T.surface }]}>{m}</Text>
            </Press>
          );
        })}
      </View>
    </View>
  );
}

const MODES: { k: PayMode; label: string; Icon: any }[] = [
  { k: 'Cash', label: 'Cash', Icon: Banknote }, { k: 'UPI', label: 'UPI', Icon: Smartphone },
  { k: 'Card', label: 'Card', Icon: CreditCard }, { k: 'Split', label: 'Split', Icon: Split },
];
const SHEET_PAD = 16;
const MODE_GAP = 10;

function paymentTileWidth() {
  const inner = Dimensions.get('window').width - SHEET_PAD * 2;
  return Math.floor((inner - MODE_GAP) / 2);
}

function PaymentModeGrid({
  mode,
  onSelect,
}: {
  mode: PayMode;
  onSelect: (k: PayMode) => void;
}) {
  const tileW = useMemo(() => paymentTileWidth(), []);
  const rows = useMemo(() => [MODES.slice(0, 2), MODES.slice(2, 4)], []);

  return (
    <View style={s.pm}>
      {rows.map((row, ri) => (
        <View key={ri} style={s.pmRow}>
          {row.map(({ k, label, Icon }, ci) => {
            const on = mode === k;
            return (
              <Pressable
                key={k}
                onPress={() => {
                  void Haptics.selectionAsync();
                  onSelect(k);
                }}
                style={({ pressed }) => [
                  s.pt,
                  { width: tileW, marginRight: ci === 0 ? MODE_GAP : 0 },
                  on && s.ptOn,
                  pressed && s.ptPressed,
                ]}
              >
                <View style={[s.pic, on && s.picOn]}>
                  <Icon size={22} color={on ? T.honeyInk : T.leaf} />
                </View>
                <Text style={s.ptTx}>{label}</Text>
                {on ? (
                  <View style={s.ck}>
                    <Check size={13} color={T.honeyInk} strokeWidth={3} />
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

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

export function PaymentSheet({
  visible,
  onClose,
  onPaid,
  navigation,
  onOpenUpiCollect,
  upiDynamicQrEnabled = true,
  razorpayCheckoutEnabled = false,
}: {
  visible: boolean;
  onClose: () => void;
  onPaid: (b: Bill) => void | Promise<void>;
  navigation?: { navigate: (name: string, params?: object) => void };
  onOpenUpiCollect?: (amount: number, split?: Bill['split']) => void;
  upiDynamicQrEnabled?: boolean;
  razorpayCheckoutEnabled?: boolean;
}) {
  const { s: st, c } = usePos();
  const insets = useSafeAreaInsets();
  const t = c.total;
  const [mode, setMode] = useState<PayMode>('Cash');
  const [recv, setRecv] = useState(t);
  const [splitAmt, setSplitAmt] = useState(Math.round(t / 2 / 10) * 10);
  const [splitMode1, setSplitMode1] = useState<TenderMode>('Cash');
  const [splitMode2, setSplitMode2] = useState<TenderMode>('UPI');
  const [done, setDone] = useState<Bill | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!visible) return;
    setMode('Cash');
    setRecv(t);
    setSplitAmt(Math.round(t / 2 / 10) * 10);
    setSplitMode1('Cash');
    setSplitMode2('UPI');
    setDone(null);
    setSaving(false);
  }, [visible, t]);

  const splitRemainder = t - splitAmt;
  const splitOk =
    splitAmt > 0 && splitAmt < t && splitMode1 !== splitMode2 && splitRemainder > 0;

  const splitUpiAmount =
    splitMode1 === 'UPI' ? splitAmt : splitMode2 === 'UPI' ? splitRemainder : 0;
  const splitNeedsUpiCollect = mode === 'Split' && splitUpiAmount > 0;

  const ok =
    mode === 'Cash'
      ? recv >= t
      : mode === 'Split'
        ? splitOk
        : mode === 'UPI'
          ? true
          : true;

  const openUpiCollect = (amount: number, split?: Bill['split']) => {
    onClose();
    const params: Record<string, unknown> = { amount };
    if (split?.length) {
      params.paymentMode = 'Split';
      params.split = split;
    }
    if (onOpenUpiCollect) {
      onOpenUpiCollect(amount, split);
      return;
    }
    navigation?.navigate('UpiCollect', params);
  };

  const handlePrimaryPay = () => {
    if (mode === 'UPI') {
      openUpiCollect(t);
      return;
    }
    if (splitNeedsUpiCollect && splitOk) {
      openUpiCollect(splitUpiAmount, [
        { mode: splitMode1, amount: splitAmt },
        { mode: splitMode2, amount: splitRemainder },
      ]);
      return;
    }
    void complete();
  };

  const primaryLabel = () => {
    if (saving) return 'Saving bill…';
    const showQr = razorpayCheckoutEnabled || upiDynamicQrEnabled;
    if (mode === 'UPI') {
      return showQr ? `Show UPI QR · ${inr(t)}` : `Complete UPI · ${inr(t)}`;
    }
    if (splitNeedsUpiCollect && splitOk) {
      return showQr
        ? `Collect UPI · ${inr(splitUpiAmount)}`
        : `Complete UPI · ${inr(splitUpiAmount)}`;
    }
    return `Complete sale · ${inr(t)}`;
  };
  const complete = async () => {
    const bill: Bill = {
      no: `B-${st.nextNo}`, t: nowLabel(), c: st.cust.n, ph: st.cust.ph, m: mode, tot: t, sub: c.sub, disc: c.disc,
      dtype: st.disc.on ? st.disc.type : '', dval: st.disc.on ? st.disc.val : 0,
      lines: c.lines.map((l) => [l.it.id, l.q]),
      ...(mode === 'Cash' ? { recv, chg: recv - t } : {}),
      ...(mode === 'Split'
        ? {
            split: [
              { mode: splitMode1, amount: splitAmt },
              { mode: splitMode2, amount: splitRemainder },
            ],
          }
        : {}),
    };
    setSaving(true);
    try {
      await onPaid(bill);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setDone(bill);
    } catch {
      // parent shows Alert
    } finally {
      setSaving(false);
    }
  };

  return (
    <PosBottomSheet
      visible={visible}
      onClose={onClose}
      scrimClosable={!done}
      sheetStyle={[s.sheet, { paddingBottom: insets.bottom + 16, backgroundColor: T.surface, maxHeight: '92%' }]}
    >
        <View style={s.grab} />
        {done ? (
          <View style={s.done}>
            <View style={s.tick}><Check size={34} color="#fff" strokeWidth={3.4} /></View>
            <Text style={s.dh}>Sale complete</Text>
            <Text style={s.mu}>{done.no} · {inr(done.tot)} · {done.m}</Text>
          </View>
        ) : (
          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            <View style={s.sh}>
              <Text style={s.h3}>Payment</Text>
              <Text style={{ fontSize: 20, fontWeight: '800', color: T.ink }}>{inr(t)}</Text>
            </View>
            <PaymentModeGrid
              mode={mode}
              onSelect={(k) => {
                setMode(k);
              }}
            />

            {mode === 'Cash' && (
              <View>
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
              </View>
            )}
            {mode === 'UPI' ? (
              <View style={s.qr}>
                <Text style={s.mu}>
                  {razorpayCheckoutEnabled
                    ? 'Tap below for Razorpay QR. Customer scans with GPay / PhonePe / any UPI app.'
                    : upiDynamicQrEnabled
                      ? 'Tap below for Cashfree QR. If QR fails, attach the customer UPI success screenshot on the next screen.'
                      : 'Tap below — customer pays by UPI, then attach their success screenshot to complete the bill.'}
                </Text>
              </View>
            ) : null}
            {mode === 'Card' && <CardTap />}
            {mode === 'Split' && (
              <View>
                <SplitModePick
                  label="1st payment method"
                  value={splitMode1}
                  onChange={(m) => {
                    setSplitMode1(m);
                    if (splitMode2 === m) setSplitMode2(pickOtherMode(splitMode2, m));
                  }}
                />
                <Text style={s.nm}>Amount ({splitMode1})</Text>
                <TextInput
                  style={s.big}
                  keyboardType="number-pad"
                  value={String(splitAmt || '')}
                  onChangeText={(x) => setSplitAmt(parseInt(x.replace(/\D/g, ''), 10) || 0)}
                />
                <SplitModePick
                  label="2nd payment method"
                  value={splitMode2}
                  disabled={splitMode1}
                  onChange={setSplitMode2}
                />
                <View style={[s.chg, { backgroundColor: splitOk ? T.leafSoft : T.warnSoft }]}>
                  <Text style={{ fontWeight: '700', color: splitOk ? T.leaf : T.honeyText }}>
                    {splitMode2} part
                  </Text>
                  <Text style={{ fontSize: 20, fontWeight: '800', color: splitOk ? T.leaf : T.honeyText }}>
                    {splitOk ? inr(splitRemainder) : `Enter 1 to ${inr(t - 1)}`}
                  </Text>
                </View>
              </View>
            )}
            {mode === 'Split' && splitNeedsUpiCollect ? (
              <Text style={[s.mu, { marginBottom: 10 }]}>
                Includes UPI {inr(splitUpiAmount)} — opens UPI screen
                {razorpayCheckoutEnabled || upiDynamicQrEnabled
                  ? ' with QR'
                  : ' to attach payment screenshot'}{' '}
                before saving.
              </Text>
            ) : null}
            <Press onPress={ok && !saving ? handlePrimaryPay : undefined} style={[s.btn, (!ok || saving) && { opacity: 0.35 }]}>
              <Text style={s.btnTx}>{primaryLabel()}</Text>
            </Press>
          </ScrollView>
        )}
    </PosBottomSheet>
  );
}

const s = StyleSheet.create({
  sheet: { padding: 16, paddingTop: 10 },
  grab: { width: 40, height: 4, borderRadius: 2, backgroundColor: T.line, alignSelf: 'center', marginBottom: 14 },
  sh: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 12 },
  h3: { fontSize: 22, fontWeight: '800', color: T.ink },
  mu: { fontSize: 13, color: T.muted }, nm: { fontSize: 15, fontWeight: '700', color: T.ink },
  pm: { marginBottom: 14 },
  pmRow: { flexDirection: 'row', marginBottom: MODE_GAP },
  pt: {
    minHeight: 88,
    borderWidth: 1.5,
    borderColor: T.line,
    backgroundColor: T.bg,
    borderRadius: 20,
    padding: 14,
    position: 'relative',
  },
  ptOn: { borderColor: T.honey, backgroundColor: T.warnSoft },
  ptPressed: { opacity: 0.94, transform: [{ scale: 0.98 }] },
  pic: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  picOn: { backgroundColor: T.honey },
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
