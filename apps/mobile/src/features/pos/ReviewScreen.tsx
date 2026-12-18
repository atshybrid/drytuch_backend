/**
 * ReviewScreen.tsx: step 3. Swipe a line left to remove, optional discount (% or ₹), live total, then payment.
 * Needs react-native-gesture-handler (GestureHandlerRootView at the app root).
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, {
  FadeInDown, FadeOut, LinearTransition, interpolate, runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useIsFocused } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from './pos-haptics';
import { ArrowRight, ChevronLeft, Trash2, User } from './pos-icons';
import { formatLotNumberPrefix } from '../../lib/stock-lot-labels';
import { CountUp, Press, T, inr } from '../../ui/pos-primitives';
import { Art, Stepper } from './Art';
import { usePos } from './store';
import { PaymentSheet } from './PaymentSheet';
import { runCompleteSaleWithUi, usePosBridge } from './pos-bridge';
import { kickoffPosBillPrint } from './pos-print-kickoff';
import { posFeedback } from './pos-feedback';
import { usePosStepFeedback } from './use-pos-step-feedback';
import { useUpiDynamicQrEnabled } from '../../hooks/use-upi-dynamic-qr-enabled';
import {
  useMyRetailDiscountCoupons,
  type SaleDiscountCustomerContext,
} from '../../hooks/use-my-retail-discount-coupons';
import { posCustomerMobile10 } from './store';
import { formatInr } from '../../lib/format';
import { RetailCouponSelect } from '../../components/retail-coupon-select';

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
          <Art h={it.h} height={48} width={48} radius={14} jar={28} imageUri={it.imageUrl} />
          <View style={{ flex: 1 }}>
            <Text style={s.nm}>{it.n}</Text>
            <Text style={s.mu}>
              {formatLotNumberPrefix(it.batchLabel)}{it.z} · {inr(it.p)}
            </Text>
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
  const bridge = usePosBridge();
  const { s: st, d, c } = usePos();
  const [pay, setPay] = useState(false);
  const [couponError, setCouponError] = useState('');
  const [couponApplying, setCouponApplying] = useState(false);
  const paid = useRef(false);
  const focused = useIsFocused();
  const saleDiscountCustomer = useMemo((): SaleDiscountCustomerContext => {
    return {
      isWalkIn: Boolean(st.cust.walkin),
      partnerId: st.cust.partnerId,
      mobile: posCustomerMobile10(st.cust) || undefined,
    };
  }, [st.cust]);
  const { coupons: myCoupons, staffDiscountRequiresCustomer, reload: reloadMyCoupons } =
    useMyRetailDiscountCoupons(bridge.branchId, saleDiscountCustomer);
  const { upiDynamicQrEnabled, razorpayCheckoutEnabled, reload: reloadUpiDesk } =
    useUpiDynamicQrEnabled();
  usePosStepFeedback();
  useEffect(() => {
    if (pay) void reloadUpiDesk();
  }, [pay, reloadUpiDesk]);
  useEffect(() => {
    if (focused) void reloadMyCoupons();
  }, [focused, reloadMyCoupons]);
  useEffect(() => {
    if (!st.cust.walkin) return;
    if (!st.coupon.applied && !st.coupon.code.trim()) return;
    setCouponError('');
    d({ t: 'coupon', d: { code: '', applied: false, pct: 0, flat: 0 } });
  }, [st.cust.walkin, st.coupon.applied, st.coupon.code, d]);
  // Only when Review is visible — UPI collect clears cart while this screen stays mounted underneath.
  useEffect(() => {
    if (focused && c.count === 0 && !paid.current) navigation.goBack();
  }, [c.count, focused, navigation]);
  const w = st.cust.walkin;

  const couponAppliedLabel = useMemo(() => {
    if (!st.coupon.applied) return undefined;
    if (st.coupon.flat && st.coupon.flat > 0) return formatInr(st.coupon.flat);
    if (st.coupon.pct > 0) return `${st.coupon.pct}% off`;
    return undefined;
  }, [st.coupon.applied, st.coupon.flat, st.coupon.pct]);

  const applyDiscountCode = async (codeOverride: string) => {
    const raw = codeOverride.trim();
    if (!raw) return;
    d({ t: 'coupon', d: { code: codeOverride, applied: false, pct: 0, flat: 0 } });
    setCouponApplying(true);
    setCouponError('');
    try {
      const digits = st.cust.ph?.replace(/\D/g, '').slice(-10);
      const result = await bridge.validateDiscountCode(raw, {
        partnerId: st.cust.partnerId,
        mobile: digits || undefined,
      });
      d({ t: 'coupon', d: { code: result.code, applied: true, pct: result.pct, flat: result.flat ?? 0 } });
    } catch (e) {
      d({ t: 'coupon', d: { applied: false, pct: 0, flat: 0 } });
      setCouponError(e instanceof Error ? e.message : 'Code not valid');
    } finally {
      setCouponApplying(false);
    }
  };

  const clearCoupon = () => {
    setCouponError('');
    d({ t: 'coupon', d: { code: '', applied: false, pct: 0, flat: 0 } });
  };

  return (
    <View style={{ flex: 1, backgroundColor: T.bg, paddingTop: insets.top }}>
      <View style={s.hd}>
        <Press
          onPress={() => {
            Keyboard.dismiss();
            navigation.goBack();
          }}
          style={s.ib}
        >
          <ChevronLeft size={22} color={T.ink} strokeWidth={2.2} />
        </Press>
        <View style={{ flex: 1 }}><Text style={s.h1}>Review order</Text><Text style={s.mu}>{c.count} {c.count === 1 ? 'item' : 'items'} · {st.cust.n}</Text></View>
      </View>
      <View style={s.steps}>{[0, 1, 2, 3].map((i) => <StepBar key={i} on={i < (pay ? 4 : 3)} />)}</View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 140 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Animated.View entering={FadeInDown.springify()} style={s.card}>
          <View style={s.crow}>
            <View style={s.av}>{w ? <User size={18} color={T.leaf} /> : <Text style={s.avTx}>{st.cust.n[0]}</Text>}</View>
            <View style={{ flex: 1 }}><Text style={s.nm}>{st.cust.n}</Text><Text style={s.mu}>{st.cust.ph}{st.cust.due ? ` · ${inr(st.cust.due)} due` : ''}</Text></View>
            <Pressable
              onPress={() => {
                Keyboard.dismiss();
                navigation.navigate('PosHome', { changeCustomer: true });
              }}
            >
              <Text style={s.lnk}>Change</Text>
            </Pressable>
          </View>
        </Animated.View>

        {c.lines.map((l) => (
          <Line key={l.it.id} it={l.it} q={l.q} onSet={(n: number) => d({ t: 'qty', id: l.it.id, q: n })} onRemove={() => d({ t: 'qty', id: l.it.id, q: 0 })} />
        ))}
        <Text style={s.hint}>Swipe a line left to remove it</Text>

        <Animated.View entering={FadeInDown.delay(100).springify()} style={s.card}>
          <Text style={s.secTitle}>HQ discount code</Text>
          <Text style={s.mu}>
            {st.coupon.applied
              ? `${st.coupon.flat && st.coupon.flat > 0 ? formatInr(st.coupon.flat) : `${st.coupon.pct}%`} on bill total`
              : 'Tap a coupon below — applies on the bill total'}
          </Text>
          <RetailCouponSelect
            variant="pos"
            coupons={myCoupons}
            applied={st.coupon.applied}
            appliedLabel={couponAppliedLabel}
            applying={couponApplying}
            error={couponError}
            staffDiscountRequiresCustomer={staffDiscountRequiresCustomer}
            onSelect={(code) => void applyDiscountCode(code)}
            onClear={clearCoupon}
          />
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(180).springify()} style={s.card}>
          <View style={s.r}><Text style={s.mu2}>Subtotal · {c.count} {c.count === 1 ? 'item' : 'items'}</Text><Text style={s.rb}>{inr(c.sub)}</Text></View>
          {c.disc > 0 && (
            <Animated.View entering={FadeInDown} layout={LinearTransition} style={s.r}>
              <Text style={s.mu2}>
                Discount
                {st.coupon.applied
                  ? st.coupon.flat && st.coupon.flat > 0
                    ? ` (code ${formatInr(st.coupon.flat)})`
                    : ` (code ${st.coupon.pct}%)`
                  : ''}
              </Text>
              <Text style={[s.rb, { color: T.leaf }]}>−{inr(c.disc)}</Text>
            </Animated.View>
          )}
          <View style={s.tot}><Text style={s.totL}>Total</Text><CountUp to={c.total} ms={450} style={s.totV} /></View>
        </Animated.View>
      </ScrollView>
      <View
        style={[s.foot, { paddingBottom: insets.bottom + 12 }]}
        pointerEvents={pay ? 'none' : 'auto'}
      >
        <Pressable
          onPress={() => {
            Keyboard.dismiss();
            setPay(true);
            void posFeedback('tap');
          }}
          style={({ pressed }) => [s.btn, pressed && { opacity: 0.94 }]}
        >
          <Text style={s.btnTx}>Choose payment · {inr(c.total)}</Text>
          <ArrowRight size={18} color={T.honeyInk} strokeWidth={2.6} />
        </Pressable>
      </View>
      <PaymentSheet
        visible={pay}
        onClose={() => setPay(false)}
        navigation={navigation}
        upiDynamicQrEnabled={upiDynamicQrEnabled}
        razorpayCheckoutEnabled={razorpayCheckoutEnabled}
        onOpenUpiCollect={(amount, split) => {
          setPay(false);
          navigation.navigate('UpiCollect', {
            amount,
            ...(split?.length ? { paymentMode: 'Split', split } : {}),
          });
        }}
        onPaid={async (bill) => {
          const saved = await runCompleteSaleWithUi(bridge, bill);
          paid.current = true;
          d({ t: 'complete', bill: saved });
          kickoffPosBillPrint(bridge, saved.no, saved.apiPayload);
          setPay(false);
          void posFeedback('success');
          navigation.replace('Print', { no: saved.no });
        }}
      />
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
  foot: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingTop: 12,
    backgroundColor: T.bg,
    borderTopWidth: 1,
    borderTopColor: T.line,
    zIndex: 40,
    elevation: 12,
  },
  btn: { backgroundColor: T.honey, borderRadius: 20, paddingVertical: 17, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  btnTx: { color: T.honeyInk, fontSize: 17, fontWeight: '800' },
  secTitle: { fontSize: 15, fontWeight: '800', color: T.ink, marginBottom: 4 },
  codeRow: { flexDirection: 'row', gap: 8, marginTop: 10, alignItems: 'center' },
  codeInput: {
    flex: 1,
    height: 46,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    paddingHorizontal: 14,
    fontSize: 16,
    fontWeight: '700',
    color: T.ink,
    backgroundColor: T.bg,
  },
  applyBtn: {
    height: 46,
    paddingHorizontal: 16,
    borderRadius: 14,
    backgroundColor: T.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyBtnTx: { color: '#fff', fontSize: 14, fontWeight: '800' },
  errTx: { marginTop: 8, fontSize: 13, fontWeight: '600', color: T.bad },
  myCouponBlock: { marginTop: 10, marginBottom: 4 },
  myCouponLabel: { fontSize: 12, fontWeight: '600', color: T.muted, marginBottom: 8 },
  myCouponScroll: { flexDirection: 'row', gap: 8, paddingRight: 4 },
  myCouponChip: {
    minWidth: 112,
    maxWidth: 160,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: T.leaf,
    backgroundColor: T.leafSoft,
  },
  myCouponPct: { fontSize: 14, fontWeight: '800', color: T.leaf },
  myCouponCode: { fontSize: 11, fontWeight: '700', color: T.ink, marginTop: 2, letterSpacing: 0.5 },
  myCouponHint: { fontSize: 10, color: T.muted, marginTop: 4 },
  walkInDiscountHint: { fontSize: 12, lineHeight: 17, color: T.muted, marginTop: 10, marginBottom: 4 },
});
