import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuth } from '../../lib/auth-context';
import { useBranch } from '../../lib/branch-context';
import { getUserPermissions, mfgIsBranchManager } from '../../lib/branch-permissions';
import { counterApiMessage } from '../../lib/branch-counter-errors';
import { useBranchCounterDesk } from '../../hooks/use-branch-counter-desk';
import { useIntervalWhileFocused } from '../../hooks/use-interval-while-focused';
import type { BranchCounterTodayPayload } from '../../lib/branch-counter-types';
import { isCounterOpenForToday } from '../../lib/branch-counter-utils';
import { OpenCounterSheet, salesDeskScreenStyle } from '../../components/branch-sales-desk-ui';
import { TRADE_DESK } from '../../components/branch-trade-dashboard-ui';
import { BranchStackParamList } from '../../navigation/types';
import { spacing } from '../../theme/design-tokens';
import { ManagerHandoverPendingPanel } from '../../components/manufacturing/manager-handover-pending-panel';
import { navigateToBillerBillTab } from '../../lib/biller-shift-nav';

function routeFromPayload(
  p: BranchCounterTodayPayload,
  goNewSale: () => void,
  goHandover: () => void,
  showSheet: () => void,
  blockPending: () => void,
  blockStale: () => void,
  blockSettledClosed: () => void,
) {
  if (p.billingStatus === 'CLOSED_PENDING') {
    blockPending();
    return;
  }
  if (p.billingStatus === 'OPEN_STALE') {
    blockStale();
    return;
  }
  if (isCounterOpenForToday(p)) {
    goNewSale();
    return;
  }
  if (p.billingStatus === 'NOT_OPENED') {
    const settled =
      (p.shiftTotals?.billCount ?? 0) > 0 || (p.shiftTotals?.totalSales ?? 0) > 0;
    if (settled) {
      if (p.permissions.canBillWithoutCounterOpen) {
        goNewSale();
        return;
      }
      blockSettledClosed();
      return;
    }
    if (p.permissions.canBillWithoutCounterOpen) {
      goNewSale();
      return;
    }
    showSheet();
    return;
  }
  Alert.alert('Counter not open', 'Open counter with opening cash before billing.');
}

export function BranchBillingGateScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<BranchStackParamList>>();
  const { branch } = useBranch();
  const { user } = useAuth();
  const permissions = getUserPermissions(user);
  const isManager = mfgIsBranchManager(permissions);

  const { payload, reload, openCounter } = useBranchCounterDesk(branch?.id, isManager);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [blockedPending, setBlockedPending] = useState(false);
  const [blockedStale, setBlockedStale] = useState(false);
  const [blockedSettled, setBlockedSettled] = useState(false);
  const [checking, setChecking] = useState(true);

  const goNewSale = useCallback(() => {
    navigation.replace('BranchNewSale');
  }, [navigation]);

  const goHandover = useCallback(() => {
    navigation.replace('BranchCounterHandover');
  }, [navigation]);

  const syncGate = useCallback(async () => {
    if (!branch) return;
    setChecking(true);
    try {
      const p = await reload();
      setBlockedPending(false);
      setBlockedStale(false);
      setBlockedSettled(false);
      routeFromPayload(
        p,
        goNewSale,
        goHandover,
        () => setSheetOpen(true),
        () => setBlockedPending(true),
        () => setBlockedStale(true),
        () => setBlockedSettled(true),
      );
    } finally {
      setChecking(false);
    }
  }, [branch, reload, goNewSale, goHandover]);

  useFocusEffect(
    useCallback(() => {
      void syncGate();
    }, [syncGate]),
  );

  useIntervalWhileFocused(20_000, blockedPending, () => {
    void syncGate();
  });

  const handleOpen = async (openingCash: number) => {
    setSubmitting(true);
    try {
      const next = await openCounter(openingCash);
      setSheetOpen(false);
      setBlockedPending(false);
      if (isCounterOpenForToday(next)) {
        goNewSale();
        return;
      }
      if (next.billingStatus === 'OPEN_STALE') {
        Alert.alert(
          'Close previous shift first',
          `Counter for ${next.businessDate} is still open. Close and hand over before billing today.`,
          [
            { text: 'Close shift', onPress: goHandover },
            { text: 'Cancel', onPress: () => navigation.goBack() },
          ],
        );
      }
    } catch (e) {
      Alert.alert('Could not open counter', counterApiMessage(e));
    } finally {
      setSubmitting(false);
    }
  };

  if (blockedSettled) {
    return (
      <View style={[salesDeskScreenStyle(), { flex: 1, padding: spacing.lg, justifyContent: 'center' }]}>
        <Text style={{ fontSize: 20, fontWeight: '800', color: TRADE_DESK.text }}>Counter closed for today</Text>
        <Text style={{ marginTop: spacing.md, color: TRADE_DESK.muted, lineHeight: 22 }}>
          Shift handover is done. Start a new counter on Dashboard when you are ready to sell again.
        </Text>
        <Text
          onPress={() => navigation.goBack()}
          style={{ marginTop: spacing.xl, color: TRADE_DESK.primary, fontWeight: '800', textAlign: 'center' }}
        >
          Back to Dashboard
        </Text>
      </View>
    );
  }

  if (checking && !blockedPending && !blockedStale && !sheetOpen) {
    return (
      <View style={[salesDeskScreenStyle(), { flex: 1, alignItems: 'center', justifyContent: 'center' }]}>
        <ActivityIndicator color={TRADE_DESK.primary} />
        <Text style={{ marginTop: spacing.md, color: TRADE_DESK.muted, fontWeight: '600' }}>
          Checking counter status…
        </Text>
      </View>
    );
  }

  if (blockedStale) {
    return (
      <View style={[salesDeskScreenStyle(), { flex: 1, padding: spacing.lg, justifyContent: 'center' }]}>
        <Text style={{ fontSize: 20, fontWeight: '800', color: TRADE_DESK.text }}>Previous shift still open</Text>
        <Text style={{ marginTop: spacing.md, color: TRADE_DESK.muted, lineHeight: 22 }}>
          Close the earlier business date and hand over cash before opening today&apos;s counter or creating a sale.
        </Text>
        <Text
          onPress={goHandover}
          style={{ marginTop: spacing.xl, color: TRADE_DESK.primary, fontWeight: '800' }}
        >
          Close & handover
        </Text>
        <Text
          onPress={() => void syncGate()}
          style={{ marginTop: spacing.md, color: TRADE_DESK.primary, fontWeight: '700', textAlign: 'center' }}
        >
          Refresh status
        </Text>
        <Text
          onPress={() => navigation.goBack()}
          style={{ marginTop: spacing.md, color: TRADE_DESK.muted, fontWeight: '700', textAlign: 'center' }}
        >
          Go back
        </Text>
      </View>
    );
  }

  if (blockedPending) {
    return (
      <View style={[salesDeskScreenStyle(), { flex: 1 }]}>
        <ManagerHandoverPendingPanel
          branchName={branch?.name}
          pendingDate={payload.pendingSettlementDate ?? payload.businessDate}
          refreshing={checking}
          onRefresh={() => void syncGate()}
          onGoDashboard={() => navigation.goBack()}
        />
      </View>
    );
  }

  return (
    <OpenCounterSheet
      visible={sheetOpen}
      onDismiss={() => {
        setSheetOpen(false);
        navigation.goBack();
      }}
      onSubmit={handleOpen}
      submitting={submitting}
    />
  );
}
