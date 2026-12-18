import React from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Icon, Surface, Text, useTheme } from 'react-native-paper';
import type { BillerShiftTimeAlert } from '../../lib/biller-shift-time';
import { shiftTimeAlertIsCritical } from '../../lib/biller-shift-time';
import { MfgIcon, type MfgIconName } from '../mfg-icons';
import { formatInr } from '../../lib/format';
import type { BranchCounterTodayPayload } from '../../lib/branch-counter-types';
import type { BillerAttendanceSummary } from '../../hooks/use-biller-self-attendance-summary';
import type { BillerCounterBlockReason } from '../../hooks/use-biller-counter-gate';
import type { BillerShiftStep } from '../../hooks/use-biller-shift-flow';
import { getBillerCounterUi } from '../../lib/biller-counter-ui';
import { spacing } from '../../theme/design-tokens';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import { retailPaymentDisplayLabel } from '../../screens/manufacturing/sales/split-payment-utils';

const DESK = {
  canvas: '#F3F5F9',
  card: '#FFFFFF',
  shadow: Platform.select({
    ios: {
      shadowColor: '#0F172A',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.06,
      shadowRadius: 16,
    },
    android: { elevation: 3 },
    default: {},
  }),
};

const C = {
  open: { bg: '#E8F5E9', border: '#81C784', text: '#1B5E20', dot: '#2E7D32' },
  closed: { bg: '#FFF8E1', border: '#FFE082', text: '#E65100', dot: '#F57C00' },
  warn: { bg: '#FFF3E0', border: '#FFCC80', text: '#BF360C', dot: '#EF6C00' },
  pending: { bg: '#E3F2FD', border: '#90CAF9', text: '#0D47A1', dot: '#1565C0' },
  alert: { bg: '#FFEBEE', border: '#E57373', text: '#B71C1C', dot: '#C62828' },
};

function counterTone(kind: ReturnType<typeof getBillerCounterUi>['kind']) {
  if (kind === 'ready') return C.open;
  if (kind === 'pending') return C.pending;
  if (kind === 'handover') return C.warn;
  return C.closed;
}

function dayRowDot(tone: 'ok' | 'wait' | 'action' | 'muted') {
  if (tone === 'ok') return '#2E7D32';
  if (tone === 'wait') return '#1565C0';
  if (tone === 'action') return '#E65100';
  return '#9E9E9E';
}

