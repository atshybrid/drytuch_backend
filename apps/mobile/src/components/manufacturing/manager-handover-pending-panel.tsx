import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import { spacing } from '../../theme/design-tokens';
import { MfgIcon } from '../mfg-icons';

type Props = {
  branchName?: string;
  pendingDate?: string | null;
  onGoDashboard?: () => void;
  onRefresh?: () => void;
  refreshing?: boolean;
};

export function ManagerHandoverPendingPanel({
  branchName,
  pendingDate,
  onGoDashboard,
  onRefresh,
  refreshing,
}: Props) {
  const pulse = useRef(new Animated.Value(0)).current;
  const dot1 = useRef(new Animated.Value(0.3)).current;
  const dot2 = useRef(new Animated.Value(0.3)).current;
  const dot3 = useRef(new Animated.Value(0.3)).current;
  const floatY = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 1400, easing: Easing.out(Easing.ease), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 1400, easing: Easing.in(Easing.ease), useNativeDriver: true }),
      ]),
    );
    const floatLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(floatY, { toValue: -6, duration: 1200, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(floatY, { toValue: 0, duration: 1200, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    const dotWave = (v: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(v, { toValue: 1, duration: 380, useNativeDriver: true }),
          Animated.timing(v, { toValue: 0.25, duration: 380, useNativeDriver: true }),
        ]),
      );
    pulseLoop.start();
    floatLoop.start();
    dotWave(dot1, 0).start();
    dotWave(dot2, 180).start();
    dotWave(dot3, 360).start();
    return () => {
      pulse.stopAnimation();
      floatY.stopAnimation();
      dot1.stopAnimation();
      dot2.stopAnimation();
      dot3.stopAnimation();
    };
  }, [dot1, dot2, dot3, floatY, pulse]);

  const ringScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.22] });
  const ringOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0] });

  const dateLine = pendingDate ? `Handover · ${pendingDate}` : 'Cash handover submitted';

  return (
    <View style={styles.root}>
      <View style={styles.hero}>
        <Animated.View
          style={[
            styles.pulseRing,
            { transform: [{ scale: ringScale }], opacity: ringOpacity },
          ]}
        />
        <Animated.View style={[styles.iconWrap, { transform: [{ translateY: floatY }] }]}>
          <MfgIcon name="shield" size={36} color="#B45309" />
        </Animated.View>
      </View>

      <View style={styles.badge}>
        <Text style={styles.badgeText}>MANAGER APPROVAL PENDING</Text>
      </View>

      <Text style={styles.title}>Waiting for branch manager</Text>
      <Text style={styles.body}>
        {dateLine}. Billing stays locked until your manager approves in{' '}
        <Text style={styles.em}>Biller counters</Text>
        {branchName ? ` (${branchName})` : ''}.
      </Text>

      <View style={styles.dotsRow}>
        {[dot1, dot2, dot3].map((d, i) => (
          <Animated.View key={i} style={[styles.dot, { opacity: d, transform: [{ scale: d }] }]} />
        ))}
      </View>

      {onRefresh ? (
        <Pressable
          onPress={onRefresh}
          disabled={refreshing}
          style={({ pressed }) => [styles.refreshBtn, pressed && styles.pressed]}
        >
          <Text style={styles.refreshLabel}>{refreshing ? 'Checking…' : 'Refresh status'}</Text>
        </Pressable>
      ) : null}

      {onGoDashboard ? (
        <Pressable onPress={onGoDashboard} style={styles.dashboardLink}>
          <Text style={styles.dashboardLabel}>Go to Dashboard</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: TRADE_DESK.bg,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl * 2,
    alignItems: 'center',
  },
  hero: {
    width: 120,
    height: 120,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  pulseRing: {
    position: 'absolute',
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: '#F59E0B',
  },
  iconWrap: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: '#FFF7ED',
    borderWidth: 2,
    borderColor: '#FDBA74',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    backgroundColor: '#FFEDD5',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    marginBottom: spacing.md,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
    color: '#C2410C',
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: TRADE_DESK.text,
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
  body: {
    fontSize: 15,
    lineHeight: 22,
    color: TRADE_DESK.muted,
    textAlign: 'center',
    maxWidth: 320,
  },
  em: { fontWeight: '800', color: '#B45309' },
  dotsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: spacing.xl,
    marginBottom: spacing.lg,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#EA580C',
  },
  refreshBtn: {
    paddingVertical: 14,
    paddingHorizontal: 28,
    borderRadius: 12,
    backgroundColor: TRADE_DESK.forestDeep,
    minWidth: 200,
    alignItems: 'center',
  },
  refreshLabel: { color: '#fff', fontWeight: '800', fontSize: 16 },
  pressed: { opacity: 0.88 },
  dashboardLink: { marginTop: spacing.lg, padding: spacing.sm },
  dashboardLabel: { color: TRADE_DESK.primary, fontWeight: '800', fontSize: 15 },
});

type CounterClosedPanelProps = {
  onGoDashboard?: () => void;
  /** Manager desk — counter optional for billing */
  managerDesk?: boolean;
  variant?: 'closed' | 'not_started' | 'handover';
};

/** Biller counter gate — not the same as manager pending approval. */
export function CounterClosedForTodayPanel({
  onGoDashboard,
  managerDesk = false,
  variant = 'closed',
}: CounterClosedPanelProps) {
  const title =
    variant === 'handover'
      ? 'Finish previous shift'
      : variant === 'not_started'
        ? 'Open counter to bill'
        : 'Counter closed for today';
  const body =
    variant === 'handover'
      ? 'Yesterday’s counter is still open. Complete cash handover, then start today’s session.'
      : variant === 'not_started'
        ? managerDesk
          ? 'Billers need an open counter. As manager you can bill from Dashboard → New sale, or open a counter for cash tracking.'
          : 'Start today’s counter on Dashboard (opening cash), then return to Bill tab.'
        : managerDesk
          ? 'Branch biller shift is closed. You can still bill as manager without reopening their counter.'
          : 'Shift handover is done. Open a new counter on Dashboard when you start selling again.';

  return (
    <View style={[styles.root, { justifyContent: 'center', paddingTop: 0 }]}>
      <View style={[styles.iconWrap, { marginBottom: spacing.lg }]}>
        <MfgIcon name="sale" size={36} color={TRADE_DESK.forestDeep} />
      </View>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.body}>{body}</Text>
      {onGoDashboard ? (
        <Pressable onPress={onGoDashboard} style={[styles.refreshBtn, { marginTop: spacing.xl }]}>
          <Text style={styles.refreshLabel}>
            {variant === 'handover' ? 'Cash handover' : 'Go to Dashboard'}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
