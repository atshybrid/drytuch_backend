import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ViewStyle,
} from 'react-native';
import { MfgIcon, type MfgIconName } from './mfg-icons';
import { TRADE_DESK } from './branch-trade-dashboard-ui';
import { formatInr } from '../lib/format';
import type { BranchCounterSession, BranchCounterTodayPayload } from '../lib/branch-counter-types';
import { radius, spacing, typography } from '../theme/design-tokens';

export function SalesRoleBadge({ isManager }: { isManager: boolean }) {
  return (
    <View
      style={[
        styles.roleBadge,
        { backgroundColor: isManager ? '#E8F5E9' : '#E3F2FD', borderColor: isManager ? '#A5D6A7' : '#90CAF9' },
      ]}
    >
      <MfgIcon name={isManager ? 'shield' : 'person'} size={14} color={isManager ? '#2E7D32' : '#1565C0'} />
      <Text style={[styles.roleBadgeText, { color: isManager ? '#1B5E20' : '#0D47A1' }]}>
        {isManager ? 'Branch Manager' : 'Counter / Biller'}
      </Text>
    </View>
  );
}

export function ManagerDeskHint() {
  return (
    <View style={styles.managerHint}>
      <MfgIcon name="info" size={16} color="#1565C0" />
      <Text style={styles.managerHintText}>
        Manager desk: you can create sales without opening a personal counter. Billers must open counter first.
      </Text>
    </View>
  );
}

export function SalesDeskHeader({
  branchName,
  displayDate,
  subtitle,
  isManager,
}: {
  branchName: string;
  displayDate: string;
  subtitle?: string;
  isManager?: boolean;
}) {
  return (
    <View style={styles.header}>
      <View style={styles.titleRow}>
        <Text style={styles.screenTitle}>Sales</Text>
        {isManager != null ? <SalesRoleBadge isManager={isManager} /> : null}
      </View>
      <Text style={styles.screenSub}>{subtitle ?? 'Create bills, manage counter and reports'}</Text>
      <View style={styles.headerMeta}>
        <View style={styles.metaChip}>
          <MfgIcon name="business" size={14} color={TRADE_DESK.primary} />
          <Text style={styles.metaText} numberOfLines={1}>{branchName}</Text>
        </View>
        <View style={styles.metaChip}>
          <MfgIcon name="calendar" size={14} color={TRADE_DESK.muted} />
          <Text style={styles.metaText}>{displayDate}</Text>
        </View>
      </View>
    </View>
  );
}

