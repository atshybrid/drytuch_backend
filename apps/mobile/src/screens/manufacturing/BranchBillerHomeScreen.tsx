import React, { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect, useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuth } from '../../lib/auth-context';
import {
  getUserPermissions,
  mfgIsBranchManager,
} from '../../lib/branch-permissions';
import { useManagerCounterApprovalDesk } from '../../hooks/use-manager-counter-approval-desk';
import { BillerCountersSheet } from '../../components/branch-biller-counters-sheet';
import { useBranch } from '../../lib/branch-context';
import { daysAgoIso, todayIso } from '../../lib/format';
import { manufacturingApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import { SalesDeskOpenCounterSheet } from '../../components/manufacturing/branch-manager-sales-ui';
import type { BillerSalesBillRow } from '../../components/manufacturing/biller-desk-ui';
import { mergeShiftTotalsForDisplay } from '../../lib/biller-sales-totals';
import { counterOpeningCash, counterShiftBusinessDate, isCounterOpenForToday, isQuietStaleCounter } from '../../lib/branch-counter-utils';
import { useBillerCounterGate } from '../../hooks/use-biller-counter-gate';
import { useIntervalWhileFocused } from '../../hooks/use-interval-while-focused';
import { useBillerSelfAttendanceSummary } from '../../hooks/use-biller-self-attendance-summary';
import { useBillerShiftFlow } from '../../hooks/use-biller-shift-flow';
import { getBillerCounterUi } from '../../lib/biller-counter-ui';
import { navigateToBillerBillTab } from '../../lib/biller-shift-nav';
import type { BranchStackParamList, BranchTabParamList } from '../../navigation/types';
import { LoadingState } from '../../components/ui';
import { BillerHomeScreen } from '../../features/biller/v2/BillerHomeScreen';
import { useBillerHomeV2 } from '../../features/biller/use-biller-home-v2';
import { B } from '../../features/biller/v2/theme';

export function BranchBillerHomeScreen() {
  const { user } = useAuth();
  const permissions = getUserPermissions(user);
  const isManager = mfgIsBranchManager(permissions);
  const { branch, loading: branchLoading } = useBranch();
  const navigation = useNavigation<NativeStackNavigationProp<BranchStackParamList>>();
  const homeRoute = useRoute<RouteProp<BranchTabParamList, 'BranchHome'>>();
  const {
    payload,
    loading: counterLoading,
    reload: reloadCounter,
    blockReason,
    canBill,
    openSheet,
    opening,
    openCounterSheet,
    dismissOpenSheet,
    submitOpenCounter,
    closeCounter,
  } = useBillerCounterGate();
  const { summary: attendance, reload: reloadAttendance } = useBillerSelfAttendanceSummary();
  const { step: shiftStep } = useBillerShiftFlow(
    counterLoading,
    attendance,
    payload,
    blockReason,
    canBill,
  );
  const [recentBills, setRecentBills] = useState<BillerSalesBillRow[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const managerApprovals = useManagerCounterApprovalDesk(branch?.id, isManager, () => {
    void reloadCounter();
  });

  const loadSales = useCallback(async () => {
    if (!branch) return;
    try {
      const from = daysAgoIso(6);
      const to = todayIso();
      const res = await manufacturingApi.retailBranchSalesReport(branch.id, {
        from,
        to,
        mineOnly: true,
      });
      const data = unwrapData<{ bills?: Array<Record<string, unknown>> }>(res.data);
      const rows = (data.bills ?? []).map((b) => ({
        id: String(b.id),
        billNo: String(b.billNo ?? '—'),
        billDate: String(b.billDate ?? '').slice(0, 10),
        paymentMode: b.paymentMode != null ? String(b.paymentMode) : undefined,
        paymentLabel: b.paymentLabel != null ? String(b.paymentLabel) : undefined,
        payments: Array.isArray(b.payments)
          ? (b.payments as Array<{ paymentMode?: string; amount?: number }>).map((p) => ({
              paymentMode: p.paymentMode != null ? String(p.paymentMode) : undefined,
              amount: Number(p.amount ?? 0),
            }))
          : undefined,
        grandTotal: Number(b.grandTotal ?? 0),
      }));
      setRecentBills(rows);
    } catch {
      setRecentBills([]);
    }
  }, [branch]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        reloadCounter(),
        loadSales(),
        reloadAttendance(),
        isManager ? managerApprovals.managerCounters.loadPendingCount() : Promise.resolve(),
      ]);
    } finally {
      setRefreshing(false);
    }
  }, [
    reloadCounter,
    loadSales,
    reloadAttendance,
    isManager,
    managerApprovals.managerCounters.loadPendingCount,
  ]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
      if (homeRoute.params?.promptOpenCounter) {
        navigation.setParams({ promptOpenCounter: undefined });
        openCounterSheet();
      }
    }, [refresh, homeRoute.params?.promptOpenCounter, navigation, openCounterSheet]),
  );

  useIntervalWhileFocused(20_000, blockReason === 'pending_approval', () => {
    void reloadCounter();
  });

  const goBillTab = useCallback(() => {
    navigateToBillerBillTab(navigation);
  }, [navigation]);

  const shiftBillsForTotals = useMemo(() => {
    const shiftDate = counterShiftBusinessDate(payload);
    return recentBills.filter((b) => b.billDate.slice(0, 10) === shiftDate);
  }, [recentBills, payload]);

  const displayPayload = useMemo(
    () => ({
      ...payload,
      shiftTotals: mergeShiftTotalsForDisplay(
        payload.shiftTotals,
        shiftBillsForTotals,
        counterOpeningCash(payload),
      ),
    }),
    [payload, shiftBillsForTotals],
  );

  const branchLabel = `${branch?.code ?? ''}${branch?.name ? `-${branch.name}` : ''}`.replace(/^-/, '') || 'Branch';

  const homeV2 = useBillerHomeV2({
    navigation,
    userName: user?.fullName ?? 'Biller',
    branchLabel,
    payload,
    displayPayload,
    blockReason,
    canBill,
    shiftStep,
    attendance,
    shiftBills: shiftBillsForTotals,
    refreshing,
    onRefresh: () => void refresh(),
    submitOpenCounter,
    closeCounter,
    goBillTab,
    openCounterSheet,
    onBell: isManager ? () => managerApprovals.setCountersOpen(true) : undefined,
  });

  if (branchLoading && !branch) return <LoadingState message="Loading your branch…" />;

  const counterUi = getBillerCounterUi(payload, blockReason);
  const rollingQuietStale = isQuietStaleCounter(payload);

  return (
    <View style={{ flex: 1, backgroundColor: B.bg }}>
      <BillerHomeScreen
        data={homeV2.data}
        defaultHandoverManagerId={homeV2.defaultHandoverManagerId}
        refreshing={homeV2.refreshing}
        onRefresh={homeV2.onRefresh}
        onCheckIn={homeV2.onCheckIn}
        onOpenCounter={async (opening, _cash) => homeV2.onOpenCounter(opening)}
        openCounterSubmitting={opening}
        onCloseCounter={homeV2.onCloseCounter}
        onNewBill={homeV2.onNewBill}
        onBell={homeV2.onBell}
      />

      <SalesDeskOpenCounterSheet
        visible={openSheet && (blockReason === 'not_open' || rollingQuietStale)}
        title={counterUi.primaryAction === 'open_counter' ? counterUi.title : 'Start today’s counter'}
        subtitle={counterUi.subtitle}
        hint={
          rollingQuietStale
            ? 'Yesterday had no bills — it will be closed automatically when you continue.'
            : undefined
        }
        onDismiss={dismissOpenSheet}
        submitting={opening}
        onSubmit={async (cash) => {
          const next = await submitOpenCounter(cash);
          if (next && isCounterOpenForToday(next)) goBillTab();
        }}
      />

      {isManager ? (
        <BillerCountersSheet
          visible={managerApprovals.countersOpen}
          onClose={() => managerApprovals.setCountersOpen(false)}
          scope={managerApprovals.managerCounters.scope}
          counters={managerApprovals.managerCounters.counters}
          pendingCount={managerApprovals.managerCounters.pendingCount}
          loading={managerApprovals.managerCounters.loading}
          onChangeScope={(s) => void managerApprovals.managerCounters.changeScope(s)}
          actionBusyId={managerApprovals.busyCounterId}
          onApprove={managerApprovals.onApprove}
          onReject={managerApprovals.onReject}
        />
      ) : null}
    </View>
  );
}
