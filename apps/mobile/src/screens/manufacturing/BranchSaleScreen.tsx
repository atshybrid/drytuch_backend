import React, { useCallback, useMemo, useState } from 'react';
import { Alert, RefreshControl, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Banner, Button, Card, Chip, Divider, List, Text, useTheme } from 'react-native-paper';
import { manufacturingApi } from '../../lib/api';
import { useBranch } from '../../lib/branch-context';
import { useAuth } from '../../lib/auth-context';
import { formatInr, formatIstDateTime, todayIso } from '../../lib/format';
import { isCounterOpenForToday } from '../../lib/branch-counter-utils';
import { unwrapData } from '../../lib/unwrap';
import {
  getUserPermissions,
  mfgBillerSalesMineOnly,
  mfgIsBranchManager,
} from '../../lib/branch-permissions';
import { counterApiMessage } from '../../lib/branch-counter-errors';
import { EmptyState, LoadingState } from '../../components/ui';
import {
  SalesDeskCounterCard,
  SalesDeskOpenCounterSheet,
  SalesDeskShiftKpis,
} from '../../components/manufacturing/branch-manager-sales-ui';
import { BillerSalesTrendChart, BillerShiftTimeBanner } from '../../components/manufacturing/biller-desk-ui';
import { retailPaymentDisplayLabel } from './sales/split-payment-utils';
import { computeBillerShiftTimeAlert } from '../../lib/biller-shift-time';
import { mergeShiftTotalsForDisplay } from '../../lib/biller-sales-totals';
import { counterOpeningCash, counterShiftBusinessDate } from '../../lib/branch-counter-utils';
import { useBillerSelfAttendanceSummary } from '../../hooks/use-biller-self-attendance-summary';
import { daysAgoIso } from '../../lib/format';
import {
  ManagerDashboardScroll,
  ManagerQuickActionsBar,
  ManagerTabHeader,
  type ManagerAction,
} from '../../components/manufacturing/branch-manager-dashboard';
import { useBranchCounterDesk } from '../../hooks/use-branch-counter-desk';
import { useIntervalWhileFocused } from '../../hooks/use-interval-while-focused';
import { BranchStackParamList } from '../../navigation/types';
import { spacing } from '../../theme/design-tokens';
import { navigateToBillerShiftTab } from '../../lib/biller-shift-nav';

type BillRow = {
  id: string;
  billNo: string;
  billDate: string;
  createdAt: string;
  customerName?: string;
  paymentMode?: string;
  paymentLabel?: string;
  payments?: Array<{ paymentMode?: string; amount?: number }>;
  grandTotal: number;
  lineCount?: number;
};

