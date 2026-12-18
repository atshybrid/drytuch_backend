import React from 'react';
import { Alert, Image, ScrollView, StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, Chip, Text, useTheme } from 'react-native-paper';
import { ManagerBottomSheet } from './manufacturing/branch-manager-dashboard';
import { formatInr } from '../lib/format';
import { resolvePublicUrl } from '../lib/media-url';
import type { BillerCounterCard, CounterScope } from '../hooks/use-manager-biller-counters';
import { spacing } from '../theme/design-tokens';
import { TRADE_DESK } from '../theme/mfg-tokens';
import { MfgIcon } from './mfg-icons';

function formatTime(iso: string | null) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Kolkata',
    });
  } catch {
    return '—';
  }
}

function formatShiftDate(iso: string) {
  if (!iso) return '—';
  try {
    const d = new Date(`${iso.slice(0, 10)}T12:00:00+05:30`);
    return d.toLocaleDateString('en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Kolkata',
    });
  } catch {
    return iso;
  }
}

function CounterHandoverCard({
  card,
  onApprove,
  onReject,
  busy,
}: {
  card: BillerCounterCard;
  onApprove: () => void;
  onReject: () => void;
  busy?: boolean;
}) {
  const theme = useTheme();
  const pending = card.status === 'CLOSED_PENDING';
  const handover = card.actualCash ?? card.expectedCash ?? card.shiftTotals.netHandoverCash ?? 0;
  const expected = card.expectedCash ?? card.shiftTotals.expectedCashInDrawer ?? 0;
  const variance =
    card.actualCash != null && card.expectedCash != null
      ? card.actualCash - card.expectedCash
      : null;

  const confirmReject = () => {
    Alert.alert(
      'Reject handover?',
      `${card.operatorName} must count cash again and submit a new handover from their dashboard.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Reject', style: 'destructive', onPress: onReject },
      ],
    );
  };

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        {card.operatorPhotoUrl ? (
          <Image source={{ uri: resolvePublicUrl(card.operatorPhotoUrl) }} style={styles.avatar} />
        ) : (
          <View style={[styles.avatar, styles.avatarFallback]}>
            <Text style={styles.avatarInitials}>{card.operatorInitials}</Text>
          </View>
        )}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.billerName} numberOfLines={1}>{card.operatorName}</Text>
          {card.employeeCode ? (
            <Text style={styles.billerMeta}>ID {card.employeeCode}</Text>
          ) : (
            <Text style={styles.billerMeta}>{card.counterNo}</Text>
          )}
          <Text style={styles.shiftDate}>{formatShiftDate(card.businessDate)}</Text>
        </View>
        {pending ? (
          <View style={styles.pendingPill}>
            <Text style={styles.pendingPillText}>Awaiting you</Text>
          </View>
        ) : (
          <Chip compact>{card.status}</Chip>
        )}
      </View>

      <View style={styles.timeRow}>
        <View style={styles.timeCell}>
          <Text style={styles.timeLbl}>Opened</Text>
          <Text style={styles.timeVal}>{formatTime(card.openedAt)}</Text>
        </View>
        <MfgIcon name="chevron-right" size={16} color={TRADE_DESK.muted} />
        <View style={styles.timeCell}>
          <Text style={styles.timeLbl}>Closed</Text>
          <Text style={styles.timeVal}>{formatTime(card.closedAt)}</Text>
        </View>
        <View style={styles.timeCell}>
          <Text style={styles.timeLbl}>Duration</Text>
          <Text style={styles.timeVal}>{card.durationLabel}</Text>
        </View>
      </View>

      <View style={styles.handoverHero}>
        <Text style={styles.handoverLbl}>Cash handover (counted)</Text>
        <Text style={styles.handoverAmt}>{formatInr(handover)}</Text>
        <Text style={styles.handoverHint}>
          Expected in drawer {formatInr(expected)}
          {variance != null && variance !== 0
            ? ` · Variance ${variance > 0 ? '+' : ''}${formatInr(variance)}`
            : ''}
        </Text>
      </View>

      <Text style={styles.salesSectionTitle}>Shift sales (this counter)</Text>
      <View style={styles.salesGrid}>
        {[
          { label: 'Cash', val: card.shiftTotals.cashSales, tint: '#E8F5E9' },
          { label: 'UPI', val: card.shiftTotals.upiSales, tint: '#F3E5F5' },
          { label: 'Card', val: card.shiftTotals.cardSales, tint: '#E3F2FD' },
          { label: 'Total', val: card.shiftTotals.totalSales, tint: '#FFF8E1' },
        ].map((row) => (
          <View key={row.label} style={[styles.salesCell, { backgroundColor: row.tint }]}>
            <Text style={styles.salesLbl}>{row.label}</Text>
            <Text style={styles.salesVal}>{formatInr(row.val)}</Text>
          </View>
        ))}
      </View>
      <Text style={styles.salesFoot}>
        {card.shiftTotals.billCount} bill{card.shiftTotals.billCount === 1 ? '' : 's'}
        {card.shiftTotals.cashExpenses > 0
          ? ` · Cash expenses ${formatInr(card.shiftTotals.cashExpenses)}`
          : ''}
        {card.shiftTotals.returns > 0 ? ` · Returns ${formatInr(card.shiftTotals.returns)}` : ''}
      </Text>

      {pending ? (
        <View style={styles.actions}>
          <Button
            mode="outlined"
            textColor={theme.colors.error}
            onPress={confirmReject}
            disabled={busy}
            style={styles.actionBtn}
          >
            Reject
          </Button>
          <Button mode="contained" onPress={onApprove} loading={busy} disabled={busy} style={styles.actionBtn}>
            Approve handover
          </Button>
        </View>
      ) : null}
    </View>
  );
}

export function BillerCountersSheet({
  visible,
  onClose,
  scope,
  counters,
  pendingCount,
  loading,
  onChangeScope,
  onApprove,
  onReject,
  actionBusyId,
}: {
  visible: boolean;
  onClose: () => void;
  scope: CounterScope;
  counters: BillerCounterCard[];
  pendingCount: number;
  loading: boolean;
  onChangeScope: (s: CounterScope) => void;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
  actionBusyId?: string | null;
}) {
  const theme = useTheme();
  const tabs: Array<{ key: CounterScope; label: string; badge?: number }> = [
    { key: 'pending', label: 'Pending', badge: pendingCount },
    { key: 'today', label: 'Today' },
    { key: 'all', label: 'All' },
  ];

  return (
    <ManagerBottomSheet
      visible={visible}
      title="Biller cash handover"
      subtitle="Approve drawer cash after biller closes counter — not bank deposit (accounts approves transfers on web)"
      onClose={onClose}
    >
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tabs}
      >
        {tabs.map((t) => {
          const active = scope === t.key;
          return (
            <Chip
              key={t.key}
              selected={active}
              onPress={() => onChangeScope(t.key)}
              mode={active ? 'flat' : 'outlined'}
              style={active ? { backgroundColor: theme.colors.primaryContainer } : undefined}
            >
              {t.label}{t.badge != null && t.badge > 0 ? ` (${t.badge})` : ''}
            </Chip>
          );
        })}
      </ScrollView>

      <View style={styles.list}>
        {loading ? (
          <ActivityIndicator style={{ marginVertical: spacing.xl }} />
        ) : !counters.length ? (
          <Text variant="bodyMedium" style={styles.empty}>
            {scope === 'pending'
              ? 'No biller handovers waiting for approval. This list fills when a biller closes counter and submits cash handover (status CLOSED_PENDING). If a biller also has branch manager login, they must not approve their own handover — another manager approves here.'
              : 'No counters in this view.'}
          </Text>
        ) : (
          counters.map((c) => (
            <CounterHandoverCard
              key={c.id}
              card={c}
              busy={actionBusyId === c.id}
              onApprove={() => onApprove(c.id)}
              onReject={() => onReject(c.id)}
            />
          ))
        )}
      </View>
    </ManagerBottomSheet>
  );
}

export const BILLER_COUNTERS_ATTENTION_SCREEN = 'BillerCounters';

const styles = StyleSheet.create({
  tabs: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  list: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
  },
  empty: {
    textAlign: 'center',
    color: TRADE_DESK.muted,
    paddingVertical: spacing.xl,
  },
  card: {
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 16,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
  },
  avatarFallback: {
    backgroundColor: TRADE_DESK.heroBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    fontWeight: '800',
    fontSize: 18,
    color: TRADE_DESK.forest,
  },
  billerName: {
    fontSize: 17,
    fontWeight: '800',
    color: TRADE_DESK.text,
  },
  billerMeta: {
    fontSize: 12,
    fontWeight: '600',
    color: TRADE_DESK.muted,
    marginTop: 2,
  },
  shiftDate: {
    fontSize: 13,
    fontWeight: '600',
    color: TRADE_DESK.text,
    marginTop: 4,
  },
  pendingPill: {
    backgroundColor: '#FFF3E0',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  pendingPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#E65100',
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    backgroundColor: TRADE_DESK.bg,
    borderRadius: 12,
  },
  timeCell: { flex: 1, alignItems: 'center' },
  timeLbl: { fontSize: 10, fontWeight: '700', color: TRADE_DESK.muted, textTransform: 'uppercase' },
  timeVal: { fontSize: 14, fontWeight: '700', color: TRADE_DESK.text, marginTop: 2 },
  handoverHero: {
    marginTop: spacing.md,
    backgroundColor: TRADE_DESK.forest,
    borderRadius: 14,
    padding: spacing.md,
  },
  handoverLbl: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
    color: 'rgba(255,255,255,0.8)',
    textTransform: 'uppercase',
  },
  handoverAmt: {
    fontSize: 34,
    fontWeight: '800',
    color: '#fff',
    marginTop: 4,
  },
  handoverHint: {
    fontSize: 12,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.9)',
    marginTop: 6,
  },
  salesSectionTitle: {
    marginTop: spacing.md,
    fontSize: 12,
    fontWeight: '800',
    color: TRADE_DESK.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  salesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  salesCell: {
    width: '47%',
    borderRadius: 10,
    padding: spacing.sm,
  },
  salesLbl: { fontSize: 11, fontWeight: '700', color: TRADE_DESK.muted },
  salesVal: { fontSize: 16, fontWeight: '800', color: TRADE_DESK.text, marginTop: 2 },
  salesFoot: {
    fontSize: 12,
    fontWeight: '600',
    color: TRADE_DESK.muted,
    marginTop: spacing.sm,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  actionBtn: { flex: 1 },
});