function BillerCounterDayBoardView({ board }: { board: ReturnType<typeof getBillerCounterUi>['dayBoard'] }) {
  const rows: Array<{ key: string; row: (typeof board)['today'] }> = board.yesterday
    ? [{ key: 'prior', row: board.yesterday }, { key: 'today', row: board.today }]
    : [{ key: 'today', row: board.today }];
  return (
    <View style={styles.dayBoard}>
      {rows.map(({ key, row }) => (
        <View key={key} style={styles.dayRow}>
          <View style={[styles.dayDot, { backgroundColor: dayRowDot(row.tone) }]} />
          <View style={{ flex: 1 }}>
            <Text style={styles.dayLabel}>{row.label}</Text>
            <Text style={styles.dayStatus}>{row.status}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

export function BillerDashboardHeader({
  name,
  branchName,
  contextLine,
}: {
  name: string;
  branchName?: string;
  contextLine?: string;
}) {
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  return (
    <View style={styles.header}>
      <Text style={styles.greet}>{greet}</Text>
      <Text style={styles.name}>{name}</Text>
      {branchName ? (
        <View style={styles.branchRow}>
          <MfgIcon name="business" size={14} color={TRADE_DESK.muted} />
          <Text style={styles.branch}>{branchName}</Text>
        </View>
      ) : null}
      {contextLine ? (
        <Text style={[styles.branch, { marginTop: 6, fontWeight: '600', color: '#B45309' }]} numberOfLines={2}>
          {contextLine}
        </Text>
      ) : null}
    </View>
  );
}

export function BillerShiftTimeBanner({ alert }: { alert: BillerShiftTimeAlert }) {
  if (!shiftTimeAlertIsCritical(alert.kind)) return null;
  const isRed = alert.kind === 'overtime' || alert.kind === 'mismatch';
  return (
    <View
      style={[
        styles.timeBanner,
        {
          backgroundColor: isRed ? '#FFEBEE' : '#FFF3E0',
          borderColor: isRed ? '#E57373' : '#FFB74D',
        },
      ]}
    >
      <Icon source="alert-circle" size={22} color={isRed ? '#C62828' : '#E65100'} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.timeBannerTitle, { color: isRed ? '#B71C1C' : '#BF360C' }]}>{alert.title}</Text>
        <Text style={styles.timeBannerBody}>{alert.message}</Text>
      </View>
    </View>
  );
}

export { BillerSevenDaySalesChart as BillerSalesTrendChart } from './biller-seven-day-sales-chart';

function CounterShiftTotalsStrip({ payload, alert }: { payload: BranchCounterTodayPayload; alert?: BillerShiftTimeAlert }) {
  const t = payload.shiftTotals;
  const opening = payload.staleSession?.openingCash ?? payload.session?.openingCash ?? 0;
  const rows = [
    { label: 'Open', value: opening },
    { label: 'Cash', value: t?.cashSales ?? 0 },
    { label: 'UPI', value: t?.upiSales ?? 0 },
    { label: 'Card', value: t?.cardSales ?? 0 },
  ];
  return (
    <View style={styles.totalsStrip}>
      {rows.map((row) => (
        <View key={row.label} style={styles.totalsStripCell}>
          <Text style={styles.totalsStripValue}>{formatInr(row.value)}</Text>
          <Text style={styles.totalsStripLabel}>{row.label}</Text>
        </View>
      ))}
    </View>
  );
}

export function BillerCounterHero({
  payload,
  blockReason,
  shiftTimeAlert,
  onOpenCounter,
  onCloseCounter,
  onStartBilling,
}: {
  payload: BranchCounterTodayPayload;
  blockReason: BillerCounterBlockReason;
  shiftTimeAlert?: BillerShiftTimeAlert;
  onOpenCounter: () => void;
  onCloseCounter: () => void;
  onStartBilling: () => void;
}) {
  const ui = getBillerCounterUi(payload, blockReason);
  const overtime = shiftTimeAlert?.kind === 'overtime' || shiftTimeAlert?.kind === 'mismatch';
  const tone = overtime ? C.alert : counterTone(ui.kind);
  const showPrimary = ui.primaryLabel.length > 0;
  const counterOpen = blockReason === 'none' && payload.billingStatus === 'OPEN';
  const billCount = payload.shiftTotals?.billCount ?? 0;
  const drawerEst = payload.shiftTotals?.expectedCashInDrawer ?? 0;

  if (counterOpen) {
    return (
      <View style={[styles.heroCompact, { backgroundColor: tone.bg, borderColor: tone.border }]}>
        <View style={styles.heroCompactTop}>
          <View style={[styles.heroCompactDot, { backgroundColor: tone.dot }]} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[styles.heroCompactTitle, { color: tone.text }]} numberOfLines={1}>
              Counter open · {payload.businessDate}
            </Text>
            <Text style={styles.heroCompactMeta} numberOfLines={1}>
              {billCount} bill{billCount === 1 ? '' : 's'} · Drawer {formatInr(drawerEst)} · Bill tab to sell
            </Text>
          </View>
          <Button mode="text" compact onPress={onCloseCounter} textColor={tone.text} style={styles.heroHandoverBtn}>
            Handover
          </Button>
        </View>
        <CounterShiftTotalsStrip payload={payload} alert={shiftTimeAlert} />
      </View>
    );
  }

  const showClosedTotals =
    (payload.shiftTotals?.billCount ?? 0) > 0 || (payload.shiftTotals?.totalSales ?? 0) > 0;

  return (
    <View style={[styles.hero, { backgroundColor: tone.bg, borderColor: tone.border }]}>
      <BillerCounterDayBoardView board={ui.dayBoard} />
      <Text style={[styles.heroTitle, { color: tone.text }]}>{ui.title}</Text>
      <Text style={styles.heroSub} numberOfLines={2}>{ui.subtitle}</Text>
      {showClosedTotals ? <CounterShiftTotalsStrip payload={payload} alert={shiftTimeAlert} /> : null}

      <View style={styles.heroActions}>
        {showPrimary ? (
          <Button
            mode="contained"
            icon={ui.primaryAction === 'bill' ? 'cart-plus' : 'cash-register'}
            onPress={
              ui.primaryAction === 'bill'
                ? onStartBilling
                : ui.primaryAction === 'handover'
                  ? onCloseCounter
                  : onOpenCounter
            }
            style={styles.heroPrimary}
            compact
          >
            {ui.primaryLabel}
          </Button>
        ) : null}
        {ui.secondaryLabel && ui.secondaryAction === 'handover' ? (
          <Button mode="outlined" icon="logout" onPress={onCloseCounter} style={styles.heroSecondary} compact>
            {ui.secondaryLabel}
          </Button>
        ) : null}
        {ui.kind === 'pending' ? (
          <Text style={styles.heroPendingNote}>Nothing to do here until manager approves.</Text>
        ) : null}
      </View>
    </View>
  );
}

export function BillerKpiGrid({
  bills,
  salesTotal,
  shiftCash,
}: {
  bills: number;
  salesTotal: number;
  shiftCash: number;
}) {
  const items = [
    { label: 'Bills', value: String(bills), icon: 'receipt' as const, tint: '#E8F5E9', iconColor: '#2E7D32' },
    { label: 'Sales today', value: formatInr(salesTotal), icon: 'chart' as const, tint: '#E3F2FD', iconColor: '#1565C0' },
    { label: 'Drawer', value: formatInr(shiftCash), icon: 'wallet' as const, tint: '#FFF3E0', iconColor: '#E65100' },
  ];
  return (
    <View style={styles.kpiGrid}>
      {items.map((item) => (
        <View key={item.label} style={[styles.kpiCard, DESK.shadow]}>
          <View style={[styles.kpiIconWrap, { backgroundColor: item.tint }]}>
            <MfgIcon name={item.icon} size={18} color={item.iconColor} />
          </View>
          <Text style={styles.kpiValue}>{item.value}</Text>
          <Text style={styles.kpiLabel}>{item.label}</Text>
        </View>
      ))}
    </View>
  );
}

function paymentModeStyle(mode?: string) {
  const m = String(mode ?? 'CASH').toUpperCase();
  if (m === 'UPI') return { bg: '#F3E5F5', text: '#6A1B9A' };
  if (m === 'BANK' || m === 'CARD') return { bg: '#E3F2FD', text: '#1565C0' };
  return { bg: '#E8F5E9', text: '#2E7D32' };
}

export function BillerAttendanceCard({
  summary,
  onPunch,
  onCloseCounterFirst,
  checkoutGate,
  onEnrollFace,
  onReEnrollFace,
  onDetails,
}: {
  summary: BillerAttendanceSummary;
  onPunch: () => void;
  /** When counter must close before check-out — opens handover (no check-out button). */
  onCloseCounterFirst?: () => void;
  checkoutGate?: 'handover' | 'pending' | 'manager' | null;
  onEnrollFace?: () => void;
  onReEnrollFace?: () => void;
  onDetails: () => void;
}) {
  const theme = useTheme();
  let statusLabel = 'Not linked';
  let statusColor: string = TRADE_DESK.muted;
  let statusBg = '#F1F5F9';
  const needsFaceEnroll =
    summary.linked && !summary.faceReady && !summary.facePending && !summary.faceRejected;
  const needsFaceReEnrollAfterReject = summary.linked && summary.faceRejected;

  if (summary.linked) {
    if (summary.faceRejected) {
      statusLabel = 'Face rejected — re-enroll';
      statusColor = '#C62828';
      statusBg = '#FFEBEE';
    } else if (summary.facePending) {
      statusLabel = 'Awaiting HR approval';
      statusColor = '#B45309';
      statusBg = '#FFF7ED';
    } else if (!summary.faceReady) {
      statusLabel = 'Face setup required';
      statusColor = '#C62828';
      statusBg = '#FFEBEE';
    } else if (summary.nextPunch === 'DONE') {
      statusLabel = 'Day complete';
      statusColor = TRADE_DESK.forest;
      statusBg = '#E8F5E9';
    } else if (summary.nextPunch === 'CHECK_OUT') {
      statusLabel = 'On duty';
      statusColor = '#1565C0';
      statusBg = '#E3F2FD';
    } else {
      statusLabel = 'Not checked in';
      statusColor = '#E65100';
      statusBg = '#FFF3E0';
    }
  }

  return (
    <View style={[styles.attCard, DESK.shadow]}>
      <Pressable onPress={onDetails}>
        <View style={styles.attTopRow}>
          <View style={styles.attAccent} />
          <View style={{ flex: 1 }}>
            <Text style={styles.attEyebrow}>ATTENDANCE</Text>
            <Text style={styles.attTitle}>My day</Text>
            <View style={[styles.attStatusPill, { backgroundColor: statusBg }]}>
              <Text style={[styles.attStatus, { color: statusColor }]}>{statusLabel}</Text>
            </View>
          </View>
          <MfgIcon name="calendar" size={24} color={TRADE_DESK.primary} />
        </View>
        {summary.linked ? (
          <View style={styles.attTimes}>
            <View style={styles.attTimeCol}>
              <Text style={styles.attTimeLabel}>Check in</Text>
              <Text style={styles.attTimeValue}>{summary.checkInAt ?? '—'}</Text>
            </View>
            <View style={styles.attDivider} />
            <View style={styles.attTimeCol}>
              <Text style={styles.attTimeLabel}>Check out</Text>
              <Text style={styles.attTimeValue}>{summary.checkOutAt ?? '—'}</Text>
            </View>
          </View>
        ) : (
          <Text style={{ fontSize: 13, color: theme.colors.onSurfaceVariant, marginTop: spacing.sm }}>
            {summary.error ?? 'Ask HR to link your employee profile'}
          </Text>
        )}
      </Pressable>
      {needsFaceReEnrollAfterReject ? (
        <Text style={styles.attHint}>
          Manager or HR rejected your last face photo. Submit a new enroll — they must approve before punch.
        </Text>
      ) : summary.facePending ? (
        <Text style={styles.attHint}>Company HR must approve your 3-angle face enroll in the admin panel before punch.</Text>
      ) : needsFaceEnroll ? (
        <Text style={styles.attHint}>Take centre, left & right photos — we match them (~90%) before submit.</Text>
      ) : null}
      <View style={styles.attActions}>
        {needsFaceEnroll && onEnrollFace ? (
          <Button mode="contained" icon="account-circle" onPress={onEnrollFace} style={styles.attActionBtn}>
            Enroll face
          </Button>
        ) : null}
        {needsFaceReEnrollAfterReject && onEnrollFace ? (
          <Button
            mode="contained"
            icon="camera"
            onPress={onEnrollFace}
            style={[styles.attActionBtn, { backgroundColor: '#C62828' }]}
          >
            Re-enroll face
          </Button>
        ) : null}
        {summary.facePending && !onReEnrollFace ? (
          <Text style={styles.attHint}>
            Waiting for approval — only manager/HR can retake or re-enroll your face.
          </Text>
        ) : null}
        {summary.facePending && onReEnrollFace ? (
          <Button mode="outlined" icon="camera" onPress={onReEnrollFace} style={styles.attActionBtn}>
            Retake photos (manager)
          </Button>
        ) : null}
        {checkoutGate === 'pending' ? (
          <Text style={styles.attHint}>
            Handover pending manager approval — check-out unlocks after approval.
          </Text>
        ) : null}
        {checkoutGate === 'manager' ? (
          <Text style={styles.attHint}>
            Today&apos;s counter needs manager approval in Biller counters before you can check out.
          </Text>
        ) : null}
        {summary.linked &&
        summary.faceReady &&
        checkoutGate === 'handover' &&
        onCloseCounterFirst ? (
          <Button
            mode="contained"
            icon="cash-register"
            onPress={onCloseCounterFirst}
            style={[styles.attActionBtn, { backgroundColor: '#C62828' }]}
          >
            Close counter & handover
          </Button>
        ) : null}
        {summary.linked &&
        summary.faceReady &&
        summary.nextPunch &&
        summary.nextPunch !== 'DONE' &&
        checkoutGate !== 'handover' &&
        checkoutGate !== 'pending' &&
        checkoutGate !== 'manager' ? (
          <Button
            mode="contained"
            icon="face-man"
            onPress={onPunch}
            style={[
              styles.attActionBtn,
              {
                backgroundColor:
                  summary.nextPunch === 'CHECK_OUT' ? '#DC2626' : TRADE_DESK.forestDeep,
              },
            ]}
          >
            {summary.nextPunch === 'CHECK_IN' ? 'Face check-in' : 'Face check-out'}
          </Button>
        ) : null}
      </View>
    </View>
  );
}

export type BillerSalesBillRow = {
  id: string;
  billNo: string;
  billDate: string;
  paymentMode?: string;
  paymentLabel?: string;
  payments?: Array<{ paymentMode?: string; amount?: number }>;
  grandTotal: number;
};

export function BillerRecentSalesCard({
  bills,
  periodLabel,
  loading,
  totalSales,
  onPressViewAll,
}: {
  bills: BillerSalesBillRow[];
  periodLabel: string;
  loading?: boolean;
  totalSales: number;
  onPressViewAll: () => void;
}) {
  return (
    <View style={[styles.recentSalesCard, DESK.shadow]}>
      <View style={styles.recentSalesHeader}>
        <View style={{ flex: 1 }}>
          <Text style={styles.recentSalesEyebrow}>REVENUE</Text>
          <Text style={styles.recentSalesTitle}>{periodLabel}</Text>
          <Text style={styles.recentSalesSub}>
            {formatInr(totalSales)} · {bills.length} bill{bills.length === 1 ? '' : 's'}
          </Text>
        </View>
        <Pressable onPress={onPressViewAll} hitSlop={8} style={styles.recentSalesCta}>
          <Text style={styles.recentSalesLink}>View all</Text>
        </Pressable>
      </View>
      {loading ? (
        <ActivityIndicator style={{ marginVertical: spacing.md }} color={TRADE_DESK.primary} />
      ) : bills.length === 0 ? (
        <Text style={styles.recentSalesEmpty}>No bills in this period yet.</Text>
      ) : (
        bills.slice(0, 6).map((b) => {
          const payLabel = retailPaymentDisplayLabel(b.paymentMode, b.payments, b.paymentLabel);
          const pm = paymentModeStyle(
            payLabel.includes('UPI') ? 'UPI' : payLabel.includes('Card') ? 'BANK' : b.paymentMode,
          );
          return (
            <View key={b.id} style={styles.recentSalesRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.recentSalesBillNo}>{b.billNo}</Text>
                <Text style={styles.recentSalesMeta}>{b.billDate}</Text>
              </View>
              <View style={[styles.payPill, { backgroundColor: pm.bg }]}>
                <Text style={[styles.payPillText, { color: pm.text }]} numberOfLines={1}>
                  {payLabel}
                </Text>
              </View>
              <Text style={styles.recentSalesAmount}>{formatInr(b.grandTotal)}</Text>
            </View>
          );
        })
      )}
    </View>
  );
}

export type BillerQuickLinkItem = {
  id: string;
  label: string;
  icon: MfgIconName;
  tint: string;
  iconColor: string;
  onPress: () => void;
};

export function BillerQuickLinkRow({ items }: { items: BillerQuickLinkItem[] }) {
  return (
    <View style={styles.quickSection}>
      <Text style={styles.quickSectionTitle}>SHORTCUTS</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.quickScroll}
      >
        {items.map((item) => (
          <Pressable
            key={item.id}
            onPress={item.onPress}
            style={({ pressed }) => [styles.quickItem, DESK.shadow, pressed && styles.quickItemPressed]}
          >
            <View style={[styles.quickIconCircle, { backgroundColor: item.tint }]}>
              <MfgIcon name={item.icon} size={22} color={item.iconColor} />
            </View>
            <Text style={styles.quickLabel}>{item.label}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

export function BillerShiftGate({
  step,
  attendance,
  onCheckIn,
  onEnrollFace,
  onOpenCounter,
  onHandover,
  onRefresh,
  refreshing,
}: {
  step: BillerShiftStep;
  attendance: BillerAttendanceSummary;
  onCheckIn: () => void;
  onEnrollFace?: () => void;
  onOpenCounter: () => void;
  onHandover: () => void;
  onRefresh?: () => void;
  refreshing?: boolean;
}) {
  if (step === 'ready' || step === 'loading') return null;

  let title = 'Complete setup to bill';
  let body = '';
  let primaryLabel: string | null = null;
  let primaryAction: (() => void) | null = null;
  let tone = C.closed;

  switch (step) {
    case 'pending_approval':
      title = 'Handover pending approval';
      body =
        'Your branch manager must approve the last cash handover before you can open today’s counter or bill.';
      tone = C.pending;
      break;
    case 'handover':
      title = 'Close shift in system';
      body =
        'An older business date is still marked open. Submit handover (₹0 cash if you did not sell), then open today’s counter.';
      primaryLabel = 'Close & handover';
      primaryAction = onHandover;
      tone = C.warn;
      break;
    case 'face_setup':
      title = attendance.faceRejected
        ? 'Face rejected — re-enroll'
        : attendance.facePending
          ? 'Face pending approval'
          : 'Enroll your face';
      body = attendance.faceRejected
        ? 'HR or branch manager rejected your last photo. Capture a new face enroll for approval.'
        : attendance.facePending
          ? 'Your photo was submitted. Branch manager must approve it before check-in and billing.'
          : 'Take a quick face photo on this phone. Manager approves it, then you can check in and open the counter.';
      primaryLabel =
        attendance.facePending && !attendance.faceRejected ? null : 'Enroll my face';
      primaryAction =
        attendance.facePending && !attendance.faceRejected ? null : onEnrollFace ?? null;
      tone = C.warn;
      break;
    case 'check_in':
      title = 'Check in first';
      body = 'Record your attendance at the branch, then open the counter to start billing.';
      primaryLabel = 'Check in with face';
      primaryAction = onCheckIn;
      tone = C.closed;
      break;
    case 'open_counter':
      title = 'Open counter';
      body = 'Enter opening cash in the drawer to unlock the product catalog and new bills.';
      primaryLabel = 'Open counter';
      primaryAction = onOpenCounter;
      tone = C.closed;
      break;
    default:
      break;
  }

  return (
    <View style={[styles.shiftGate, { backgroundColor: tone.bg, borderColor: tone.border }]}>
      <Text style={[styles.shiftGateTitle, { color: tone.text }]}>{title}</Text>
      <Text style={styles.shiftGateBody}>{body}</Text>
      {primaryLabel && primaryAction ? (
        <Button mode="contained" onPress={primaryAction} style={styles.shiftGateBtn}>
          {primaryLabel}
        </Button>
      ) : null}
      {onRefresh ? (
        <Button
          mode="text"
          compact
          loading={refreshing}
          onPress={onRefresh}
          style={{ alignSelf: 'flex-start', marginTop: 4 }}
        >
          Refresh status
        </Button>
      ) : null}
    </View>
  );
}

/** Compact bar on Bill tab */
export function BillerBillCounterBar({
  payload,
  blockReason,
  onOpenCounter,
  onCloseCounter,
}: {
  payload: BranchCounterTodayPayload;
  blockReason: BillerCounterBlockReason;
  onOpenCounter: () => void;
  onCloseCounter: () => void;
}) {
  const ui = getBillerCounterUi(payload, blockReason);
  const tone = counterTone(ui.kind);
  const open = blockReason === 'none';

  const onBarPress = () => {
    if (open) onCloseCounter();
    else if (ui.primaryAction === 'handover') onCloseCounter();
    else if (ui.primaryAction === 'open_counter') onOpenCounter();
  };

  return (
    <Pressable
      onPress={onBarPress}
      style={[styles.billBar, { backgroundColor: tone.bg, borderColor: tone.border }]}
    >
      <View style={[styles.statusDot, { backgroundColor: tone.dot }]} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.billBarTitle, { color: tone.text }]} numberOfLines={1}>
          {open ? `Counter open · ${payload.businessDate}` : ui.title}
        </Text>
        <Text style={styles.billBarSub} numberOfLines={2}>
          {open
            ? `${payload.shiftTotals?.billCount ?? 0} bills · ${formatInr(payload.shiftTotals?.totalSales ?? 0)}`
            : ui.subtitle}
        </Text>
      </View>
      <Text style={[styles.billBarAction, { color: tone.text }]}>
        {open ? 'Handover' : ui.primaryLabel || 'Dashboard'}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: spacing.lg, marginBottom: spacing.md },
  greet: { fontSize: 13, color: TRADE_DESK.muted, fontWeight: '600' },
  name: { fontSize: 26, fontWeight: '800', color: TRADE_DESK.text, marginTop: 2 },
  branchRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  branch: { fontSize: 13, color: TRADE_DESK.muted, flex: 1 },
  hero: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    borderRadius: 16,
    borderWidth: 1,
    padding: spacing.md,
  },
  heroTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  heroSectionLabel: { fontSize: 12, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase' },
  timeBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    padding: spacing.md,
    borderRadius: 14,
    borderWidth: 1,
  },
  timeBannerTitle: { fontSize: 14, fontWeight: '800' },
  timeBannerBody: { fontSize: 12, lineHeight: 17, color: TRADE_DESK.textSecondary, marginTop: 4 },
  sectionTitle: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
    color: TRADE_DESK.muted,
  },
  chartSection: { marginBottom: spacing.md },
  chartCard: {
    marginHorizontal: spacing.lg,
    padding: spacing.md,
    borderRadius: 20,
    backgroundColor: DESK.card,
  },
  chartBars: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: 72 },
  chartBarCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%' },
  chartBarLabel: { fontSize: 9, color: TRADE_DESK.muted, marginTop: 4, fontWeight: '600' },
  heroCompact: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    gap: spacing.sm,
  },
  heroCompactTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  heroCompactDot: { width: 8, height: 8, borderRadius: 4 },
  heroCompactTitle: { fontSize: 14, fontWeight: '800' },
  heroCompactMeta: { fontSize: 11, color: TRADE_DESK.muted, marginTop: 1 },
  heroHandoverBtn: { marginRight: -8, minWidth: 0 },
  totalsStrip: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.65)',
    borderRadius: 10,
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  totalsStripCell: { flex: 1, alignItems: 'center' },
  totalsStripValue: { fontSize: 13, fontWeight: '800', color: TRADE_DESK.text },
  totalsStripLabel: { fontSize: 9, fontWeight: '600', color: TRADE_DESK.muted, marginTop: 1 },
  dayBoard: {
    backgroundColor: 'rgba(255,255,255,0.55)',
    borderRadius: 10,
    padding: spacing.sm,
    gap: 4,
    marginBottom: spacing.xs,
  },
  dayRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  dayDot: { width: 8, height: 8, borderRadius: 4, marginTop: 5 },
  dayLabel: { fontSize: 13, fontWeight: '800', color: TRADE_DESK.text },
  dayStatus: { fontSize: 12, color: TRADE_DESK.muted, marginTop: 2, lineHeight: 17 },
  statusDot: { width: 10, height: 10, borderRadius: 5, marginTop: 6 },
  heroTitle: { fontSize: 18, fontWeight: '800' },
  heroSub: { fontSize: 13, color: TRADE_DESK.muted, marginTop: 4, lineHeight: 18 },
  heroMeta: { fontSize: 12, color: TRADE_DESK.muted, marginTop: spacing.sm },
  heroActions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  heroPrimary: { borderRadius: 12 },
  heroSecondary: { borderRadius: 12 },
  heroPendingNote: {
    marginTop: spacing.sm,
    fontSize: 13,
    lineHeight: 19,
    color: TRADE_DESK.textSecondary,
  },
  kpiGrid: {
    flexDirection: 'row',
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  kpiCard: {
    flex: 1,
    backgroundColor: DESK.card,
    borderRadius: 18,
    padding: spacing.md,
    alignItems: 'flex-start',
    gap: 6,
  },
  kpiIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiValue: { fontSize: 17, fontWeight: '800', color: TRADE_DESK.text },
  kpiLabel: { fontSize: 11, color: TRADE_DESK.muted, fontWeight: '600' },
  attCard: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    backgroundColor: DESK.card,
    borderRadius: 20,
    padding: spacing.lg,
  },
  attTopRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  attAccent: { width: 4, borderRadius: 4, backgroundColor: TRADE_DESK.forestDeep, alignSelf: 'stretch', minHeight: 48 },
  attEyebrow: { fontSize: 10, fontWeight: '800', letterSpacing: 0.8, color: TRADE_DESK.muted },
  attTitle: { fontSize: 18, fontWeight: '800', color: TRADE_DESK.text, marginTop: 2 },
  attStatusPill: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, marginTop: 8 },
  attStatus: { fontSize: 12, fontWeight: '800' },
  attActions: { marginTop: spacing.md, gap: spacing.sm },
  attActionBtn: { borderRadius: 14 },
  attTimes: { flexDirection: 'row', marginTop: spacing.md, alignItems: 'center', backgroundColor: DESK.canvas, borderRadius: 14, padding: spacing.md },
  attTimeCol: { flex: 1 },
  attTimeLabel: { fontSize: 11, color: TRADE_DESK.muted, fontWeight: '600' },
  attTimeValue: { fontSize: 20, fontWeight: '800', color: TRADE_DESK.text, marginTop: 2 },
  attDivider: { width: 1, height: 36, backgroundColor: TRADE_DESK.border, marginHorizontal: spacing.md },
  attHint: { fontSize: 12, color: '#B45309', marginTop: spacing.sm },
  quickSection: { marginBottom: spacing.lg },
  quickSectionTitle: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
    color: TRADE_DESK.muted,
  },
  quickScroll: {
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
    paddingBottom: 4,
  },
  quickItem: {
    width: 76,
    alignItems: 'center',
    paddingVertical: spacing.md,
    paddingHorizontal: 6,
    backgroundColor: DESK.card,
    borderRadius: 18,
    gap: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
  },
  quickItemPressed: { opacity: 0.92, transform: [{ scale: 0.98 }] },
  quickIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickLabel: { fontSize: 11, fontWeight: '800', color: TRADE_DESK.text, textAlign: 'center' },
  recentSalesCard: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    backgroundColor: DESK.card,
    borderRadius: 20,
    padding: spacing.lg,
  },
  recentSalesHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  recentSalesEyebrow: { fontSize: 10, fontWeight: '800', letterSpacing: 0.8, color: TRADE_DESK.muted },
  recentSalesTitle: { fontSize: 17, fontWeight: '800', color: TRADE_DESK.text, marginTop: 2 },
  recentSalesCta: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: DESK.canvas,
  },
  payPill: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, marginRight: spacing.sm },
  payPillText: { fontSize: 10, fontWeight: '800' },
  recentSalesSub: { fontSize: 12, color: TRADE_DESK.muted, marginTop: 2 },
  recentSalesLink: { fontSize: 13, fontWeight: '700', color: TRADE_DESK.primary },
  recentSalesEmpty: { fontSize: 13, color: TRADE_DESK.muted, marginTop: spacing.sm },
  recentSalesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: TRADE_DESK.border,
    marginTop: spacing.sm,
  },
  recentSalesBillNo: { fontSize: 14, fontWeight: '700', color: TRADE_DESK.text },
  recentSalesMeta: { fontSize: 11, color: TRADE_DESK.muted, marginTop: 2 },
  recentSalesAmount: { fontSize: 15, fontWeight: '800', color: TRADE_DESK.text },
  billBar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm,
    paddingVertical: 10,
    paddingHorizontal: spacing.md,
    borderRadius: 14,
    borderWidth: 1,
    gap: spacing.sm,
  },
  billBarTitle: { fontSize: 13, fontWeight: '800' },
  billBarSub: { fontSize: 11, color: TRADE_DESK.muted, marginTop: 2 },
  billBarAction: { fontSize: 12, fontWeight: '800' },
  shiftGate: {
    marginHorizontal: spacing.md,
    marginBottom: spacing.md,
    borderRadius: 16,
    borderWidth: 1,
    padding: spacing.lg,
  },
  shiftGateTitle: { fontSize: 17, fontWeight: '800' },
  shiftGateBody: { fontSize: 13, color: TRADE_DESK.muted, marginTop: spacing.sm, lineHeight: 19 },
  shiftGateBtn: { marginTop: spacing.md, borderRadius: 12, alignSelf: 'flex-start' },
});
