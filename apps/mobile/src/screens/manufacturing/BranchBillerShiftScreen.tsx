import React, { useCallback, useEffect, useState } from 'react';
import { Alert, RefreshControl, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text } from 'react-native-paper';
import { useBranch } from '../../lib/branch-context';
import { ManagerDashboardScroll, ManagerTabHeader } from '../../components/manufacturing/branch-manager-dashboard';
import { SalesDeskOpenCounterSheet, SalesDeskShiftKpis } from '../../components/manufacturing/branch-manager-sales-ui';
import { BillerAttendanceCard, BillerCounterHero } from '../../components/manufacturing/biller-desk-ui';
import { useBillerCounterGate } from '../../hooks/use-biller-counter-gate';
import { useBillerSelfAttendanceSummary } from '../../hooks/use-biller-self-attendance-summary';
import { useBillerShiftFlow } from '../../hooks/use-biller-shift-flow';
import { navigateBillerFaceEnroll, navigateBillerFacePunch } from '../../lib/biller-attendance-nav';
import {
  billerCheckoutBlockedMessage,
  billerCheckoutGate,
  billerOpenCounterBlockedByAttendance,
} from '../../lib/biller-counter-attendance-order';
import { BranchStackParamList } from '../../navigation/types';
import { spacing } from '../../theme/design-tokens';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import { enrichCounterPayloadShiftTotals } from '../../lib/counter-shift-display';
import type { BranchCounterTodayPayload } from '../../lib/branch-counter-types';

export function BranchBillerShiftScreen() {
  const { branch } = useBranch();
  const navigation = useNavigation<NativeStackNavigationProp<BranchStackParamList>>();
  const {
    payload,
    loading: counterLoading,
    blockReason,
    canBill,
    reload: reloadCounter,
    openSheet,
    opening,
    openCounterSheet,
    dismissOpenSheet,
    submitOpenCounter,
  } = useBillerCounterGate(branch?.id);
  const { summary: attendance, reload: reloadAttendance } = useBillerSelfAttendanceSummary();
  const { canEndShift } = useBillerShiftFlow(counterLoading, attendance, payload, blockReason, canBill);
  const [refreshing, setRefreshing] = useState(false);
  const [displayPayload, setDisplayPayload] = useState<BranchCounterTodayPayload>(payload);

  useEffect(() => {
    if (!branch?.id) {
      setDisplayPayload(payload);
      return;
    }
    void enrichCounterPayloadShiftTotals(branch.id, payload, { mineOnly: true }).then(setDisplayPayload);
  }, [branch?.id, payload]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([reloadCounter(), reloadAttendance()]);
    } finally {
      setRefreshing(false);
    }
  }, [reloadCounter, reloadAttendance]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const displayDate = payload.displayDate ?? payload.todayCalendarDate ?? 'Today';
  const shiftDateCaption =
    payload.billingStatus === 'OPEN_STALE'
      ? `Unsettled ${payload.businessDate} — close handover, then open ${payload.todayCalendarDate}`
      : payload.billingStatus === 'OPEN'
        ? `Live shift · ${payload.businessDate}`
        : undefined;

  return (
    <View style={{ flex: 1 }}>
      <ManagerDashboardScroll refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}>
        <ManagerTabHeader
          noInset
          title="Shift & cash"
          subtitle="Open · track sales · close with handover"
          branchName={branch?.name}
        />

        <BillerCounterHero
          payload={displayPayload}
          blockReason={blockReason}
          onOpenCounter={() => {
            const attBlock = billerOpenCounterBlockedByAttendance(attendance);
            if (attBlock) {
              Alert.alert('Check in first', attBlock);
              return;
            }
            openCounterSheet();
          }}
          onCloseCounter={() => navigation.navigate('BranchCounterHandover')}
          onStartBilling={() => navigation.getParent()?.navigate('BranchSale' as never)}
        />

        <BillerAttendanceCard
          summary={attendance}
          checkoutGate={billerCheckoutGate(payload)}
          onCloseCounterFirst={() => navigation.navigate('BranchCounterHandover')}
          onPunch={() => {
            if (!attendance.nextPunch || attendance.nextPunch === 'DONE') return;
            if (attendance.nextPunch === 'CHECK_OUT' && billerCheckoutBlockedMessage(payload)) {
              navigation.navigate('BranchCounterHandover');
              return;
            }
            navigateBillerFacePunch(navigation, attendance, attendance.nextPunch);
          }}
          onEnrollFace={() => navigateBillerFaceEnroll(navigation, attendance)}
          onDetails={() => navigation.navigate('BranchSelfAttendance')}
        />

        {canEndShift ? (
          <Text
            style={{
              marginHorizontal: spacing.lg,
              marginBottom: spacing.sm,
              fontSize: 12,
              color: TRADE_DESK.muted,
              fontWeight: '600',
            }}
          >
            Close counter & handover first, then face check-out.
          </Text>
        ) : null}

        <Text
          style={{
            marginHorizontal: spacing.lg,
            marginBottom: spacing.sm,
            fontSize: 12,
            color: TRADE_DESK.muted,
            fontWeight: '600',
          }}
        >
          Shift totals (current open session)
        </Text>

        <SalesDeskShiftKpis
          totals={displayPayload.shiftTotals}
          trends={displayPayload.salesTrend}
          displayDate={displayDate}
          dateCaption={shiftDateCaption}
        />
      </ManagerDashboardScroll>

      <SalesDeskOpenCounterSheet
        visible={openSheet && blockReason === 'not_open'}
        onDismiss={dismissOpenSheet}
        submitting={opening}
        onSubmit={async (cash) => {
          const next = await submitOpenCounter(cash);
          if (!next && blockReason === 'stale_shift') {
            Alert.alert('Close old shift first', 'Use Close & handover on the card above.');
          }
        }}
      />
    </View>
  );
}
