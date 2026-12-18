import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { Surface } from 'react-native-paper';
import { formatInr } from '../../lib/format';
import { spacing } from '../../theme/design-tokens';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import { MfgIcon } from '../mfg-icons';

const DESK = { card: '#FFFFFF' };

type Point = { date: string; label: string; total: number };

function AnimatedBar({
  targetHeight,
  delay,
  isToday,
  total,
}: {
  targetHeight: number;
  delay: number;
  isToday: boolean;
  total: number;
}) {
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    anim.setValue(0);
    Animated.timing(anim, {
      toValue: 1,
      duration: 720,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [anim, delay, targetHeight]);

  const height = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [4, targetHeight],
  });

  return (
    <View style={styles.barCol}>
      {total > 0 && isToday ? (
        <Text style={styles.barValue} numberOfLines={1}>{formatInr(total)}</Text>
      ) : (
        <View style={styles.barValueSpacer} />
      )}
      <Animated.View
        style={[
          styles.bar,
          isToday ? styles.barToday : styles.barMuted,
          { height },
        ]}
      />
    </View>
  );
}

export function BillerSevenDaySalesChart({ points }: { points: Point[] }) {
  const todayKey = points[points.length - 1]?.date;
  const weekTotal = useMemo(() => points.reduce((s, p) => s + p.total, 0), [points]);
  const max = Math.max(...points.map((p) => p.total), 1);

  if (!points.length) return null;

  return (
    <View style={styles.section}>
      <View style={styles.headerRow}>
        <Text style={styles.sectionTitle}>7-DAY SALES</Text>
        <View style={styles.weekPill}>
          <MfgIcon name="trending" size={14} color={TRADE_DESK.forestDeep} />
          <Text style={styles.weekPillText}>{formatInr(weekTotal)}</Text>
        </View>
      </View>
      <Surface style={styles.card} elevation={0}>
        <View style={styles.sparkline}>
          {points.map((p, i) => {
            const prev = i > 0 ? points[i - 1].total : p.total;
            const isUp = p.total >= prev;
            if (i === 0) return null;
            return (
              <View
                key={`seg-${p.date}`}
                style={[
                  styles.sparkSeg,
                  {
                    left: `${((i - 0.5) / (points.length - 1)) * 100}%`,
                    backgroundColor: isUp ? '#86EFAC' : '#FECACA',
                    opacity: 0.35,
                  },
                ]}
              />
            );
          })}
        </View>
        <View style={styles.barsRow}>
          {points.map((point, index) => {
            const h = Math.max(8, Math.round((point.total / max) * 64));
            const isToday = point.date === todayKey;
            return (
              <View key={point.date} style={styles.col}>
                <AnimatedBar
                  targetHeight={h}
                  delay={index * 55}
                  isToday={isToday}
                  total={point.total}
                />
                <Text style={[styles.dayLabel, isToday && styles.dayLabelToday]} numberOfLines={1}>
                  {point.label}
                </Text>
              </View>
            );
          })}
        </View>
      </Surface>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginBottom: spacing.md },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
    color: TRADE_DESK.muted,
  },
  weekPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#E8F5E9',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  weekPillText: { fontSize: 12, fontWeight: '800', color: TRADE_DESK.forestDeep },
  card: {
    marginHorizontal: spacing.lg,
    padding: spacing.md,
    paddingTop: spacing.sm,
    borderRadius: 20,
    backgroundColor: DESK.card,
    overflow: 'hidden',
  },
  sparkline: { height: 4, marginBottom: spacing.sm, position: 'relative' },
  sparkSeg: {
    position: 'absolute',
    top: 0,
    width: '14%',
    height: 4,
    borderRadius: 2,
  },
  barsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    minHeight: 88,
  },
  col: { flex: 1, alignItems: 'center' },
  barCol: { alignItems: 'center', justifyContent: 'flex-end', width: '100%' },
  barValue: { fontSize: 9, fontWeight: '800', color: TRADE_DESK.forestDeep, marginBottom: 4 },
  barValueSpacer: { height: 14 },
  bar: { width: '68%', borderRadius: 8, minHeight: 4 },
  barToday: { backgroundColor: TRADE_DESK.forestDeep },
  barMuted: { backgroundColor: '#D1D5DB' },
  dayLabel: { fontSize: 10, fontWeight: '600', color: TRADE_DESK.muted, marginTop: 6 },
  dayLabelToday: { color: TRADE_DESK.forestDeep, fontWeight: '800' },
});
