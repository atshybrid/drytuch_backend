import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Banner, Button, Card, Icon, Text, TextInput, useTheme } from 'react-native-paper';
import { formatInr, todayIso } from '../../lib/format';
import type { BranchCounterTodayPayload } from '../../lib/branch-counter-types';
import { counterShiftBusinessDate } from '../../lib/branch-counter-utils';
import type { BillerShiftTimeAlert } from '../../lib/biller-shift-time';
import { shiftTimeAlertIsCritical } from '../../lib/biller-shift-time';
import { spacing } from '../../theme/design-tokens';
import { ManagerBottomSheet, ManagerKpiMatrix, MFG_DASH, type ManagerKpiItem } from './branch-manager-dashboard';

export function SalesDeskPaymentStrip({
  totals,
  overtime,
}: {
  totals: BranchCounterTodayPayload['shiftTotals'];
  overtime?: boolean;
}) {
  const t = totals ?? {
    cashSales: 0,
    upiSales: 0,
    cardSales: 0,
    otherSales: 0,
    totalSales: 0,
    billCount: 0,
    cashExpenses: 0,
    returns: 0,
    expectedCashInDrawer: 0,
    netHandoverCash: 0,
  };
  const rows = [
    { label: 'Cash', value: t.cashSales, icon: 'cash', color: '#2E7D32' },
    { label: 'UPI', value: t.upiSales, icon: 'cellphone', color: '#6A1B9A' },
    { label: 'Card', value: t.cardSales, icon: 'credit-card-outline', color: '#1565C0' },
  ];
  const alertBorder = overtime ? '#E57373' : '#E0E0E0';
  const alertBg = overtime ? '#FFEBEE' : '#FAFAFA';
  return (
    <View style={{ marginTop: spacing.md, gap: spacing.sm }}>
      <Text variant="labelSmall" style={{ fontWeight: '800', letterSpacing: 0.5, opacity: 0.7 }}>
        TODAY · PAYMENT SPLIT
      </Text>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        {rows.map((row) => (
          <View
            key={row.label}
            style={{
              flex: 1,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: alertBorder,
              backgroundColor: alertBg,
              paddingVertical: 10,
              paddingHorizontal: 6,
              alignItems: 'center',
            }}
          >
            <Icon source={row.icon} size={18} color={overtime ? '#C62828' : row.color} />
            <Text variant="titleSmall" style={{ fontWeight: '800', marginTop: 4 }}>
              {formatInr(row.value)}
            </Text>
            <Text variant="labelSmall" style={{ opacity: 0.65 }}>{row.label}</Text>
          </View>
        ))}
      </View>
      <Text variant="labelSmall" style={{ opacity: 0.55 }}>
        Total {formatInr(t.totalSales)} · {t.billCount} bill{t.billCount === 1 ? '' : 's'} · Drawer{' '}
        {formatInr(t.expectedCashInDrawer ?? t.netHandoverCash ?? 0)}
      </Text>
      <Text variant="labelSmall" style={{ opacity: 0.5 }}>
        Handover count is physical cash only (not UPI/card).
      </Text>
    </View>
  );
}

export function SalesDeskManagerBanner() {
  return (
    <Banner visible icon="information-outline" style={{ marginHorizontal: spacing.lg, marginBottom: spacing.sm }}>
      Manager desk: you can bill without opening a personal counter. Billers must open counter first.
    </Banner>
  );
}

