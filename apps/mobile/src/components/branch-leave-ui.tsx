import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { TRADE_DESK } from '../theme/mfg-tokens';
import { spacing } from '../theme/design-tokens';
import { StockStatusBadge } from './stock-ui';

export type LeaveRequestRow = {
  id: string;
  status: string;
  fromDate: string;
  toDate: string;
  days: number;
  reason?: string | null;
  leaveTypeName?: string;
  employeeName?: string;
  employeeCode?: string;
};

const STATUS_TONE: Record<string, string> = {
  PENDING: '#B45309',
  APPROVED: '#15803d',
  REJECTED: '#b91c1c',
};

export function LeaveBalanceGrid({
  balances,
}: {
  balances: Array<{ remaining: number; leaveType: { name: string } }>;
}) {
  if (!balances.length) {
    return (
      <Text style={styles.emptyHint}>No leave balance yet — HR may allot annual days on web.</Text>
    );
  }
  return (
    <View style={styles.balanceGrid}>
      {balances.map((b, i) => (
        <View key={i} style={styles.balanceCard}>
          <Text style={styles.balanceLabel} numberOfLines={2}>{b.leaveType.name}</Text>
          <Text style={styles.balanceValue}>{Number(b.remaining)}</Text>
          <Text style={styles.balanceSub}>days left</Text>
        </View>
      ))}
    </View>
  );
}

export function LeaveRequestCard({
  row,
  onPress,
  showEmployee,
}: {
  row: LeaveRequestRow;
  onPress?: () => void;
  showEmployee?: boolean;
}) {
  const tone = STATUS_TONE[row.status] ?? TRADE_DESK.muted;
  const from = row.fromDate.slice(0, 10);
  const to = row.toDate.slice(0, 10);
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.card, pressed && onPress ? styles.cardPressed : null]}
    >
      <View style={styles.cardTop}>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle}>{row.leaveTypeName ?? 'Leave'}</Text>
          {showEmployee && row.employeeName ? (
            <Text style={styles.cardMeta}>
              {row.employeeName}
              {row.employeeCode ? ` · ${row.employeeCode}` : ''}
            </Text>
          ) : null}
          <Text style={styles.cardMeta}>
            {from} → {to} · {row.days} day{row.days === 1 ? '' : 's'}
          </Text>
          {row.reason ? (
            <Text style={styles.cardReason} numberOfLines={2}>{row.reason}</Text>
          ) : null}
        </View>
        <StockStatusBadge status={row.status} />
      </View>
      {onPress && row.status === 'PENDING' ? (
        <Text style={[styles.actionHint, { color: tone }]}>Tap to review</Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  emptyHint: { fontSize: 13, color: TRADE_DESK.muted, paddingHorizontal: spacing.lg },
  balanceGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.md,
  },
  balanceCard: {
    width: '47%',
    flexGrow: 1,
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    padding: 12,
  },
  balanceLabel: { fontSize: 11, fontWeight: '600', color: TRADE_DESK.muted },
  balanceValue: { fontSize: 26, fontWeight: '800', color: TRADE_DESK.forest, marginTop: 4 },
  balanceSub: { fontSize: 10, color: TRADE_DESK.meta, marginTop: 2 },
  card: {
    marginHorizontal: spacing.lg,
    marginBottom: 10,
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    padding: 14,
  },
  cardPressed: { opacity: 0.92 },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  cardTitle: { fontSize: 15, fontWeight: '800', color: TRADE_DESK.text },
  cardMeta: { fontSize: 12, color: TRADE_DESK.muted, marginTop: 4 },
  cardReason: { fontSize: 12, color: TRADE_DESK.text, marginTop: 6, fontStyle: 'italic' },
  actionHint: { fontSize: 11, fontWeight: '700', marginTop: 10 },
});