export function CounterStatusBanner({
  payload,
  onPrimaryAction,
  onCloseCounter,
}: {
  payload: BranchCounterTodayPayload;
  onPrimaryAction: () => void;
  onCloseCounter?: () => void;
}) {
  const { billingStatus, session, permissions } = payload;
  const isOpen = billingStatus === 'OPEN';
  const isStale = billingStatus === 'OPEN_STALE';
  const isPending = billingStatus === 'CLOSED_PENDING';
  const isClosed = billingStatus === 'NOT_OPENED' || billingStatus === 'CLOSED';

  let title = 'Counter is CLOSED';
  let message = 'Open counter to start billing';
  let tone: 'closed' | 'open' | 'warn' | 'pending' = 'closed';
  let actionLabel = 'Open Counter';
  let showAction = permissions.canOpenCounter && isClosed && !isPending;

  if (permissions.canBillWithoutCounterOpen && billingStatus === 'NOT_OPENED') {
    title = 'Counter not opened';
    message = 'Manager desk — you can still tap New Sale to bill. Open counter if you are also settling cash.';
    tone = 'closed';
    showAction = permissions.canOpenCounter;
  }

  if (isOpen && session) {
    tone = 'open';
    title = 'Counter is OPEN';
    const opened = new Date(session.openedAt).toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Kolkata',
    });
    const run = session.runningMinutes != null
      ? `Running for ${Math.floor(session.runningMinutes / 60)}h ${session.runningMinutes % 60}m`
      : '';
    message = `${session.employeeName} · Opened ${opened}${run ? ` · ${run}` : ''}`;
    actionLabel = 'Close Counter';
    showAction = Boolean(permissions.canCloseCounter && onCloseCounter);
  } else if (isStale) {
    tone = 'warn';
    title = 'Previous shift still open';
    message = `Business date ${payload.businessDate} — close counter before billing today`;
    actionLabel = 'Close & handover';
    showAction = true;
  } else if (isPending) {
    tone = 'pending';
    title = 'Handover pending approval';
    message = 'Manager must approve before you can open a new counter';
    showAction = false;
  }

  const colors = {
    closed: { bg: '#FFEBEE', border: '#FFCDD2', title: '#B71C1C' },
    open: { bg: '#E8F5E9', border: '#C8E6C9', title: '#1B5E20' },
    warn: { bg: '#FFF3E0', border: '#FFE0B2', title: '#E65100' },
    pending: { bg: '#FFF8E1', border: '#FFECB3', title: '#F57F17' },
  }[tone];

  return (
    <View style={[styles.banner, { backgroundColor: colors.bg, borderColor: colors.border }]}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.bannerTitle, { color: colors.title }]}>{title}</Text>
        <Text style={styles.bannerMsg}>{message}</Text>
        {isOpen && session ? (
          <Text style={styles.bannerMeta}>
            Opening cash: {formatInr(session.openingCash)}
          </Text>
        ) : null}
      </View>
      {showAction ? (
        <Pressable
          onPress={isOpen ? onCloseCounter : onPrimaryAction}
          style={[styles.bannerBtn, isOpen && { backgroundColor: '#fff' }]}
        >
          <Text style={[styles.bannerBtnText, isOpen && { color: TRADE_DESK.primary }]}>
            {isOpen ? 'Close Counter' : actionLabel}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function SalesShiftStats({
  totals,
  trends,
}: {
  totals: BranchCounterTodayPayload['shiftTotals'];
  trends?: BranchCounterTodayPayload['salesTrend'];
}) {
  const items = [
    {
      key: 'sales',
      label: "Today's sales",
      value: formatInr(totals.totalSales),
      trend: trends?.totalSalesPctVsYesterday,
      icon: 'sale' as MfgIconName,
      tint: TRADE_DESK.kpi.sales,
    },
    {
      key: 'bills',
      label: 'Bills',
      value: String(totals.billCount),
      trend: trends?.billCountPctVsYesterday,
      icon: 'receipt' as MfgIconName,
      tint: TRADE_DESK.kpi.bills,
    },
    {
      key: 'cash',
      label: 'Cash sales',
      value: formatInr(totals.cashSales),
      icon: 'cash' as MfgIconName,
      tint: TRADE_DESK.kpi.cash,
    },
    {
      key: 'upi',
      label: 'UPI sales',
      value: formatInr(totals.upiSales),
      icon: 'wallet' as MfgIconName,
      tint: TRADE_DESK.kpi.stock,
    },
  ];

  return (
    <View style={styles.statsGrid}>
      {items.map((item) => (
        <View key={item.key} style={[styles.statCard, { backgroundColor: TRADE_DESK.card, borderColor: TRADE_DESK.border }]}>
          <View style={[styles.statIcon, { backgroundColor: item.tint.bg }]}>
            <MfgIcon name={item.icon} size={18} color={item.tint.icon} />
          </View>
          <Text style={styles.statLabel}>{item.label}</Text>
          <Text style={styles.statValue}>{item.value}</Text>
          {item.trend != null ? (
            <Text style={styles.statTrend}>
              {item.trend >= 0 ? '+' : ''}{item.trend}% vs yesterday
            </Text>
          ) : (
            <Text style={styles.statTrendMuted}>— vs yesterday</Text>
          )}
        </View>
      ))}
    </View>
  );
}

export function SalesQuickActions({
  actions,
}: {
  actions: Array<{
    id: string;
    label: string;
    icon: MfgIconName;
    primary?: boolean;
    disabled?: boolean;
    onPress: () => void;
  }>;
}) {
  return (
    <View style={styles.quickWrap}>
      <Text style={styles.sectionTitle}>Quick actions</Text>
      <View style={styles.quickRow}>
        {actions.map((a) => (
          <Pressable
            key={a.id}
            onPress={a.onPress}
            disabled={a.disabled}
            style={({ pressed }) => [
              a.primary ? styles.quickPrimary : styles.quickTile,
              a.primary
                ? { backgroundColor: TRADE_DESK.primary, opacity: a.disabled ? 0.45 : pressed ? 0.92 : 1 }
                : {
                    backgroundColor: TRADE_DESK.card,
                    borderColor: TRADE_DESK.border,
                    opacity: a.disabled ? 0.45 : pressed ? 0.92 : 1,
                  },
            ]}
          >
            <MfgIcon name={a.icon} size={22} color={a.primary ? '#fff' : TRADE_DESK.primary} />
            <Text style={[styles.quickLabel, a.primary && { color: '#fff' }]}>{a.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function OpenCounterSheet({
  visible,
  onDismiss,
  onSubmit,
  submitting,
}: {
  visible: boolean;
  onDismiss: () => void;
  onSubmit: (openingCash: number) => void;
  submitting?: boolean;
}) {
  const [amount, setAmount] = useState('0');

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onDismiss}>
      <Pressable style={styles.sheetBackdrop} onPress={onDismiss}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <View style={styles.sheetHandle} />
          <Text style={styles.sheetTitle}>Open Counter</Text>
          <Text style={styles.sheetSub}>Start your sales shift to create bills</Text>

          <Text style={styles.inputLabel}>Opening balance</Text>
          <TextInput
            value={amount}
            onChangeText={setAmount}
            keyboardType="decimal-pad"
            style={styles.input}
            placeholder="0"
            placeholderTextColor={TRADE_DESK.muted}
          />

          <View style={styles.infoBox}>
            <MfgIcon name="info" size={18} color="#1565C0" />
            <Text style={styles.infoText}>
              Recorded in branch cash book as opening balance for today&apos;s shift.
            </Text>
          </View>

          <Pressable
            onPress={() => onSubmit(Number(amount.replace(/,/g, '')) || 0)}
            disabled={submitting}
            style={[styles.sheetCta, { opacity: submitting ? 0.6 : 1 }]}
          >
            <Text style={styles.sheetCtaText}>Continue</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function HandoverSummaryCard({
  businessDate,
  totals,
  session,
}: {
  businessDate: string;
  totals: BranchCounterTodayPayload['shiftTotals'];
  session: BranchCounterSession | null;
}) {
  const rows = [
    { label: 'Cash sales', value: formatInr(totals.cashSales) },
    { label: 'UPI sales', value: formatInr(totals.upiSales) },
    { label: 'Card sales', value: formatInr(totals.cardSales) },
    { label: 'Returns', value: formatInr(totals.returns) },
    { label: 'Cash expenses', value: formatInr(totals.cashExpenses) },
    { label: 'Opening cash', value: formatInr(session?.openingCash ?? 0) },
    { label: 'Net handover cash', value: formatInr(totals.netHandoverCash), bold: true },
  ];

  return (
    <View style={[styles.card, { backgroundColor: TRADE_DESK.card, borderColor: TRADE_DESK.border }]}>
      <Text style={styles.sectionTitle}>Shift summary · {businessDate}</Text>
      {rows.map((r) => (
        <View key={r.label} style={styles.handoverRow}>
          <Text style={[styles.handoverLabel, r.bold && { fontWeight: '800' }]}>{r.label}</Text>
          <Text style={[styles.handoverValue, r.bold && { fontWeight: '800', color: TRADE_DESK.primary }]}>
            {r.value}
          </Text>
        </View>
      ))}
    </View>
  );
}

export function salesDeskScreenStyle(): ViewStyle {
  return { backgroundColor: TRADE_DESK.bg };
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.sm },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  roleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  roleBadgeText: { fontSize: 11, fontWeight: '800' },
  managerHint: {
    flexDirection: 'row',
    gap: 10,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: '#E3F2FD',
  },
  managerHintText: { flex: 1, fontSize: 12, color: '#0D47A1', lineHeight: 18 },
  screenTitle: { fontSize: typography.pageTitle.fontSize, fontWeight: '800', color: TRADE_DESK.text },
  screenSub: { fontSize: typography.caption.fontSize, color: TRADE_DESK.muted, marginTop: 4 },
  headerMeta: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: spacing.md },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.md,
    backgroundColor: TRADE_DESK.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
    maxWidth: '100%',
  },
  metaText: { fontSize: 12, fontWeight: '600', color: TRADE_DESK.text, flexShrink: 1 },
  banner: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  bannerTitle: { fontSize: 15, fontWeight: '800' },
  bannerMsg: { fontSize: 12, color: TRADE_DESK.text, marginTop: 4, opacity: 0.85 },
  bannerMeta: { fontSize: 11, color: TRADE_DESK.muted, marginTop: 6, fontWeight: '600' },
  bannerBtn: {
    backgroundColor: TRADE_DESK.primary,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radius.md,
  },
  bannerBtnText: { color: '#fff', fontWeight: '800', fontSize: 12 },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  statCard: {
    width: '48%',
    flexGrow: 1,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  statIcon: {
    width: 34,
    height: 34,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  statLabel: { fontSize: 11, color: TRADE_DESK.muted },
  statValue: { fontSize: 17, fontWeight: '800', color: TRADE_DESK.text, marginTop: 2 },
  statTrend: { fontSize: 10, color: '#2E7D32', marginTop: 4, fontWeight: '600' },
  statTrendMuted: { fontSize: 10, color: TRADE_DESK.muted, marginTop: 4 },
  quickWrap: { paddingHorizontal: spacing.lg, marginBottom: spacing.lg },
  sectionTitle: { fontSize: typography.sectionTitle.fontSize, fontWeight: '800', color: TRADE_DESK.text },
  quickRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm },
  quickPrimary: {
    width: '48%',
    minHeight: 88,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  quickTile: {
    width: '22%',
    minWidth: 72,
    minHeight: 72,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  quickLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: TRADE_DESK.text,
    textAlign: 'center',
  },
  sheetBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: TRADE_DESK.card,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: spacing.lg,
    paddingBottom: spacing.xxxl,
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: TRADE_DESK.border,
    marginBottom: spacing.md,
  },
  sheetTitle: { fontSize: 20, fontWeight: '800', color: TRADE_DESK.text },
  sheetSub: { fontSize: typography.caption.fontSize, color: TRADE_DESK.muted, marginTop: 4 },
  inputLabel: { fontSize: 12, fontWeight: '700', color: TRADE_DESK.muted, marginTop: spacing.lg },
  input: {
    marginTop: 8,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: 14,
    fontSize: 22,
    fontWeight: '700',
    color: TRADE_DESK.text,
    backgroundColor: '#fff',
  },
  infoBox: {
    flexDirection: 'row',
    gap: 10,
    marginTop: spacing.lg,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: '#E3F2FD',
  },
  infoText: { flex: 1, fontSize: 12, color: '#0D47A1', lineHeight: 18 },
  sheetCta: {
    marginTop: spacing.lg,
    backgroundColor: TRADE_DESK.primary,
    borderRadius: radius.lg,
    paddingVertical: 16,
    alignItems: 'center',
  },
  sheetCtaText: { color: '#fff', fontWeight: '800', fontSize: 16 },
  card: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.lg,
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  handoverRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: TRADE_DESK.border,
  },
  handoverLabel: { color: TRADE_DESK.muted, fontSize: 14 },
  handoverValue: { color: TRADE_DESK.text, fontSize: 14, fontWeight: '700' },
});