export function SalesDeskCounterCard({
  payload,
  onOpenCounter,
  onCloseCounter,
  shiftTimeAlert,
  /** Biller: keep settlement on Shift tab only; manager keeps close on Sales desk */
  showSettlementAction = true,
}: {
  payload: BranchCounterTodayPayload;
  onOpenCounter: () => void;
  onCloseCounter?: () => void;
  shiftTimeAlert?: BillerShiftTimeAlert;
  showSettlementAction?: boolean;
}) {
  const theme = useTheme();
  const { billingStatus, session, permissions } = payload;
  const isOpen = billingStatus === 'OPEN';
  const isStale = billingStatus === 'OPEN_STALE';
  const isPending = billingStatus === 'CLOSED_PENDING';
  const isClosed = billingStatus === 'NOT_OPENED' || billingStatus === 'CLOSED';

  let title = 'Counter closed';
  let message = 'Open counter to start billing';
  let tone: 'error' | 'success' | 'warning' | 'info' = 'error';
  let actionLabel = 'Open counter';
  let onAction = onOpenCounter;
  let showAction = permissions.canOpenCounter && isClosed && !isPending;

  if (permissions.canBillWithoutCounterOpen && billingStatus === 'NOT_OPENED') {
    title = 'Counter not opened';
    message = 'You can still create sales as manager. Open counter if settling cash.';
    tone = 'info';
    showAction = permissions.canOpenCounter;
  }

  if (isOpen && session) {
    tone = 'success';
    title = 'Counter open';
    const opened = new Date(session.openedAt).toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Kolkata',
    });
    const run =
      session.runningMinutes != null
        ? ` · ${Math.floor(session.runningMinutes / 60)}h ${session.runningMinutes % 60}m`
        : '';
    message = `${session.employeeName} · since ${opened}${run}`;
    actionLabel = 'Settlement · close counter';
    onAction = onCloseCounter ?? onOpenCounter;
    showAction = Boolean(showSettlementAction && permissions.canCloseCounter && onCloseCounter);
    if (!showSettlementAction) {
      message = `${message} · Billing is active — use Shift tab when you finish for settlement.`;
    }
  } else if (isStale) {
    tone = 'warning';
    title = 'Previous shift still open';
    message = `Date ${payload.businessDate} — settle that shift before billing today`;
    actionLabel = 'Settlement · close shift';
    showAction = Boolean(showSettlementAction && onCloseCounter);
    onAction = onCloseCounter ?? onOpenCounter;
  } else if (isPending) {
    tone = 'warning';
    title = 'Handover pending';
    message = 'Manager must approve before opening a new counter';
    showAction = false;
  }

  const overtime = shiftTimeAlert?.kind === 'overtime' || shiftTimeAlert?.kind === 'mismatch';
  const late = shiftTimeAlert?.kind === 'late';

  const accent =
    overtime
      ? { bg: '#FFEBEE', border: '#E57373' }
      : late
        ? { bg: '#FFF3E0', border: '#FFB74D' }
        : tone === 'success'
          ? { bg: MFG_DASH.kpiBg.sales, border: '#C8E6C9' }
          : tone === 'warning'
            ? { bg: '#FFF8E1', border: '#FFE082' }
            : tone === 'info'
              ? { bg: MFG_DASH.kpiBg.bills, border: '#BBDEFB' }
              : { bg: '#FFEBEE', border: '#FFCDD2' };

  const showPayments =
    isOpen || isStale || payload.shiftTotals.totalSales > 0 || payload.shiftTotals.billCount > 0;

  return (
    <Card mode="elevated" style={{ backgroundColor: accent.bg, borderWidth: 1, borderColor: accent.border }}>
      <Card.Content>
        {shiftTimeAlert && shiftTimeAlertIsCritical(shiftTimeAlert.kind) ? (
          <Banner visible icon="alert-circle" style={{ marginBottom: spacing.sm, backgroundColor: 'transparent' }}>
            <Text style={{ fontWeight: '800' }}>{shiftTimeAlert.title}</Text>
            <Text variant="bodySmall">{shiftTimeAlert.message}</Text>
          </Banner>
        ) : null}
        <Text variant="titleMedium" style={{ fontWeight: '700' }}>{title}</Text>
        <Text variant="bodySmall" style={{ marginTop: 4, color: theme.colors.onSurface }}>{message}</Text>
        {isOpen && session ? (
          <Text variant="labelMedium" style={{ marginTop: spacing.sm, color: theme.colors.onSurfaceVariant }}>
            Opening cash {formatInr(session.openingCash)}
          </Text>
        ) : null}
        {showPayments ? (
          <SalesDeskPaymentStrip totals={payload.shiftTotals} overtime={overtime || late} />
        ) : null}
        {showAction ? (
          <Button mode="contained" onPress={onAction} style={{ marginTop: spacing.md, alignSelf: 'flex-start' }} compact>
            {actionLabel}
          </Button>
        ) : null}
      </Card.Content>
    </Card>
  );
}

