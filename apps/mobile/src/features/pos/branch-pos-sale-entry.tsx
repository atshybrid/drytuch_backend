/**
 * Manufacturing branch Sales tab — Hivery POS UI with existing counter gate, catalog, and APIs.
 */
import React, { useCallback, useMemo } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuth } from '../../lib/auth-context';
import { useBranch } from '../../lib/branch-context';
import {
  getUserPermissions,
  mfgCanBranchSales,
  mfgIsBillerDesk,
  mfgIsBranchManager,
} from '../../lib/branch-permissions';
import { useBillerCounterGate } from '../../hooks/use-biller-counter-gate';
import { navigateToBillerDashboardTab } from '../../lib/biller-shift-nav';
import { useBranchStock } from '../../hooks/use-branch-stock';
import { useFgCatalog } from '../../lib/use-fg-catalog';
import { useMfgGstTreatment } from '../../hooks/use-mfg-gst-treatment';
import { catalogFromBranchStock, catalogFromFgProducts, mergeCatalog } from '../../screens/manufacturing/sales/sale-utils';
import { LoadingState } from '../../components/ui';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import {
  CounterClosedForTodayPanel,
  ManagerHandoverPendingPanel,
} from '../../components/manufacturing/manager-handover-pending-panel';
import { useIntervalWhileFocused } from '../../hooks/use-interval-while-focused';
import type { BranchStackParamList } from '../../navigation/types';
import { PosFlow } from './PosNavigator';
import { PosProvider } from './store';
import { PosBridgeProvider } from './pos-bridge';
import { catalogToPosItems } from './pos-catalog';

export function BranchPosSaleEntry() {
  const { branch } = useBranch();
  const { user } = useAuth();
  const navigation = useNavigation<NativeStackNavigationProp<BranchStackParamList>>();
  const permissions = getUserPermissions(user);
  const isManager = mfgIsBranchManager(permissions);
  const isBiller = mfgIsBillerDesk(permissions);
  const branchDeskSales = mfgCanBranchSales(permissions);
  const {
    payload: counterPayload,
    blockReason: counterBlockReason,
    canBill: counterCanBill,
    loading: counterGateLoading,
    reload: reloadCounterGate,
  } = useBillerCounterGate();
  const managerDesk = counterPayload.permissions.canBillWithoutCounterOpen;
  const managerMayBillWithoutCounter = isManager || managerDesk;

  const {
    items: stockItems,
    loading: stockLoading,
    reload: reloadStock,
    saleGstTreatment: stockGstTreatment,
  } = useBranchStock(branch?.id);
  const { products: fgProducts } = useFgCatalog(branch?.id);
  const { gstTreatment: settingsGst, refresh: refreshGst } = useMfgGstTreatment();
  const gstTreatment = stockGstTreatment ?? settingsGst ?? 'TAXABLE';

  const catalog = useMemo(() => {
    const fgList = fgProducts ?? [];
    if (stockItems.length > 0) {
      return mergeCatalog(stockItems as Array<Record<string, unknown>>, fgList);
    }
    if (fgList.length) {
      return catalogFromFgProducts(fgList, stockItems);
    }
    return catalogFromBranchStock(stockItems);
  }, [stockItems, fgProducts]);

  const posItems = useMemo(() => catalogToPosItems(catalog), [catalog]);
  const branchLabel = branch
    ? [branch.code, branch.name].filter(Boolean).join(' · ')
    : 'Branch outlet';

  useFocusEffect(
    useCallback(() => {
      void reloadStock();
      void refreshGst();
    }, [reloadStock, refreshGst]),
  );

  useFocusEffect(
    useCallback(() => {
      if (isBiller || isManager) void reloadCounterGate();
    }, [isBiller, isManager, reloadCounterGate]),
  );

  const handoverPending =
    counterBlockReason === 'pending_approval' || counterPayload.billingStatus === 'CLOSED_PENDING';
  useIntervalWhileFocused(20_000, handoverPending, () => {
    void reloadCounterGate();
  });

  const counterStatusKnown =
    Boolean(counterPayload.todayCalendarDate) ||
    counterPayload.billingStatus !== 'NOT_OPENED' ||
    Boolean(counterPayload.pendingSettlement);
  const billingBlocked =
    branchDeskSales && counterStatusKnown && !counterCanBill && !managerMayBillWithoutCounter;

  if (!branch?.id) {
    return <LoadingState message="Select a branch…" />;
  }

  if (stockLoading && catalog.length === 0) {
    return <LoadingState message="Loading products…" />;
  }

  if (branchDeskSales && counterGateLoading && !counterStatusKnown) {
    return (
      <View style={{ flex: 1, backgroundColor: TRADE_DESK.bg }}>
        <LoadingState message="Checking counter…" />
      </View>
    );
  }

  if (billingBlocked) {
    const settledToday =
      counterPayload.billingStatus === 'NOT_OPENED' && (counterPayload.shiftTotals?.billCount ?? 0) > 0;
    const blockShell = (child: React.ReactNode) => (
      <View style={{ flex: 1, backgroundColor: TRADE_DESK.bg }}>
        <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>{child}</SafeAreaView>
      </View>
    );
    if (counterBlockReason === 'pending_approval' || counterPayload.billingStatus === 'CLOSED_PENDING') {
      return blockShell(
        <ManagerHandoverPendingPanel
          branchName={branch?.name}
          pendingDate={counterPayload.pendingSettlementDate ?? counterPayload.businessDate}
          refreshing={counterGateLoading}
          onRefresh={() => void reloadCounterGate()}
          onGoDashboard={() => navigateToBillerDashboardTab(navigation)}
        />,
      );
    }
    if (counterBlockReason === 'stale_shift' || counterBlockReason === 'wrong_date') {
      return blockShell(
        <CounterClosedForTodayPanel
          variant="handover"
          onGoDashboard={() => navigation.navigate('BranchCounterHandover')}
        />,
      );
    }
    return blockShell(
      <CounterClosedForTodayPanel
        variant={settledToday ? 'closed' : 'not_started'}
        managerDesk={managerDesk}
        onGoDashboard={() => navigateToBillerDashboardTab(navigation)}
      />,
    );
  }

  return (
    <PosProvider catalogItems={posItems}>
      <PosBridgeProvider
        branchId={branch.id}
        branchLabel={branchLabel}
        gstTreatment={gstTreatment}
        catalog={catalog}
        onAfterSale={() => {
          void reloadStock();
          if (isBiller) void reloadCounterGate();
        }}
      >
        <PosFlow />
      </PosBridgeProvider>
    </PosProvider>
  );
}
