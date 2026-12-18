import React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { CountUp, Press, T, inr } from '../ui';
import { SlideToAct } from './SlideToAct';
import { PaymentMix } from './PaymentMix';

interface Props {
  isOpen: boolean;
  openingCash: number;
  yesterdayClosed: number;
  openedAt?: string;
  dateLabel: string;
  drawer: number;
  mix: { cash: number; upi: number; card: number };
  onOpen: () => boolean | void | Promise<boolean | void>;
  onCountCash: () => void;
  onNewBill: () => void;
  onClose: () => void;
}

const CARD_SHADOW = Platform.select({
  ios: {
    shadowColor: '#0E1D15',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 20,
  },
  android: { elevation: 3 },
  default: {},
});

/** Counter card — white surface, forest green accents (matches branch desk theme). */
export function CounterHero(p: Props) {
  const pulse = useSharedValue(0);
  React.useEffect(() => {
    pulse.value = withRepeat(withTiming(1, { duration: 1800 }), -1, false);
  }, [pulse]);
  const ring = useAnimatedStyle(() => ({
    opacity: 1 - pulse.value,
    transform: [{ scale: 1 + pulse.value * 1.4 }],
  }));

  const statusDot = p.isOpen ? T.leaf : '#D97706';
  const statusLabel = p.isOpen
    ? 'Counter open · live'
    : `Today · ${p.dateLabel} · Not started`;

  return (
    <View style={s.hero}>
      <View style={s.accentWash} pointerEvents="none" />
      <View style={s.accentRing} pointerEvents="none" />

      <View style={s.hl}>
        <View style={s.dotWrap}>
          <View style={[s.dot, { backgroundColor: statusDot }]} />
          {p.isOpen ? <Animated.View style={[s.dot, s.pulseRing, ring, { backgroundColor: T.leaf }]} /> : null}
        </View>
        <Text style={s.hlt}>{statusLabel}</Text>
      </View>

      {!p.isOpen ? (
        <>
          <Text style={s.hb}>Open today&apos;s counter</Text>
          <Text style={s.hs}>
            Count the cash in your drawer, then slide to start. Billing unlocks after this.
          </Text>
          <View style={s.cash}>
            <View style={s.cb}>
              <Text style={s.cl}>Opening cash</Text>
              <CountUp to={p.openingCash} ms={700} style={s.cv} />
            </View>
            <View style={s.cb}>
              <Text style={s.cl}>Yesterday closed</Text>
              <Text style={s.cv}>{inr(p.yesterdayClosed)}</Text>
            </View>
          </View>
          <View style={{ marginTop: 16 }}>
            <SlideToAct label="Slide to open counter" onComplete={p.onOpen} tone="light" />
          </View>
          <Press onPress={p.onCountCash} style={s.primaryBtn}>
            <Text style={s.primaryBtnText}>Count cash drawer</Text>
          </Press>
        </>
      ) : (
        <>
          <Text style={[s.hs, { marginTop: 8 }]}>
            In drawer now · open since{' '}
            <Text style={s.hsStrong}>{p.openedAt ?? '--:--'}</Text>
          </Text>
          <CountUp to={p.drawer} ms={900} style={s.big} />
          <View style={{ marginTop: 14 }}>
            <PaymentMix mix={p.mix} />
          </View>
          <View style={s.acts}>
            <Press onPress={p.onNewBill} style={[s.primaryBtn, { flex: 1, marginTop: 0 }]}>
              <Text style={s.primaryBtnText}>New bill</Text>
            </Press>
            <Press onPress={p.onClose} style={s.secondaryBtn}>
              <Text style={s.secondaryBtnText}>Close counter</Text>
            </Press>
          </View>
        </>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  hero: {
    backgroundColor: T.surface,
    borderRadius: 24,
    padding: 18,
    borderWidth: 1,
    borderColor: T.line,
    overflow: 'hidden',
    ...CARD_SHADOW,
  },
  accentWash: {
    position: 'absolute',
    right: -48,
    top: -56,
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: T.leafSoft,
    opacity: 0.85,
  },
  accentRing: {
    position: 'absolute',
    left: -36,
    bottom: -40,
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 14,
    borderColor: T.leafSoft,
    opacity: 0.5,
  },
  hl: { flexDirection: 'row', alignItems: 'center', gap: 8, zIndex: 1 },
  dotWrap: { width: 12, height: 12, alignItems: 'center', justifyContent: 'center' },
  hlt: {
    color: T.muted,
    fontSize: 11,
    letterSpacing: 1.1,
    textTransform: 'uppercase',
    fontWeight: '700',
    flex: 1,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  pulseRing: { position: 'absolute' },
  hb: {
    color: T.ink,
    fontSize: 22,
    fontWeight: '800',
    marginTop: 12,
    marginBottom: 6,
    letterSpacing: -0.3,
    zIndex: 1,
  },
  hs: { color: T.muted, fontSize: 14, lineHeight: 20, zIndex: 1 },
  hsStrong: { color: T.ink, fontWeight: '800' },
  cash: { flexDirection: 'row', gap: 10, marginTop: 14, zIndex: 1 },
  cb: {
    flex: 1,
    backgroundColor: T.leafSoft,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: T.line,
  },
  cl: { color: T.muted, fontSize: 11, fontWeight: '600' },
  cv: { color: T.ink, fontSize: 17, fontWeight: '800', marginTop: 4 },
  big: {
    color: T.leaf,
    fontSize: 42,
    fontWeight: '800',
    letterSpacing: -1.2,
    marginTop: 6,
    zIndex: 1,
  },
  acts: { flexDirection: 'row', gap: 10, marginTop: 16, zIndex: 1 },
  primaryBtn: {
    marginTop: 12,
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: 'center',
    backgroundColor: T.leaf,
    zIndex: 1,
  },
  primaryBtnText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  secondaryBtn: {
    flex: 1,
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: 'center',
    backgroundColor: T.surface,
    borderWidth: 1.5,
    borderColor: T.line,
  },
  secondaryBtnText: { color: T.ink, fontWeight: '700', fontSize: 14 },
});