export function SalesDeskShiftKpis({
  totals,
  trends,
  displayDate,
  dateCaption,
}: {
  totals: BranchCounterTodayPayload['shiftTotals'];
  trends?: BranchCounterTodayPayload['salesTrend'];
  displayDate: string;
  /** e.g. unsettled shift date vs today */
  dateCaption?: string;
}) {
  const items: ManagerKpiItem[] = [
    {
      key: 'sales',
      label: "Today's sales",
      value: formatInr(totals.totalSales),
      trend: trends?.totalSalesPctVsYesterday,
      icon: 'cart-outline',
      color: MFG_DASH.sales,
      backgroundColor: MFG_DASH.kpiBg.sales,
    },
    {
      key: 'bills',
      label: 'Bills',
      value: String(totals.billCount),
      trend: trends?.billCountPctVsYesterday,
      icon: 'receipt',
      color: MFG_DASH.bills,
      backgroundColor: MFG_DASH.kpiBg.bills,
    },
    {
      key: 'cash',
      label: 'Cash',
      value: formatInr(totals.cashSales),
      icon: 'cash',
      color: MFG_DASH.cash,
      backgroundColor: MFG_DASH.kpiBg.cash,
    },
    {
      key: 'upi',
      label: 'UPI',
      value: formatInr(totals.upiSales),
      icon: 'cellphone',
      color: MFG_DASH.stock,
      backgroundColor: MFG_DASH.kpiBg.stock,
    },
    {
      key: 'card',
      label: 'Card',
      value: formatInr(totals.cardSales),
      icon: 'credit-card-outline',
      color: '#1565C0',
      backgroundColor: '#E3F2FD',
    },
  ];
  const headerDate = dateCaption ? `${displayDate}\n${dateCaption}` : displayDate;
  return <ManagerKpiMatrix displayDate={headerDate} items={items} />;
}

export function defaultHandoverCashInput(totals: BranchCounterTodayPayload['shiftTotals']): string {
  const n = Number(totals.expectedCashInDrawer ?? totals.netHandoverCash ?? 0);
  if (!Number.isFinite(n)) return '0';
  const rounded = Math.round(n * 100) / 100;
  return rounded % 1 === 0 ? String(rounded) : rounded.toFixed(2);
}

export function SalesDeskOpenCounterSheet({
  visible,
  onDismiss,
  onSubmit,
  submitting,
  title = 'Start today’s counter',
  subtitle,
  hint,
}: {
  visible: boolean;
  onDismiss: () => void;
  onSubmit: (openingCash: number) => void;
  submitting?: boolean;
  title?: string;
  subtitle?: string;
  hint?: string;
}) {
  const [amount, setAmount] = useState('0');

  useEffect(() => {
    if (visible) setAmount('0');
  }, [visible]);

  return (
    <ManagerBottomSheet
      visible={visible}
      title={title}
      subtitle={subtitle ?? `Business date ${todayIso()} (IST)`}
      onClose={onDismiss}
    >
      <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.xl }}>
        <Text variant="labelLarge" style={{ marginBottom: spacing.sm }}>Opening balance (₹)</Text>
        <TextInput
          mode="outlined"
          value={amount}
          onChangeText={setAmount}
          keyboardType="decimal-pad"
          dense
        />
        <Banner visible icon="information-outline" style={{ marginTop: spacing.md }}>
          {hint ?? 'Recorded in branch cash book as opening balance for this shift.'}
        </Banner>
        <Button
          mode="contained"
          loading={submitting}
          disabled={submitting}
          onPress={() => onSubmit(Number(amount.replace(/,/g, '')) || 0)}
          style={{ marginTop: spacing.lg }}
        >
          Continue
        </Button>
      </View>
    </ManagerBottomSheet>
  );
}

