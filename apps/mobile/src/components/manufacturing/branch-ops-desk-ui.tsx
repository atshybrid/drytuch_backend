import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { MfgIcon } from '../mfg-icons';
import { spacing } from '../../theme/design-tokens';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import { formatInr } from '../../lib/format';

export type BranchOpsDeskItem = {
  id: string;
  kind: 'MAINTENANCE' | 'HYGIENE';
  name: string;
  description?: string | null;
  status: 'NEVER' | 'OK' | 'DUE' | 'OVERDUE';
  dueDate?: string | null;
  daysUntilDue?: number | null;
  intervalDays?: number | null;
  requiresAmount?: boolean;
  requiresPhoto?: boolean;
  lastLog?: {
    eventDate: string;
    vendorName?: string | null;
    amountInr?: number | null;
  } | null;
};

function statusMeta(status: BranchOpsDeskItem['status']) {
  switch (status) {
    case 'OVERDUE':
      return { label: 'Overdue', bg: '#FFEBEE', fg: TRADE_DESK.alert };
    case 'DUE':
      return { label: 'Due today', bg: '#FFF8E1', fg: '#F57F17' };
    case 'OK':
      return { label: 'On track', bg: '#E8F5E9', fg: TRADE_DESK.forest };
    default:
      return { label: 'Not logged', bg: TRADE_DESK.surfaceMuted, fg: TRADE_DESK.muted };
  }
}

export function BranchOpsSummaryStrip({
  overdue,
  due,
  total,
}: {
  overdue: number;
  due: number;
  total: number;
}) {
  if (!total) {
    return (
      <View style={styles.summaryEmpty}>
        <MfgIcon name="info" size={20} color={TRADE_DESK.muted} />
        <Text style={styles.summaryEmptyText}>
          No tasks configured yet. Ask admin to add tools & cleaning items on web → Settings → Branch tools & hygiene.
        </Text>
      </View>
    );
  }
  return (
    <View style={styles.summaryRow}>
      <View style={styles.summaryPill}>
        <Text style={styles.summaryNum}>{total}</Text>
        <Text style={styles.summaryLbl}>Items</Text>
      </View>
      <View style={[styles.summaryPill, overdue > 0 && styles.summaryPillAlert]}>
        <Text style={[styles.summaryNum, overdue > 0 && { color: TRADE_DESK.alert }]}>{overdue}</Text>
        <Text style={styles.summaryLbl}>Overdue</Text>
      </View>
      <View style={[styles.summaryPill, due > 0 && styles.summaryPillWarn]}>
        <Text style={[styles.summaryNum, due > 0 && { color: '#F57F17' }]}>{due}</Text>
        <Text style={styles.summaryLbl}>Due</Text>
      </View>
    </View>
  );
}

export function BranchOpsDeskCard({
  item,
  onPress,
  onHistory,
}: {
  item: BranchOpsDeskItem;
  onPress: () => void;
  onHistory?: () => void;
}) {
  const st = statusMeta(item.status);
  const kindLabel = item.kind === 'HYGIENE' ? 'Hygiene' : 'Tools & service';
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.96 }]}
      accessibilityRole="button"
    >
      <View style={styles.cardTop}>
        <View style={styles.cardIcon}>
          <MfgIcon name={item.kind === 'HYGIENE' ? 'check' : 'cube'} size={22} color={TRADE_DESK.forest} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle} numberOfLines={2}>{item.name}</Text>
          <Text style={styles.cardKind}>{kindLabel}</Text>
        </View>
        <View style={[styles.statusChip, { backgroundColor: st.bg }]}>
          <Text style={[styles.statusChipText, { color: st.fg }]}>{st.label}</Text>
        </View>
      </View>
      {item.description ? (
        <Text style={styles.cardDesc} numberOfLines={2}>{item.description}</Text>
      ) : null}
      <View style={styles.cardMeta}>
        {item.lastLog ? (
          <Text style={styles.metaText}>
            Last: {item.lastLog.eventDate}
            {item.lastLog.vendorName ? ` · ${item.lastLog.vendorName}` : ''}
            {item.lastLog.amountInr != null ? ` · ${formatInr(item.lastLog.amountInr)}` : ''}
          </Text>
        ) : (
          <Text style={styles.metaMuted}>No record yet</Text>
        )}
        {item.dueDate && item.intervalDays ? (
          <Text style={styles.metaDue}>
            Next due {item.dueDate}
            {item.daysUntilDue != null && item.daysUntilDue > 0 ? ` (${item.daysUntilDue}d)` : ''}
          </Text>
        ) : null}
      </View>
      {onHistory ? (
        <Pressable onPress={onHistory} hitSlop={8} style={styles.historyLink}>
          <Text style={styles.historyLinkText}>View history</Text>
          <MfgIcon name="chevron-right" size={16} color={TRADE_DESK.forest} />
        </Pressable>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  summaryRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  summaryPill: {
    flex: 1,
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 14,
    paddingVertical: spacing.sm,
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
  },
  summaryPillAlert: { borderColor: '#FFCDD2' },
  summaryPillWarn: { borderColor: '#FFE082' },
  summaryNum: { fontSize: 20, fontWeight: '800', color: TRADE_DESK.text },
  summaryLbl: { fontSize: 11, fontWeight: '700', color: TRADE_DESK.muted, marginTop: 2 },
  summaryEmpty: {
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: TRADE_DESK.surfaceMuted,
    borderRadius: 14,
    marginBottom: spacing.md,
  },
  summaryEmptyText: { flex: 1, fontSize: 13, color: TRADE_DESK.muted, lineHeight: 18 },
  card: {
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 16,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
  },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  cardIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: TRADE_DESK.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { fontSize: 16, fontWeight: '800', color: TRADE_DESK.text },
  cardKind: { fontSize: 11, fontWeight: '700', color: TRADE_DESK.muted, marginTop: 2, textTransform: 'uppercase' },
  statusChip: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  statusChipText: { fontSize: 10, fontWeight: '800' },
  cardDesc: { fontSize: 13, color: TRADE_DESK.muted, marginTop: spacing.sm },
  cardMeta: { marginTop: spacing.sm, gap: 4 },
  metaText: { fontSize: 12, fontWeight: '600', color: TRADE_DESK.text },
  metaMuted: { fontSize: 12, color: TRADE_DESK.muted },
  metaDue: { fontSize: 11, fontWeight: '700', color: TRADE_DESK.earth },
  historyLink: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.sm, alignSelf: 'flex-start' },
  historyLinkText: { fontSize: 13, fontWeight: '700', color: TRADE_DESK.forest },
});
