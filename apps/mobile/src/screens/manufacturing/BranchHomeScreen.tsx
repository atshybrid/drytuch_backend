import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, RefreshControl, View } from 'react-native';
import { CompositeNavigationProp, useFocusEffect, useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuth } from '../../lib/auth-context';
import { useBranch } from '../../lib/branch-context';
import {
  getUserPermissions,
  mfgCanBranchExpenses,
  mfgCanBranchSales,
  mfgCanBranchStock,
  mfgIsBranchManager,
} from '../../lib/branch-permissions';
import { counterApiMessage } from '../../lib/branch-counter-errors';
import { useBranchCounterDesk } from '../../hooks/use-branch-counter-desk';
import { useManagerBillerCounters } from '../../hooks/use-manager-biller-counters';
import { useForcePendingCounterSheet } from '../../hooks/use-force-pending-counter-sheet';
import { BillerCountersSheet, BILLER_COUNTERS_ATTENTION_SCREEN } from '../../components/branch-biller-counters-sheet';
import { formatInr } from '../../lib/format';
import { manufacturingApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import { buildManagerDashboardGroups } from '../../lib/manager-dashboard-modules';
import { useBranchDashboard } from '../../hooks/use-branch-dashboard';
import {
  TradeActivityFeed,
  TradeBranchSwitchingOverlay,
  TradeDashboardHero,
  TradeDeskScroll,
  TradeErrorBanner,
  TradeGlanceCarousel,
  TradeModuleSheet,
  TradePriorityPanel,
  TradeQuickActions,
  TradeSalesSection,
  TradeShortcutStrip,
  TradeBillerSalesMonitor,
  TradeWorkspaceSection,
} from '../../components/branch-trade-dashboard-ui';
import type { MfgIconName } from '../../components/mfg-icons';
import { LoadingState } from '../../components/ui';
import { BranchStackParamList, BranchTabParamList } from '../../navigation/types';
import { supplyBillIdFromActivity, type ActivityItem } from '../../hooks/use-branch-dashboard';
import { useIntervalWhileFocused } from '../../hooks/use-interval-while-focused';
import { ManagerPulseHome } from '../../features/manager-pulse/ManagerPulseHome';
import { PulseDeskScroll } from '../../features/manager-pulse/pulse-desk-scroll';

type BranchHomeNavigation = CompositeNavigationProp<
  BottomTabNavigationProp<BranchTabParamList, 'BranchHome'>,
  NativeStackNavigationProp<BranchStackParamList>
>;

export function BranchHomeScreen() {
  const { user } = useAuth();
  const { branch, switching } = useBranch();
  const navigation = useNavigation<BranchHomeNavigation>();
  const permissions = getUserPermissions(user);
  const isManager = mfgIsBranchManager(permissions);
  const { data, loading, error, reload } = useBranchDashboard(branch);
  const { payload: myCounter, reload: reloadMyCounter, approveSettlement } = useBranchCounterDesk(branch?.id);
  const managerCounters = useManagerBillerCounters(isManager ? branch?.id : null);
  const [countersOpen, setCountersOpen] = useState(false);
  useForcePendingCounterSheet(isManager, branch?.id, managerCounters, setCountersOpen);
  const [busyCounterId, setBusyCounterId] = useState<string | null>(null);
  const [moduleSheetOpen, setModuleSheetOpen] = useState(false);
  const [managerCashDanger, setManagerCashDanger] = useState(0);

  const companyName = user?.tenant?.businessName ?? 'Your company';
  const userName = user?.fullName ?? 'Branch user';
  const roleLabel = useMemo(() => {
    if (isManager) return 'Branch manager';
    const roles = user?.roles ?? [];
    const mfgRole = roles.find((r) => String(r.name ?? '').toUpperCase().includes('BRANCH'));
    return mfgRole?.name?.replace(/_/g, ' ') ?? 'Branch staff';
  }, [user?.roles, isManager]);

  const refreshAll = useCallback(async () => {
    const cashDeskP =
      isManager && branch?.id
        ? manufacturingApi.treasuryCashPosition(branch.id).then((res) => {
            const pos = unwrapData<{
              cashDesk?: { alerts?: Array<{ tone?: string }> };
            }>(res.data);
            const n = (pos.cashDesk?.alerts ?? []).filter((a) => a.tone === 'danger').length;
            setManagerCashDanger(n);
          }).catch(() => setManagerCashDanger(0))
        : Promise.resolve();
    await Promise.all([
      reload(),
      reloadMyCounter(),
      isManager ? managerCounters.loadPendingCount() : Promise.resolve(),
      cashDeskP,
    ]);
  }, [reload, reloadMyCounter, isManager, managerCounters.loadPendingCount, branch?.id]);

  useFocusEffect(useCallback(() => { void refreshAll(); }, [refreshAll]));
  useIntervalWhileFocused(
    15_000,
    !isManager && myCounter.billingStatus === 'CLOSED_PENDING',
    () => {
      void reloadMyCounter();
    },
  );
  useEffect(() => {
    if (switching) void refreshAll();
  }, [branch?.id, switching, refreshAll]);

  const attentionItems = useMemo(() => {
    const items = [...data.attention];
    if (isManager && managerCashDanger > 0) {
      items.unshift({
        id: 'counter-not-closed',
        title: 'Counter not closed',
        message: `${managerCashDanger} biller shift${managerCashDanger === 1 ? '' : 's'} left open — cash still in drawer. Open Cash ledger.`,
        tone: 'danger' as const,
        screen: 'BranchCashLedger',
      });
    }
    if (isManager && managerCounters.pendingCount > 0) {
      const n = managerCounters.pendingCount;
      items.unshift({
        id: 'pending-biller-counters',
        title: 'Biller counter handovers',
        message: `${n} biller counter${n === 1 ? '' : 's'} pending your approval`,
        tone: 'warning' as const,
        screen: BILLER_COUNTERS_ATTENTION_SCREEN,
      });
    }
    if (!isManager && myCounter.billingStatus === 'CLOSED_PENDING') {
      items.unshift({
        id: 'my-counter-pending',
        title: 'Your counter handover',
        message: 'Waiting for branch manager approval before you can open counter again',
        tone: 'info' as const,
        screen: 'BranchSale',
      });
    }
    if (!isManager && myCounter.billingStatus === 'OPEN_STALE') {
      items.unshift({
        id: 'my-counter-stale',
        title: 'Close previous counter',
        message: `Shift from ${myCounter.businessDate} still open — close from Sales tab`,
        tone: 'warning' as const,
        screen: 'BranchSale',
      });
    }
    return items;
  }, [
    data.attention,
    isManager,
    managerCounters.pendingCount,
    managerCashDanger,
    myCounter.billingStatus,
    myCounter.businessDate,
  ]);

  const navInbound = (tab?: 'transit' | 'pending' | 'completed' | 'all') => () =>
    navigation.navigate('BranchStockInbound', tab ? { tab } : undefined);

  const moduleHandlers = useMemo(
    () => ({
      newSale: () =>
        isManager ? navigation.navigate('BranchSale') : navigation.navigate('BranchBillingGate'),
      salesTab: () => navigation.navigate('BranchSale'),
      stockHub: () => navigation.navigate('BranchStock'),
      stockRequest: () => navigation.navigate('BranchStockRequest'),
      stockReceive: () => navInbound('pending')(),
      stockReturnToDepot: () => navigation.navigate('BranchStock', { hubTab: 'return' }),
      team: () => navigation.navigate('BranchTeam'),
      attendance: () => navigation.navigate('BranchAttendance'),
      expenses: () => navigation.navigate('BranchExpenses', isManager ? { tab: 'pending' } : undefined),
      reports: () => navigation.navigate('BranchReports'),
      finance: () => navigation.navigate('BranchFinance'),
      lowStock: () => navigation.navigate('BranchLowStock'),
      dayBook: () => navigation.navigate('BranchDayBook'),
      counters: () => {
        void managerCounters.openSheet().then(() => setCountersOpen(true));
      },
      salesReport: () => navigation.navigate('BranchSalesReport'),
      saleReturns: () => navigation.navigate('BranchSaleReturns'),
      newSaleReturn: () => navigation.navigate('BranchSaleReturnPick'),
      printerSettings: () => navigation.navigate('PrinterSettings'),
      fleet: () => navigation.navigate('BranchFleet'),
      branchOps: () => navigation.navigate('BranchOperations'),
    }),
    [isManager, navigation, managerCounters.openSheet],
  );

  const workspaceGroups = useMemo(() => {
    if (!isManager) return [];
    const pendingExpenseCount = Number(data.finance?.pendingExpenseCount ?? 0);
    return buildManagerDashboardGroups({
      permissions,
      isManager,
      lowStock: data.kpis.lowStock,
      pendingInbound: data.stock.pendingIn,
      pendingExpenses: pendingExpenseCount,
      pendingCounters: managerCounters.pendingCount,
      staffCount: data.attendance?.staff,
      presentToday: data.attendance?.present,
      handlers: moduleHandlers,
    });
  }, [isManager, permissions, data, managerCounters.pendingCount, moduleHandlers]);

  const onAttention = (screen: string) => {
    if (screen === BILLER_COUNTERS_ATTENTION_SCREEN) {
      void managerCounters.openSheet().then(() => setCountersOpen(true));
      return;
    }
    if (screen === 'BranchSale' || screen === 'BranchStock') {
      navigation.navigate(screen);
      return;
    }
    if (screen === 'BranchStockInbound') {
      navInbound('pending')();
      return;
    }
    if (screen === 'BranchLowStock' || screen === 'BranchAttendance') {
      navigation.navigate(screen as 'BranchLowStock' | 'BranchAttendance');
      return;
    }
    if (screen === 'BranchCashLedger' || screen === 'BranchFinance') {
      navigation.navigate(screen as 'BranchCashLedger' | 'BranchFinance');
      return;
    }
    if (screen === 'BranchCounterHandover') {
      navigation.navigate('BranchCounterHandover');
      return;
    }
    if (screen === 'BranchExpenses') {
      navigation.navigate('BranchExpenses', isManager ? { tab: 'pending' } : undefined);
      return;
    }
    (navigation.navigate as (name: string) => void)(screen);
  };

  const onActivityPress = (item: ActivityItem) => {
    if (item.type === 'sale') {
      const billId = supplyBillIdFromActivity(item);
      navigation.navigate('BranchSalesReport', {
        period: 'today',
        ...(billId ? { openBillId: billId } : {}),
      });
      return;
    }
    if (item.type === 'stock') {
      navInbound('transit')();
      return;
    }
    if (item.type === 'expense') {
      navigation.navigate('BranchExpenses');
      return;
    }
    navigation.navigate('BranchFinance');
  };

  const onBellPress = () => {
    const first = attentionItems[0];
    if (first) onAttention(first.screen);
  };

  const chart =
    data.salesChart.length > 0
      ? data.salesChart
      : Array.from({ length: 7 }).map((_, i) => ({
          date: `d-${i}`,
          label: '—',
          total: 0,
        }));

  const glanceItems = useMemo(() => {
    const items: Array<{
      key: string;
      label: string;
      value: string;
      trend?: number | null;
      context?: string;
      contextTone?: 'alert' | 'neutral';
      icon: MfgIconName;
      tintKey: 'sales' | 'bills' | 'cash' | 'stock';
    }> = [];
    if (mfgCanBranchSales(permissions)) {
      items.push({
        key: 'sales',
        label: 'Sales',
        value: formatInr(data.kpis.todaySales),
        trend: data.kpis.salesTrend,
        icon: 'sale',
        tintKey: 'sales',
      });
      items.push({
        key: 'bills',
        label: 'Bills',
        value: String(data.kpis.billCount),
        trend: data.kpis.billCountTrend,
        icon: 'receipt',
        tintKey: 'bills',
      });
      items.push({
        key: 'cash',
        label: 'Cash',
        value: formatInr(data.payments.cash),
        trend: data.kpis.cashCollectedTrend,
        icon: 'cash',
        tintKey: 'cash',
      });
      items.push({
        key: 'upi',
        label: 'UPI',
        value: formatInr(data.payments.upi),
        icon: 'wallet',
        tintKey: 'bills',
      });
      items.push({
        key: 'card',
        label: 'Card',
        value: formatInr(data.payments.card),
        icon: 'card',
        tintKey: 'sales',
      });
    }
    if (mfgCanBranchStock(permissions)) {
      items.push({
        key: 'stock',
        label: 'Low stock',
        value: String(data.kpis.lowStock),
        context: data.kpis.lowStock > 0 ? 'Needs reorder' : 'Healthy',
        contextTone: data.kpis.lowStock > 0 ? 'alert' : 'neutral',
        icon: 'inventory',
        tintKey: 'stock',
      });
    }
    return items;
  }, [permissions, data.kpis]);

  const onGlancePress = (key: string) => {
    switch (key) {
      case 'sales':
      case 'bills':
        navigation.navigate('BranchSale');
        break;
      case 'cash':
        navigation.navigate('BranchDayBook');
        break;
      case 'stock':
        navigation.navigate('BranchLowStock');
        break;
      default:
        break;
    }
  };

  const managerShortcuts = useMemo(() => {
    const actions: Array<{ id: string; label: string; icon: MfgIconName; onPress: () => void }> = [];
    if (mfgCanBranchStock(permissions)) {
      actions.push({ id: 'stock', label: 'Stock', icon: 'inventory', onPress: moduleHandlers.stockHub });
      actions.push({ id: 'receive', label: 'Receive', icon: 'inbox', onPress: moduleHandlers.stockReceive });
      actions.push({ id: 'request', label: 'Request', icon: 'truck', onPress: moduleHandlers.stockRequest });
      actions.push({
        id: 'stock-return',
        label: 'Stock return',
        icon: 'archive',
        onPress: moduleHandlers.stockReturnToDepot,
      });
    }
    if (mfgCanBranchExpenses(permissions)) {
      actions.push({ id: 'expense', label: 'Expense', icon: 'wallet', onPress: moduleHandlers.expenses });
    }
    if (actions.length < 5 && (isManager || mfgCanBranchStock(permissions))) {
      actions.push({ id: 'team', label: 'Team', icon: 'people', onPress: moduleHandlers.team });
    }
    return actions.slice(0, 5);
  }, [permissions, moduleHandlers, isManager]);

  const staffQuickActions = useMemo(() => {
    const actions: Array<{ id: string; label: string; icon: MfgIconName; onPress: () => void }> = [];
    if (mfgCanBranchSales(permissions)) {
      actions.push({ id: 'new-sale', label: 'New sale', icon: 'sale', onPress: moduleHandlers.newSale });
    }
    if (mfgCanBranchStock(permissions)) {
      actions.push({ id: 'stock', label: 'Stock', icon: 'inventory', onPress: moduleHandlers.stockHub });
    }
    if (mfgCanBranchExpenses(permissions)) {
      actions.push({ id: 'expense', label: 'Expense', icon: 'wallet', onPress: moduleHandlers.expenses });
    }
    actions.push({
      id: 'more',
      label: 'More',
      icon: 'more',
      onPress: () => navigation.navigate('BranchMore'),
    });
    return actions.slice(0, 4);
  }, [permissions, moduleHandlers, navigation]);

  const workspaceGroupsTrimmed = useMemo(
    () =>
      workspaceGroups
        .map((g) => ({
          ...g,
          modules: g.modules.filter((m) => m.id !== 'new-sale'),
        }))
        .filter((g) => g.modules.length > 0),
    [workspaceGroups],
  );

  const showManagerPulse = isManager && mfgCanBranchSales(permissions);

  const heroMetrics = useMemo(() => {
    if (!mfgCanBranchSales(permissions) || !isManager) return undefined;
    return [
      {
        key: 'today',
        label: 'Today',
        value: formatInr(data.kpis.todaySales),
        onPress: () => navigation.navigate('BranchSalesReport'),
      },
      {
        key: 'bills',
        label: 'Bills',
        value: String(data.kpis.billCount),
        onPress: () => navigation.navigate('BranchSale'),
      },
      {
        key: 'mtd',
        label: 'Branch MTD',
        value: formatInr(data.mtdSales),
        onPress: () => navigation.navigate('BranchSalesReport'),
      },
    ];
  }, [permissions, isManager, data.kpis, data.mtdSales, navigation]);

  const heroMetricsCaption = useMemo(() => {
    if (!isManager || !mfgCanBranchSales(permissions)) return undefined;
    const n = data.kpis.billCount;
    return `Branch sales today · ${n} bill${n === 1 ? '' : 's'} · Cash ${formatInr(data.payments.cash)} · UPI ${formatInr(data.payments.upi)}`;
  }, [isManager, permissions, data.kpis.billCount, data.payments]);

  if (!branch) return <LoadingState message="No branch assigned" />;
  if (loading && !data.kpis.todaySales && !data.attention.length) return <LoadingState />;

  return (
    <View style={{ flex: 1 }}>
      {switching ? <TradeBranchSwitchingOverlay branchName={branch.name} /> : null}

      {showManagerPulse ? (
        <PulseDeskScroll refreshControl={<RefreshControl refreshing={loading} onRefresh={refreshAll} />}>
          <ManagerPulseHome
            userName={userName}
            companyName={companyName}
            branch={branch}
            attentionItems={attentionItems}
            onAttention={onAttention}
            onBellPress={attentionItems.length ? onBellPress : undefined}
            onAvatarPress={() => navigation.navigate('BranchMyProfile')}
            onOpenSalesReport={() => navigation.navigate('BranchSalesReport')}
            todaySales={data.kpis.todaySales}
            mtdSales={data.mtdSales}
            billCount={data.kpis.billCount}
            payments={data.payments}
            salesChart={chart}
            salesByStaff={data.salesByStaff}
            activity={data.activity}
            onPressBiller={(staffKey) =>
              navigation.navigate('BranchSalesReport', { period: 'today', billerKey: staffKey })
            }
            deputationNote={
              branch.deskContext?.isDeputation
                ? 'Temporary deputation — working at this branch until HQ ends the assignment'
                : undefined
            }
          />

          {error ? <TradeErrorBanner message={error} /> : null}

          <TradeShortcutStrip
            actions={managerShortcuts}
            onMore={workspaceGroupsTrimmed.length ? () => setModuleSheetOpen(true) : undefined}
          />
          <TradeWorkspaceSection groups={workspaceGroupsTrimmed} />
          <TradeActivityFeed items={data.activity} onItemPress={onActivityPress} />
        </PulseDeskScroll>
      ) : (
        <TradeDeskScroll refreshControl={<RefreshControl refreshing={loading} onRefresh={refreshAll} />}>
          <>
            <TradeDashboardHero
              variant="light"
              userName={userName}
              roleLabel={roleLabel}
              companyName={companyName}
              branch={branch}
              branches={[branch]}
              onSelectBranch={() => undefined}
              contextLine={
                branch.deskContext?.isDeputation
                  ? 'Temporary deputation — you are working at this branch until HQ ends the assignment'
                  : undefined
              }
              attentionCount={attentionItems.length}
              onBellPress={attentionItems.length ? onBellPress : undefined}
              onAvatarPress={() => navigation.navigate('BranchMyProfile')}
              displayDate={data.displayDate || 'Today'}
              metrics={heroMetrics}
              metricsCaption={heroMetricsCaption}
              branchPulse={
                isManager && mfgCanBranchSales(permissions)
                  ? {
                      todaySalesLabel: formatInr(data.kpis.todaySales),
                      billCount: data.kpis.billCount,
                      mtdLabel: formatInr(data.mtdSales),
                      onOpenBills: () => navigation.navigate('BranchSale'),
                      onOpenReport: () => navigation.navigate('BranchSalesReport'),
                    }
                  : undefined
              }
              primaryAction={
                isManager && mfgCanBranchSales(permissions)
                  ? { label: 'New sale', onPress: moduleHandlers.newSale }
                  : undefined
              }
            />

            <TradePriorityPanel
              items={attentionItems}
              onPress={onAttention}
              branchName={branch.name}
              todaySales={data.kpis.todaySales}
              voiceBriefing={isManager}
            />

            {mfgCanBranchSales(permissions) ? (
              <TradeSalesSection
                totalLabel={formatInr(data.kpis.todaySales)}
                trend={data.kpis.salesTrend}
                chart={chart}
                payments={data.payments}
                onPress={() => navigation.navigate('BranchSalesReport')}
              />
            ) : null}

            {isManager && mfgCanBranchSales(permissions) ? (
              <TradeBillerSalesMonitor
                todayTotal={data.kpis.todaySales}
                rows={data.salesByStaff}
                onPressReport={() => navigation.navigate('BranchSalesReport', { period: 'today' })}
                onPressBiller={(staffKey) =>
                  navigation.navigate('BranchSalesReport', { period: 'today', billerKey: staffKey })
                }
              />
            ) : null}
          </>

          {error ? <TradeErrorBanner message={error} /> : null}

          {isManager ? (
            <>
              <TradeShortcutStrip
                actions={managerShortcuts}
                onMore={workspaceGroupsTrimmed.length ? () => setModuleSheetOpen(true) : undefined}
              />
              <TradeWorkspaceSection groups={workspaceGroupsTrimmed} />
            </>
          ) : (
            <>
              <TradeGlanceCarousel
                displayDate={data.displayDate || 'Today'}
                items={glanceItems}
                onItemPress={onGlancePress}
              />
              <TradeQuickActions actions={staffQuickActions} />
            </>
          )}

          <TradeActivityFeed items={data.activity} onItemPress={onActivityPress} />
        </TradeDeskScroll>
      )}

      <TradeModuleSheet visible={moduleSheetOpen} groups={workspaceGroupsTrimmed} onClose={() => setModuleSheetOpen(false)} />

      {isManager ? (
        <BillerCountersSheet
          visible={countersOpen}
          onClose={() => setCountersOpen(false)}
          scope={managerCounters.scope}
          counters={managerCounters.counters}
          pendingCount={managerCounters.pendingCount}
          loading={managerCounters.loading}
          onChangeScope={(s) => void managerCounters.changeScope(s)}
          actionBusyId={busyCounterId}
          onApprove={(id) => {
            setBusyCounterId(id);
            void approveSettlement(id, true, 'Approved from manager dashboard')
              .then(async (body) => {
                const remainingOp = Number(
                  (body as { remainingPendingForOperator?: number })?.remainingPendingForOperator ?? 0,
                );
                const left = await managerCounters.loadPendingCount();
                await managerCounters.changeScope('pending');
                if (remainingOp > 0) {
                  Alert.alert(
                    'Approved one handover',
                    `This biller still has ${remainingOp} more pending handover(s). Approve all in this list before they can open today’s counter.`,
                  );
                } else if (left > 0) {
                  Alert.alert(
                    'Approved',
                    `${left} other pending handover(s) remain for this branch. Approve all biller cash handovers (not bank transfers).`,
                  );
                } else {
                  Alert.alert('Approved', 'Biller can open today’s counter after they refresh the dashboard.');
                }
                if (left <= 0) setCountersOpen(false);
                void refreshAll();
              })
              .catch((e) => Alert.alert('Failed', counterApiMessage(e)))
              .finally(() => setBusyCounterId(null));
          }}
          onReject={(id) => {
            setBusyCounterId(id);
            void approveSettlement(id, false, 'Rejected from manager dashboard')
              .then(() => {
                Alert.alert(
                  'Handover rejected',
                  'Biller must open Dashboard → close counter again with correct cash count.',
                );
                void managerCounters.changeScope(managerCounters.scope);
                void managerCounters.loadPendingCount();
              })
              .catch((e) => Alert.alert('Failed', counterApiMessage(e)))
              .finally(() => setBusyCounterId(null));
          }}
        />
      ) : null}
    </View>
  );
}