function HandoverSummaryCompact({
  businessDate,
  totals,
  session,
}: {
  businessDate: string;
  totals: BranchCounterTodayPayload['shiftTotals'];
  session: BranchCounterTodayPayload['session'];
}) {
  const rows = useMemo(() => {
    const list: Array<{ label: string; value: string; bold?: boolean; accent?: boolean }> = [
      {
        label: `Total sales (${totals.billCount ?? 0} bills)`,
        value: formatInr(totals.totalSales),
        accent: true,
      },
      { label: 'Cash sales', value: formatInr(totals.cashSales) },
      { label: 'UPI sales', value: formatInr(totals.upiSales) },
      { label: 'Card sales', value: formatInr(totals.cardSales) },
    ];
    if (Number(totals.otherSales ?? 0) > 0) {
      list.push({ label: 'Other / split', value: formatInr(totals.otherSales) });
    }
    const expected = Number(totals.expectedCashInDrawer ?? totals.netHandoverCash ?? 0);
    const saleReturns = totals.saleReturnRefunds ?? [];
    if (saleReturns.length > 0) {
      list.push({
        label: `Sale returns (${saleReturns.length} cash)`,
        value: formatInr(totals.saleReturnCashRefunds ?? totals.returns),
      });
    } else {
      list.push({ label: 'Returns', value: formatInr(totals.returns) });
    }
    list.push(
      { label: 'Cash expenses', value: formatInr(totals.cashExpenses) },
      { label: 'Opening cash', value: formatInr(session?.openingCash ?? 0) },
      {
        label: 'Expected cash in drawer',
        value: formatInr(expected),
        bold: true,
      },
    );
    return list;
  }, [totals, session]);

  return (
    <View
      style={{
        marginHorizontal: spacing.lg,
        marginBottom: spacing.md,
        padding: spacing.md,
        borderRadius: 16,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
      }}
    >
      <Text variant="titleSmall" style={{ fontWeight: '800', marginBottom: spacing.sm }}>
        Shift summary · {businessDate}
      </Text>
      {rows.map((r) => (
        <View
          key={r.label}
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            paddingVertical: 7,
            borderBottomWidth: r.bold ? 0 : StyleSheet.hairlineWidth,
            borderBottomColor: '#E2E8F0',
          }}
        >
          <Text
            variant="bodyMedium"
            style={{
              color: r.bold || r.accent ? '#0F172A' : '#64748B',
              fontWeight: r.bold || r.accent ? '800' : '500',
              flex: 1,
              paddingRight: 8,
            }}
          >
            {r.label}
          </Text>
          <Text variant="bodyMedium" style={{ fontWeight: r.bold || r.accent ? '800' : '700' }}>
            {r.value}
          </Text>
        </View>
      ))}
    </View>
  );
}

