import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { SkeletonBox, SkeletonLine } from '../ui/skeleton';
import { spacing } from '../../theme/design-tokens';
import { TRADE_DESK } from '../../theme/mfg-tokens';

const cardShadow = Platform.select({
  ios: { shadowColor: '#1F2A22', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8 },
  android: { elevation: 2 },
  default: {},
});

function BillCardSkeleton() {
  return (
    <View style={[styles.billCard, cardShadow]}>
      <View style={styles.billAccent} />
      <View style={styles.billBody}>
        <View style={styles.billTop}>
          <SkeletonBox width={44} height={44} borderRadius={14} />
          <View style={{ flex: 1, gap: 8 }}>
            <SkeletonLine width="55%" height={13} />
            <SkeletonLine width="40%" height={12} />
            <SkeletonLine width="70%" height={12} />
          </View>
          <SkeletonBox width={72} height={28} borderRadius={14} />
        </View>
        <SkeletonLine width="45%" height={11} style={{ marginTop: spacing.sm }} />
      </View>
    </View>
  );
}

export function OwnerSalesReportListSkeleton({ count = 6 }: { count?: number }) {
  return (
    <View style={styles.list}>
      <SkeletonLine width={120} height={16} style={{ marginHorizontal: spacing.lg, marginBottom: spacing.sm }} />
      {Array.from({ length: count }, (_, i) => (
        <BillCardSkeleton key={i} />
      ))}
    </View>
  );
}

export function OwnerSalesReportHeroSkeleton() {
  return (
    <View style={styles.hero}>
      <View style={styles.heroTop}>
        <SkeletonBox width="65%" height={28} borderRadius={999} />
        <SkeletonLine width={88} height={12} />
      </View>
      <SkeletonLine width={72} height={12} style={{ marginTop: spacing.md }} />
      <SkeletonBox width="55%" height={36} borderRadius={8} style={{ marginTop: 8 }} />
      <View style={styles.payRow}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={styles.payCell}>
            <SkeletonLine width={36} height={10} />
            <SkeletonBox width={56} height={14} borderRadius={6} style={{ marginTop: 6 }} />
          </View>
        ))}
      </View>
      <View style={styles.statsRow}>
        <View style={styles.statCell}>
          <SkeletonLine width={40} height={10} />
          <SkeletonBox width={32} height={16} borderRadius={6} style={{ marginTop: 6 }} />
        </View>
        <View style={styles.statCell}>
          <SkeletonLine width={28} height={10} />
          <SkeletonBox width={48} height={16} borderRadius={6} style={{ marginTop: 6 }} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
    backgroundColor: TRADE_DESK.forestDeep,
    borderRadius: 20,
    padding: spacing.lg,
    opacity: 0.92,
  },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  payRow: { flexDirection: 'row', marginTop: spacing.md, paddingTop: spacing.md, gap: spacing.sm },
  payCell: { flex: 1, alignItems: 'center' },
  statsRow: { flexDirection: 'row', marginTop: spacing.md, paddingTop: spacing.md, gap: spacing.lg },
  statCell: { flex: 1, alignItems: 'center' },
  list: { marginTop: spacing.md, paddingBottom: spacing.lg },
  billCard: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    flexDirection: 'row',
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
  },
  billAccent: { width: 4, backgroundColor: TRADE_DESK.heroAccent },
  billBody: { flex: 1, padding: spacing.md },
  billTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
});
