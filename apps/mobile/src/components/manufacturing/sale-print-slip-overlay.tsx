import React, { useEffect } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { formatInr } from '../../lib/format';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import { spacing } from '../../theme/design-tokens';
import { MfgIcon } from '../mfg-icons';

export type SalePrintOverlayPhase = 'printing' | 'success' | 'error';

type Props = {
  visible: boolean;
  phase: SalePrintOverlayPhase;
  billNo?: string;
  amount: number;
  errorMessage?: string;
  onDismiss: () => void;
};

export function SalePrintSlipOverlay({ visible, phase, billNo, amount, errorMessage, onDismiss }: Props) {
  const slipY = useSharedValue(-200);
  const slipOpacity = useSharedValue(0);
  const printerPulse = useSharedValue(1);
  const [showSkip, setShowSkip] = React.useState(false);

  useEffect(() => {
    if (!visible || phase !== 'printing') {
      setShowSkip(false);
      return;
    }
    const t = setTimeout(() => setShowSkip(true), 12_000);
    return () => clearTimeout(t);
  }, [visible, phase]);

  useEffect(() => {
    if (!visible || phase !== 'printing') return;
    slipY.value = -200;
    slipOpacity.value = 0;
    slipY.value = withSequence(
      withTiming(0, { duration: 700, easing: Easing.out(Easing.cubic) }),
      withDelay(350, withTiming(130, { duration: 1100, easing: Easing.inOut(Easing.quad) })),
    );
    slipOpacity.value = withTiming(1, { duration: 400 });
    printerPulse.value = withRepeat(withSequence(withTiming(1.04, { duration: 520 }), withTiming(1, { duration: 520 })), -1);
  }, [visible, phase, slipY, slipOpacity, printerPulse]);

  const slipStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: slipY.value }],
    opacity: slipOpacity.value,
  }));

  const printerStyle = useAnimatedStyle(() => ({
    transform: [{ scale: phase === 'printing' ? printerPulse.value : 1 }],
  }));

  if (!visible) return null;

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onDismiss}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          {phase === 'printing' ? (
            <>
              <Animated.View style={[styles.printerBody, printerStyle]}>
                <View style={styles.printerSlot} />
                <MfgIcon name="printer" size={40} color={TRADE_DESK.forest} />
              </Animated.View>
              <Animated.View style={[styles.slip, slipStyle]}>
                <Text style={styles.slipBrand}>Gumasta</Text>
                <View style={styles.slipRule} />
                <Text style={styles.slipLine}>Retail receipt</Text>
                {billNo ? <Text style={styles.slipBillNo}>#{billNo}</Text> : null}
                <Text style={styles.slipAmount}>{formatInr(amount)}</Text>
                <View style={styles.slipRule} />
                <Text style={styles.slipMuted}>Printing…</Text>
              </Animated.View>
              <Animated.Text entering={FadeInDown.delay(200)} style={styles.status}>
                Sending to printer
              </Animated.Text>
              {showSkip ? (
                <Pressable onPress={onDismiss} style={[styles.dismissBtn, { marginTop: spacing.lg }]}>
                  <Text style={styles.dismissBtnText}>Bill saved — continue</Text>
                </Pressable>
              ) : null}
            </>
          ) : null}

          {phase === 'success' ? (
            <Animated.View entering={FadeIn} style={styles.resultBlock}>
              <View style={styles.successIcon}>
                <MfgIcon name="check" size={36} color="#fff" />
              </View>
              <Text style={styles.resultTitle}>Bill saved</Text>
              <Text style={styles.resultSub}>{formatInr(amount)} · Receipt printed</Text>
            </Animated.View>
          ) : null}

          {phase === 'error' ? (
            <Animated.View entering={FadeIn} style={styles.resultBlock}>
              <View style={styles.errorIcon}>
                <MfgIcon name="alert" size={32} color="#fff" />
              </View>
              <Text style={styles.resultTitle}>Bill saved</Text>
              <Text style={styles.resultSub}>Print failed — {errorMessage ?? 'check printer'}</Text>
              <Pressable onPress={onDismiss} style={styles.dismissBtn}>
                <Text style={styles.dismissBtnText}>Continue</Text>
              </Pressable>
            </Animated.View>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 18, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  card: {
    width: '100%',
    maxWidth: 320,
    minHeight: 360,
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 24,
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    overflow: 'hidden',
  },
  printerBody: {
    alignItems: 'center',
    marginBottom: spacing.sm,
    zIndex: 2,
  },
  printerSlot: {
    width: 120,
    height: 8,
    borderRadius: 4,
    backgroundColor: TRADE_DESK.border,
    marginBottom: 6,
  },
  slip: {
    position: 'absolute',
    top: 72,
    width: 200,
    backgroundColor: '#fff',
    borderRadius: 4,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
    zIndex: 1,
    alignItems: 'center',
  },
  slipBrand: { fontSize: 11, fontWeight: '800', color: TRADE_DESK.forest, letterSpacing: 1 },
  slipRule: { height: 1, backgroundColor: TRADE_DESK.divider, width: '100%', marginVertical: 8 },
  slipLine: { fontSize: 12, fontWeight: '600', color: TRADE_DESK.muted },
  slipBillNo: { fontSize: 13, fontWeight: '800', color: TRADE_DESK.text, marginTop: 4 },
  slipAmount: { fontSize: 22, fontWeight: '800', color: TRADE_DESK.text, marginTop: 6 },
  slipMuted: { fontSize: 11, color: TRADE_DESK.meta, marginTop: 4 },
  status: {
    marginTop: 200,
    fontSize: 15,
    fontWeight: '700',
    color: TRADE_DESK.text,
  },
  resultBlock: { alignItems: 'center', paddingTop: spacing.lg, gap: spacing.sm },
  successIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: TRADE_DESK.forest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: TRADE_DESK.alert,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resultTitle: { fontSize: 20, fontWeight: '800', color: TRADE_DESK.text },
  resultSub: { fontSize: 14, fontWeight: '600', color: TRADE_DESK.muted, textAlign: 'center' },
  dismissBtn: {
    marginTop: spacing.md,
    backgroundColor: TRADE_DESK.forest,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
  },
  dismissBtnText: { color: '#fff', fontWeight: '800', fontSize: 15 },
});
