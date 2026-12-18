import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { MfgIcon } from '../mfg-icons';
import { formatInr } from '../../lib/format';
import { spacing } from '../../theme/design-tokens';
import { TRADE_DESK } from '../../theme/mfg-tokens';

export type OwnerInboxHeaderProps = {
  companyLabel: string;
  totalPending: number;
  counts: {
    expenses: number;
    stockRequests: number;
    icPos: number;
    todayBills: number;
    todaySales: number;
  };
};

export function OwnerInboxHeader({ companyLabel, totalPending, counts }: OwnerInboxHeaderProps) {
  return (
    <View style={styles.wrap}>
      <View style={styles.hero}>
        <View style={styles.heroTop}>
          <View style={styles.scopePill}>
            <MfgIcon name="inbox" size={14} color="#C8E6D4" />
            <Text style={styles.scopePillText} numberOfLines={1}>{companyLabel}</Text>
          </View>
          <Text style={styles.heroDates}>
            {totalPending > 0 ? `${totalPending} need you` : 'All clear'}
          </Text>
        </View>
        <Text style={styles.heroLabel}>Today&apos;s retail sales</Text>
        <Text style={styles.heroAmount}>{formatInr(counts.todaySales)}</Text>
        <View style={styles.payRow}>
          <View style={styles.payCell}>
            <Text style={styles.payLbl}>Bills</Text>
            <Text style={styles.payVal}>{counts.todayBills}</Text>
          </View>
          <View style={styles.payDivider} />
          <View style={styles.payCell}>
            <Text style={styles.payLbl}>Expenses</Text>
            <Text style={styles.payVal}>{counts.expenses}</Text>
          </View>
          <View style={styles.payDivider} />
          <View style={styles.payCell}>
            <Text style={styles.payLbl}>Stock req.</Text>
            <Text style={styles.payVal}>{counts.stockRequests}</Text>
          </View>
          <View style={styles.payDivider} />
          <View style={styles.payCell}>
            <Text style={styles.payLbl}>IC PO</Text>
            <Text style={styles.payVal}>{counts.icPos}</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: spacing.lg, marginTop: spacing.sm },
  hero: {
    backgroundColor: TRADE_DESK.forest,
    borderRadius: 20,
    padding: spacing.lg,
  },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing.sm },
  scopePill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  scopePillText: { flex: 1, fontSize: 11, fontWeight: '700', color: '#E8F5EE' },
  heroDates: { fontSize: 11, fontWeight: '600', color: 'rgba(255,255,255,0.7)' },
  heroLabel: { fontSize: 12, fontWeight: '700', color: 'rgba(255,255,255,0.75)', marginTop: spacing.md },
  heroAmount: { fontSize: 30, fontWeight: '800', color: '#fff', letterSpacing: -0.5 },
  payRow: {
    flexDirection: 'row',
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.2)',
  },
  payCell: { flex: 1, alignItems: 'center' },
  payDivider: { width: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.2)' },
  payLbl: { fontSize: 9, fontWeight: '700', color: 'rgba(255,255,255,0.7)', textAlign: 'center' },
  payVal: { fontSize: 13, fontWeight: '800', color: '#fff', marginTop: 4 },
});