export function BranchSaleScreen() {
  const { branch } = useBranch();
  const { user } = useAuth();
  const navigation = useNavigation<NativeStackNavigationProp<BranchStackParamList>>();
  const theme = useTheme();
  const permissions = getUserPermissions(user);
  const isManager = mfgIsBranchManager(permissions);
  const mineOnly = mfgBillerSalesMineOnly(permissions, branch?.deskRole);
  const { summary: attendance } = useBillerSelfAttendanceSummary();

  const {
    payload,
    loading: counterLoading,
    error: counterError,
    reload: reloadCounter,
    openCounter,
    approveSettlement,
  } = useBranchCounterDesk(branch?.id);
  const [billsLoading, setBillsLoading] = useState(true);
  const [bills, setBills] = useState<BillRow[]>([]);
  const [openSheet, setOpenSheet] = useState(false);
  const [opening, setOpening] = useState(false);
  const [teamPending, setTeamPending] = useState<
    Array<{ id: string; operatorName: string; businessDate: string; actualCash?: number | null }>
  >([]);

  const shiftTimeAlert = useMemo(
    () => computeBillerShiftTimeAlert(payload, attendance),
    [payload, attendance],
  );

  const displayTotals = useMemo(
    () => mergeShiftTotalsForDisplay(payload.shiftTotals, bills, counterOpeningCash(payload)),
    [payload, payload.shiftTotals, bills],
  );

  const displayPayload = useMemo(
    () => ({ ...payload, shiftTotals: displayTotals }),
    [payload, displayTotals],
  );

  const salesChartPoints = useMemo(() => {
    const byDate = new Map<string, number>();
    for (const b of bills) {
      const d = b.billDate.slice(0, 10);
      byDate.set(d, (byDate.get(d) ?? 0) + b.grandTotal);
    }
    const days: Array<{ date: string; label: string; total: number }> = [];
    for (let i = 6; i >= 0; i -= 1) {
      const iso = daysAgoIso(i);
      const d = new Date(`${iso}T12:00:00+05:30`);
      const label = d.toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'Asia/Kolkata' });
      days.push({ date: iso, label, total: byDate.get(iso) ?? 0 });
    }
    return days;
  }, [bills]);

  const displayDate = useMemo(() => {
    if (payload.displayDate) return payload.displayDate;
    const d = payload.todayCalendarDate;
    try {
      return new Date(`${d}T12:00:00+05:30`).toLocaleDateString('en-IN', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'Asia/Kolkata',
      });
    } catch {
      return d || 'Today';
    }
  }, [payload.displayDate, payload.todayCalendarDate]);

  const loadBills = useCallback(async () => {
    if (!branch) return;
    setBillsLoading(true);
    try {
      const shiftDate = counterShiftBusinessDate(payload);
      const res = await manufacturingApi.retailBranchSalesReport(branch.id, {
        from: shiftDate,
        to: shiftDate,
        mineOnly,
      });
      const data = unwrapData<{ bills?: BillRow[] }>(res.data);
      const rows = (data.bills ?? []) as BillRow[];
      rows.sort((a, b) => {
        const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return tb - ta;
      });
      setBills(rows);
    } catch {
      setBills([]);
    } finally {
      setBillsLoading(false);
    }
  }, [branch, mineOnly, payload]);

  const loadTeamPending = useCallback(async () => {
    if (!branch || !isManager) {
      setTeamPending([]);
      return;
    }
    try {
      const res = await manufacturingApi.branchCounterPendingSettlements(branch.id);
      const data = unwrapData<{ settlements?: typeof teamPending }>(res.data);
      setTeamPending(data.settlements ?? []);
    } catch {
      setTeamPending([]);
    }
  }, [branch, isManager]);

  const reload = useCallback(async () => {
    await Promise.all([reloadCounter(), loadBills(), loadTeamPending()]);
  }, [reloadCounter, loadBills, loadTeamPending]);

  useFocusEffect(useCallback(() => { void reload(); }, [reload]));

  const awaitingHandover = !isManager && payload.billingStatus === 'CLOSED_PENDING';
  useIntervalWhileFocused(20_000, awaitingHandover, () => {
    void reloadCounter();
  });

  const billingReady = payload.billingStatus === 'OPEN';

  const onNewSale = () => {
    if (payload.billingStatus === 'OPEN') {
      navigation.navigate('BranchNewSale');
      return;
    }
    if (payload.billingStatus === 'OPEN_STALE') {
      Alert.alert(
        'Settle previous shift first',
        'Use Shift tab → Settlement to close the old counter, then bill again.',
        [
          { text: 'Go to Dashboard', onPress: () => navigateToBillerShiftTab(navigation) },
          { text: 'OK' },
        ],
      );
      return;
    }
    if (payload.billingStatus === 'CLOSED_PENDING') {
      Alert.alert(
        'Counter blocked',
        isManager
          ? 'Approve the pending handover before this biller can sell again.'
          : 'Your handover is waiting for manager approval.',
      );
      return;
    }
    if (isManager) {
      navigation.navigate('BranchNewSale');
      return;
    }
    setOpenSheet(true);
  };

  const quickActions: ManagerAction[] = [
    { id: 'new-sale', label: 'New sale', icon: 'cart-plus', onPress: onNewSale },
    { id: 'voice', label: 'Voice sale', icon: 'microphone', onPress: () => navigation.navigate('BranchVoiceSale') },
    { id: 'bills', label: "Today's bills", icon: 'file-document-outline', onPress: () => navigation.navigate('BranchSalesReport') },
    {
      id: 'start-return',
      label: 'Sale return',
      icon: 'backup-restore',
      onPress: () => navigation.navigate('BranchSaleReturnPick'),
    },
    ...(isManager
      ? [
          {
            id: 'returns',
            label: 'Pending refunds',
            icon: 'cash-refund',
            onPress: () => navigation.navigate('BranchSaleReturns'),
          },
        ]
      : []),
    { id: 'print', label: 'Print last', icon: 'printer-outline', onPress: () => {} },
  ].filter((a) => {
    if (a.id === 'voice' && !billingReady) return false;
    if (a.id === 'new-sale' && !isManager && payload.billingStatus === 'CLOSED_PENDING') return false;
    if (a.id === 'print' && !bills.length) return false;
    return true;
  });

  const counterStatusKnown =
    Boolean(payload.todayCalendarDate) || payload.billingStatus !== 'NOT_OPENED';
  const initialLoad = (counterLoading || billsLoading) && !counterStatusKnown;
  if (initialLoad) return <LoadingState message="Loading bill desk…" />;

  return (
    <View style={{ flex: 1 }}>
      <ManagerDashboardScroll
        refreshControl={<RefreshControl refreshing={counterLoading || billsLoading} onRefresh={reload} />}
      >
        <ManagerTabHeader
          noInset
          title={isManager ? 'Sales' : 'Bill desk'}
          subtitle={isManager ? 'Bills, counter & shift totals' : 'Counter, cash · UPI · card & today’s bills'}
          branchName={branch?.name}
          trailing={
            <Chip compact icon={isManager ? 'shield-account' : 'account'}>
              {isManager ? 'Manager' : 'Biller'}
            </Chip>
          }
        />

        {counterError ? (
          <Banner visible icon="alert-circle-outline" style={{ marginHorizontal: spacing.lg, marginBottom: spacing.sm }}>
            {counterError}
          </Banner>
        ) : null}

        {!isManager ? <BillerShiftTimeBanner alert={shiftTimeAlert} /> : null}

        <View style={{ paddingHorizontal: spacing.lg, marginBottom: spacing.md }}>
          <SalesDeskCounterCard
            payload={displayPayload}
            shiftTimeAlert={isManager ? undefined : shiftTimeAlert}
            showSettlementAction={!isManager}
            onOpenCounter={() => setOpenSheet(true)}
            onCloseCounter={() => navigation.navigate('BranchCounterHandover')}
          />
        </View>

        {isManager && teamPending.length > 0 ? (
          <Card mode="elevated" style={{ marginHorizontal: spacing.lg, marginBottom: spacing.md }}>
            <Card.Title title="Pending handovers" titleVariant="titleMedium" />
            <Card.Content style={{ paddingTop: 0 }}>
              {teamPending.map((row) => (
                <List.Item
                  key={row.id}
                  title={row.operatorName}
                  description={`${row.businessDate}${row.actualCash != null ? ` · Cash ${formatInr(row.actualCash)}` : ''}`}
                  right={() => (
                    <Button
                      compact
                      mode="contained-tonal"
                      onPress={() => {
                        void approveSettlement(row.id, true, 'Approved from Sales desk')
                          .then(async () => {
                            Alert.alert('Approved', `${row.operatorName} can open a new counter.`);
                            await reload();
                          })
                          .catch((e) => Alert.alert('Failed', counterApiMessage(e)));
                      }}
                    >
                      Approve
                    </Button>
                  )}
                />
              ))}
            </Card.Content>
          </Card>
        ) : null}

        {!isManager && payload.billingStatus === 'CLOSED_PENDING' ? (
          <Banner visible icon="information-outline" style={{ marginHorizontal: spacing.lg, marginBottom: spacing.md }}>
            Handover pending manager approval. New sale and open counter are blocked.
          </Banner>
        ) : null}

        <SalesDeskShiftKpis
          totals={displayTotals}
          trends={payload.salesTrend}
          displayDate={displayDate}
          dateCaption={
            payload.billingStatus === 'OPEN'
              ? `Live · ${payload.businessDate}`
              : payload.billingStatus === 'OPEN_STALE'
                ? `Unsettled ${payload.businessDate}`
                : undefined
          }
        />

        {!isManager ? <BillerSalesTrendChart points={salesChartPoints} /> : null}

        <ManagerQuickActionsBar primary={quickActions[0]} secondary={quickActions.slice(1)} />

        <Text variant="titleMedium" style={{ fontWeight: '600', paddingHorizontal: spacing.lg, marginBottom: spacing.sm }}>
          {mineOnly ? 'Your bills today' : 'Recent bills'}
        </Text>

        {bills.length === 0 ? (
          <EmptyState message="No bills yet" />
        ) : (
          <Card mode="elevated" style={{ marginHorizontal: spacing.lg, marginBottom: spacing.lg }}>
            {bills.slice(0, 8).map((item, idx) => (
              <React.Fragment key={item.id}>
                <List.Item
                  title={formatInr(item.grandTotal)}
                  description={
                    item.createdAt
                      ? `${item.billNo} · ${formatIstDateTime(item.createdAt)}`
                      : item.billNo
                  }
                  left={(p) => <List.Icon {...p} icon="receipt" />}
                  right={() => (
                    <Text variant="labelSmall" style={{ alignSelf: 'center', color: theme.colors.onSurfaceVariant }}>
                      {retailPaymentDisplayLabel(item.paymentMode, item.payments, item.paymentLabel)}
                    </Text>
                  )}
                />
                {idx < Math.min(bills.length, 8) - 1 ? <Divider /> : null}
              </React.Fragment>
            ))}
          </Card>
        )}
      </ManagerDashboardScroll>

      <SalesDeskOpenCounterSheet
        visible={openSheet}
        onDismiss={() => setOpenSheet(false)}
        submitting={opening}
        onSubmit={async (cash) => {
          setOpening(true);
          try {
            const next = await openCounter(cash);
            setOpenSheet(false);
            if (isCounterOpenForToday(next)) {
              navigation.navigate('BranchNewSale');
            } else {
              await reloadCounter();
            }
          } catch (e) {
            Alert.alert('Could not open counter', counterApiMessage(e));
          } finally {
            setOpening(false);
          }
        }}
      />
    </View>
  );
}