export function CloseCounterHandoverSheet({
  visible,
  onClose,
  payload,
  isManager,
  submitting,
  onSubmit,
}: {
  visible: boolean;
  onClose: () => void;
  payload: BranchCounterTodayPayload;
  isManager?: boolean;
  submitting?: boolean;
  onSubmit: (actualCash: number, notes: string, handoverManagerEmployeeId?: string) => void | Promise<void>;
}) {
  const session = payload.staleSession ?? payload.session;
  const businessDate = counterShiftBusinessDate(payload);
  const expectedDrawer = Number(
    payload.shiftTotals?.expectedCashInDrawer ?? payload.shiftTotals?.netHandoverCash ?? 0,
  );
  const managers = payload.handoverManagers ?? [];
  const [actualCash, setActualCash] = useState('0');
  const [notes, setNotes] = useState('');
  const [managerId, setManagerId] = useState<string>('');

  useEffect(() => {
    if (!visible) return;
    setActualCash(defaultHandoverCashInput(payload.shiftTotals));
    setNotes('');
    const primary = managers.find((m) => m.isPrimary)?.id;
    const def = payload.defaultHandoverManagerEmployeeId?.trim();
    const initial =
      (def && managers.some((m) => m.id === def) ? def : null) ||
      primary ||
      (managers.length === 1 ? managers[0]!.id : '');
    setManagerId(initial ?? '');
  }, [visible, payload.shiftTotals, expectedDrawer, managers, payload.defaultHandoverManagerEmployeeId]);

  const needsManagerPick = managers.length > 1;
  const canSubmitHandover = !needsManagerPick || Boolean(managerId.trim());

  return (
    <ManagerBottomSheet
      visible={visible}
      title="Shift settlement"
      subtitle="Close counter · cash handover to manager"
      onClose={onClose}
      aboveScroll={
        <HandoverSummaryCompact businessDate={businessDate} totals={payload.shiftTotals} session={session} />
      }
      footer={
        <Button
          mode="contained"
          loading={submitting}
          disabled={submitting || !canSubmitHandover}
          onPress={() =>
            onSubmit(
              Number(actualCash.replace(/,/g, '')) || 0,
              notes,
              managerId.trim() || undefined,
            )
          }
        >
          {isManager ? 'Close counter' : 'Submit for manager approval'}
        </Button>
      }
    >
      <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.sm }}>
        <Text variant="labelLarge" style={{ marginBottom: spacing.xs }}>Actual cash in drawer (₹)</Text>
        <TextInput
          mode="outlined"
          value={actualCash}
          onChangeText={setActualCash}
          keyboardType="decimal-pad"
          dense
        />
        <Text variant="bodySmall" style={{ marginTop: spacing.xs, color: '#64748B' }}>
          System expected {formatInr(expectedDrawer)} (opening + cash sales − cash expenses − returns). UPI/card are
          not counted in the drawer.
        </Text>
        <Text variant="labelMedium" style={{ marginTop: spacing.md, marginBottom: spacing.xs, color: '#5C5C5C' }}>
          Notes (optional)
        </Text>
        <TextInput mode="outlined" value={notes} onChangeText={setNotes} multiline numberOfLines={3} dense />
        {needsManagerPick ? (
          <>
            <Text variant="labelMedium" style={{ marginTop: spacing.md, marginBottom: spacing.xs, color: '#5C5C5C' }}>
              Handover to (branch manager)
            </Text>
            {managers.map((m) => {
              const selected = managerId === m.id;
              return (
                <Button
                  key={m.id}
                  mode={selected ? 'contained' : 'outlined'}
                  compact
                  style={{ marginBottom: 6, alignSelf: 'stretch' }}
                  onPress={() => setManagerId(m.id)}
                >
                  {m.name}
                  {m.isPrimary ? ' · Primary' : ''}
                </Button>
              );
            })}
          </>
        ) : managers.length === 1 ? (
          <Text variant="bodySmall" style={{ marginTop: spacing.md, color: '#64748B' }}>
            Handover to {managers[0]!.name}
          </Text>
        ) : null}
      </View>
      {!isManager ? (
        <Banner visible icon="information-outline" style={{ marginHorizontal: spacing.lg, marginTop: spacing.md }}>
          Branch manager (same outlet) approves this cash in Dashboard → Biller counters → Pending.
        </Banner>
      ) : (
        <Banner visible icon="information-outline" style={{ marginHorizontal: spacing.lg, marginTop: spacing.md }}>
          Submitted for another branch manager to approve — not auto-settled.
        </Banner>
      )}
    </ManagerBottomSheet>
  );
}
