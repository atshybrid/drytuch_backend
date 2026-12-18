import React, { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { RefreshControl, Text, View } from 'react-native';
import { IconButton } from 'react-native-paper';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useTheme } from 'react-native-paper';
import { cafeApi } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { usePrinter } from '../../lib/printer-context';
import { unwrapData } from '../../lib/unwrap';
import { LoadingState } from '../../components/ui';
import { AppScreen } from '../../components/ui/AppScreen';
import { CafeStackParamList, CafeTabParamList } from '../../navigation/types';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { cafeHasDedicatedShiftTab, getCafeNavProfile } from '../../lib/cafe-nav-config';
import {
  cafeCanBilling,
  cafeCanCashApprove,
  cafeCanViewCounterLedger,
  cafeShowsPersonalCounterShiftCard,
} from '../../lib/cafe-permissions';
import { canAccess } from '../../lib/cafe-role-access';
import { useCafeSettlementAlerts } from '../../hooks/use-cafe-settlement-alerts';
import { type OwnerBusinessDeskData } from '../../components/cafe/CafeOwnerBusinessDesk';
import { CafeDeskCounterCard } from '../../components/cafe/CafeDeskCounterCard';
import { CafeSettlementPendingCard } from '../../components/cafe/CafeSettlementPendingCard';
import { CafeDashboardHeader, type RecentActivityRow } from '../../components/cafe/dashboard/DashboardUi';
import { cafeDashboardAccent, userInitials } from '../../lib/cafe-dashboard-theme';
import { CafeOwnerDashboard } from '../../components/cafe/dashboard/CafeOwnerDashboard';
import { CafeManagerOpsDesk } from '../../components/cafe/dashboard/CafeManagerOpsDesk';
import { CafeCounterDesk } from '../../components/cafe/dashboard/CafeCounterDesk';
import { CafeWorkStateAttendanceCard } from '../../components/cafe/CafeWorkStateAttendanceCard';
import { filterPassesByTab, parsePassRow } from '../../lib/cafe-pass-types';
import {
  resolveCafeBillingFromDesk,
  showDeskCounterShiftCard,
} from '../../lib/cafe-counter-status';
import { todayIst } from '../../lib/cafe-date-ist';
import type { PendingTokenRow } from '../../components/cafe/CafePendingTokensList';
import { fetchCafeBillingStatusForApp, fetchCafeCounterDesk } from '../../lib/cafe-fetch-counter-desk';
import { navigateFromCafeTab } from '../../navigation/cafe-stack-nav';
import { useCafeCounterGate } from '../../lib/cafe-counter-gate-context';
import { mapCafeTokenQueueResponse, type CafeOrderWorkflow } from '../../lib/cafe-map-token-queue';
import { sortCafeDeskTokens } from '../../lib/cafe-sort-tokens';
import { CafeCapabilityGuard } from '../../components/cafe/CafeRouteGuard';
import {
  EMPTY_OWNER_BUSINESS_DESK,
  mergeOwnerBusinessDesk,
} from '../../lib/cafe-owner-desk';

export function CafeHomeScreen() {
  return (
    <CafeCapabilityGuard capability="tab.desk">
      <CafeHomeScreenInner />
    </CafeCapabilityGuard>
  );
}

function CafeHomeScreenInner() {
  const theme = useTheme();
  const { user } = useAuth();
  const navigation = useNavigation<BottomTabNavigationProp<CafeTabParamList>>();
  const stackNav = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();
  const navProfile = getCafeNavProfile(user);
  const showOwnerDesk = canAccess(user, 'desk.owner');
  const showManagerDeskUi = canAccess(user, 'desk.manager');
  const isManagerDesk = showManagerDeskUi;
  const isOwnerDesk = showOwnerDesk;
  const isBillerDesk = canAccess(user, 'desk.biller');
  const { config, nativeAvailable } = usePrinter();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [cafeName, setCafeName] = useState('');
  const [stats, setStats] = useState({
    open: 0,
    bills: 0,
    sales: 0,
    kots: 0,
    tableOrders: 0,
    todayItems: 0,
  });
  const [ownerActivity, setOwnerActivity] = useState<RecentActivityRow[]>([]);
  const [tokens, setTokens] = useState<PendingTokenRow[]>([]);
  const [orderWorkflow, setOrderWorkflow] = useState<CafeOrderWorkflow>('STANDARD');
  const [lowStock, setLowStock] = useState(0);
  const [draftPayroll, setDraftPayroll] = useState(0);
  const [cashToday, setCashToday] = useState(0);
  const [upiToday, setUpiToday] = useState(0);
  const [financePending, setFinancePending] = useState(0);
  const [pendingHandovers, setPendingHandovers] = useState(0);
  const [counterStatus, setCounterStatus] = useState<string>('NOT_OPENED');
  const [ledgerReady, setLedgerReady] = useState(true);
  const [counterSyncFailed, setCounterSyncFailed] = useState(false);
  const [counterCarryover, setCounterCarryover] = useState(false);
  const [shiftBusinessDate, setShiftBusinessDate] = useState('');
  const [counterShift, setCounterShift] = useState({
    openingCash: 0,
    cashSales: 0,
    cashExpenses: 0,
    expectedInDrawer: 0,
  });
  /** Sales card uses counter shift window (desk summary), not whole calendar day. */
  const [shiftScopedSales, setShiftScopedSales] = useState(false);

  const printerOk =
    nativeAvailable &&
    config.enabled &&
    config.deviceAddress &&
    (!config.dualBluetoothPrinters || Boolean(config.kotDeviceAddress));
  const canBill = cafeCanBilling(user);
  const showCounterLedger = cafeCanViewCounterLedger(user);
  const showPersonalCounterCard = cafeShowsPersonalCounterShiftCard(user);
  const showOrderBoard = canAccess(user, 'desk.token_queue') && !isOwnerDesk;
  const [ownerDesk, setOwnerDesk] = useState<OwnerBusinessDeskData | null>(null);
  const [activePassCount, setActivePassCount] = useState<number | null>(null);
  const [expiringPasses, setExpiringPasses] = useState(0);
  const [expensePending, setExpensePending] = useState(0);
  const [sessionOpenedAt, setSessionOpenedAt] = useState<string | null>(null);
  const {
    refresh: refreshCounterGate,
    awaitingManagerApproval,
    needsPriorSettlement: gateNeedsPrior,
    sessionStatus: gateSessionStatus,
    shiftBusinessDate: gateShiftDate,
    primaryBlocker,
  } = useCafeCounterGate();
  const [requiresPriorSettlement, setRequiresPriorSettlement] = useState(false);
  const [deskBillingOpen, setDeskBillingOpen] = useState(false);
  useCafeSettlementAlerts(
    (isManagerDesk || isOwnerDesk) && cafeCanCashApprove(user),
  );

  useLayoutEffect(() => {
    navigation.setOptions({
      headerTitle: cafeName || (isOwnerDesk ? 'Desk' : 'Desk'),
      headerRight: isBillerDesk && canAccess(user, 'route.CafeVoiceBilling')
        ? () => (
            <IconButton
              icon="microphone"
              accessibilityLabel="Voice billing"
              onPress={() => navigateFromCafeTab(navigation, 'CafeVoiceBilling')}
            />
          )
        : undefined,
    });
  }, [navigation, cafeName, isOwnerDesk, isBillerDesk, user]);

  const loadTokens = useCallback(async () => {
    if (!showOrderBoard) return;
    try {
      const res = await cafeApi.tokenQueue();
      const mapped = mapCafeTokenQueueResponse(res.data);
      setTokens(mapped.tokens);
      setOrderWorkflow(mapped.orderWorkflow);
      setStats((prev) => ({ ...prev, open: mapped.tokens.length }));
    } catch {
      setTokens([]);
    }
  }, [showOrderBoard]);

  const load = useCallback(async (opts?: { silent?: boolean }) => {
    const silent = opts?.silent ?? false;
    if (silent) setRefreshing(true);
    else setLoading(true);
    try {
      let usedShiftSales = false;
      const d = todayIst();
      const managerExtras = isManagerDesk
        ? [
            cafeApi.listPayrollRuns(),
            cafeApi.customerPasses(true),
            cafeApi.cashPendingCounts().catch(() => ({ data: { total: 0 } } as { data: { total: number } })),
          ]
        : [];
      const ownerPassReq =
        isOwnerDesk && canAccess(user, 'route.CafePassesList')
          ? cafeApi.customerPasses(false)
          : null;
      const ownerMovementsReq =
        isOwnerDesk && canAccess(user, 'route.CafeInventoryAdmin')
          ? cafeApi.listMovements().catch(() => ({ data: { movements: [] } }))
          : null;
      const ownerBillsReq = isOwnerDesk ? cafeApi.listBills(d, d).catch(() => ({ data: { bills: [] } })) : null;
      const billsReq =
        (canBill || isManagerDesk) && !showCounterLedger ? cafeApi.listBills(d, d) : null;
      const counterDeskPackReq = showPersonalCounterCard
        ? fetchCafeCounterDesk().catch(() => null)
        : Promise.resolve(null);
      const [dashRes, counterDeskPack, billsRes, ownerBillsRes, ownerPassRes, ownerMovementsRes, ...extras] =
        await Promise.all([
        cafeApi.dashboard(),
        counterDeskPackReq,
        billsReq ?? Promise.resolve({ data: { bills: [] } }),
        ownerBillsReq ?? Promise.resolve({ data: { bills: [] } }),
        ownerPassReq ?? Promise.resolve({ data: { passes: [] } }),
        ownerMovementsReq ?? Promise.resolve({ data: { movements: [] } }),
        ...managerExtras,
      ]);
      const dash = unwrapData<{
        settings?: { cafeName?: string };
        stats?: Record<string, number | string | boolean>;
        counter?: {
          billingOpen?: boolean;
          billingStatus?: string;
          session?: { status?: string } | null;
        };
        businessDesk?: OwnerBusinessDeskData;
        opsDesk?: { pendingApprovals?: { total?: number; handover?: number } };
      }>(dashRes.data);
      if (!isOwnerDesk && dash.opsDesk?.pendingApprovals) {
        const pa = dash.opsDesk.pendingApprovals;
        setFinancePending(Number(pa.total ?? 0));
        setPendingHandovers(Number(pa.handover ?? 0));
      }
      const s = dash.stats ?? {};

      if (isOwnerDesk) {
        const ownerBills = unwrapData<{ bills?: Array<{ payMethod?: string; total?: number }> }>(
          ownerBillsRes.data,
        );
        const mergedDesk = mergeOwnerBusinessDesk(dash.businessDesk, ownerBills.bills);
        setOwnerDesk(mergedDesk);
        const bp = mergedDesk.salesByPayment ?? {};
        setCashToday(Number(bp.CASH ?? 0));
        setUpiToday(Number(bp.UPI ?? 0));
        if (ownerPassReq) {
          const passData = unwrapData<{ passes?: Array<Record<string, unknown>> }>(ownerPassRes.data);
          const rows = (passData.passes ?? []).map(parsePassRow);
          setActivePassCount(filterPassesByTab(rows, 'active').length);
        } else {
          setActivePassCount(null);
        }
        const activity: RecentActivityRow[] = [];
        if (ownerMovementsReq) {
          const mv = unwrapData<{ movements?: Array<Record<string, unknown>> }>(ownerMovementsRes.data);
          for (const m of (mv.movements ?? []).slice(0, 4)) {
            const type = String(m.movementType ?? '');
            const mat = (m.material as { name?: string })?.name ?? 'Stock';
            const qty = Number(m.quantity ?? 0);
            const unit = (m.material as { unit?: string })?.unit ?? '';
            if (type === 'PURCHASE') {
              activity.push({
                key: String(m.id ?? mat),
                title: 'Purchase',
                subtitle: `${mat} +${qty}${unit ? ` ${unit}` : ''}`,
                icon: 'truck-delivery',
                onPress: () => stackNav.navigate('CafeInventoryAdmin'),
              });
            }
          }
        }
        const pendingAp = mergedDesk.pendingApprovals;
        if (Number(pendingAp?.handover ?? 0) > 0) {
          activity.push({
            key: 'handover',
            title: 'Cash handover',
            subtitle: 'Pending approval',
            icon: 'cash-register',
            onPress: () => stackNav.navigate('CafeFinanceApprovals'),
          });
        }
        setOwnerActivity(activity.slice(0, 5));
      } else {
        setOwnerDesk(null);
        setActivePassCount(null);
        setOwnerActivity([]);
      }
      setCafeName(String(dash.settings?.cafeName ?? user?.tenant?.businessName ?? 'Cafe'));
      setStats({
        open: Number(s.openOrders ?? 0),
        bills: Number(s.todayBills ?? 0),
        sales: Number(s.todaySales ?? 0),
        kots: Number(s.activeKots ?? 0),
        tableOrders: Number(s.tableOrders ?? 0),
        todayItems: Number(s.todayItems ?? 0),
      });
      setLowStock(Number(s.lowStock ?? 0));
      if (showPersonalCounterCard) {
        if (!counterDeskPack) {
          setCounterSyncFailed(true);
          setShiftScopedSales(false);
          setDeskBillingOpen(Boolean(dash.counter?.billingOpen));
          setCounterStatus(await fetchCafeBillingStatusForApp());
        } else {
          setCounterSyncFailed(false);
          const desk = counterDeskPack.desk;
          const sessionForUi = (desk.todaySession ?? desk.session) as {
            status?: string;
            openedAt?: string;
          } | null;
          setCounterCarryover(Boolean(desk.carryover));
          setRequiresPriorSettlement(
            Boolean(desk.requiresPriorSettlement) && !desk.awaitingManagerApproval,
          );
          setDeskBillingOpen(Boolean(desk.billingOpen));
          setShiftBusinessDate(String(desk.shiftBusinessDate ?? ''));
          setSessionOpenedAt(sessionForUi?.openedAt ?? null);
          const bal = desk.balances ?? {};
          setLedgerReady(bal.ledgerReady !== false);
          const sh = desk.shift ?? {};
          setCounterShift({
            openingCash: Number(sh.openingCash ?? 0),
            cashSales: Number(sh.cashSales ?? 0),
            cashExpenses: Number(sh.cashExpenses ?? 0),
            expectedInDrawer: Number(sh.expectedInDrawer ?? 0),
          });
          const deskBill = resolveCafeBillingFromDesk({
            billingStatus: desk.billingStatus,
            billingOpen: desk.billingOpen,
            requiresPriorSettlement: desk.awaitingManagerApproval
              ? false
              : desk.requiresPriorSettlement,
            session: desk.session as { status?: string } | null,
            todaySession: desk.todaySession as { status?: string } | null,
          });
          setCounterStatus(
            desk.awaitingManagerApproval ? 'CLOSED_PENDING' : deskBill,
          );
          const sal = desk.sales;
          if (sal) {
            usedShiftSales = true;
            setShiftScopedSales(true);
            setStats((prev) => ({
              ...prev,
              bills: Number(sal.billCount ?? 0),
              sales: Number(sal.totalSales ?? 0),
            }));
            const bp = sal.byPayment ?? {};
            setCashToday(Number(bp.CASH ?? 0));
            setUpiToday(Number(bp.UPI ?? 0));
          } else {
            setShiftScopedSales(false);
          }
        }
      } else {
        setShiftScopedSales(false);
        setCounterStatus(await fetchCafeBillingStatusForApp());
      }
      if ((canBill || isManagerDesk) && !usedShiftSales && billsReq) {
        const bills = unwrapData<{ bills?: Array<{ payMethod?: string; total?: number }> }>(billsRes.data);
        let cash = 0;
        let upi = 0;
        for (const b of bills.bills ?? []) {
          const t = Number(b.total ?? 0);
          if (b.payMethod === 'CASH') cash += t;
          if (b.payMethod === 'UPI') upi += t;
        }
        setCashToday(cash);
        setUpiToday(upi);
      }
      if (isManagerDesk && extras.length >= 3) {
        const runs = unwrapData<{ runs?: Array<{ status: string }> }>(extras[0].data);
        setDraftPayroll((runs.runs ?? []).filter((r) => r.status === 'DRAFT').length);
        const passRows = unwrapData<{ passes?: Array<Record<string, unknown>> }>(extras[1].data);
        const parsed = (passRows.passes ?? []).map(parsePassRow);
        setExpiringPasses(parsed.filter((p) => p.status === 'EXPIRING').length);
        const pending = unwrapData<{ total?: number; handover?: number; expense?: number }>(extras[2].data);
        setFinancePending((prev) => Math.max(prev, Number(pending.total ?? 0)));
        setPendingHandovers((prev) => Math.max(prev, Number(pending.handover ?? 0)));
        setExpensePending((prev) => Math.max(prev, Number(pending.expense ?? 0)));
      }
    } catch {
      if (isOwnerDesk) {
        setOwnerDesk((prev) => prev ?? EMPTY_OWNER_BUSINESS_DESK);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
    await loadTokens();
  }, [
    user?.tenant?.businessName,
    isManagerDesk,
    isOwnerDesk,
    canBill,
    loadTokens,
    showPersonalCounterCard,
    showCounterLedger,
    stackNav,
  ]);

  useFocusEffect(
    useCallback(() => {
      void (async () => {
        const gateStatus = await refreshCounterGate();
        await load();
        if (gateStatus === 'OPEN') {
          setCounterStatus('OPEN');
          setDeskBillingOpen(true);
        }
      })();
    }, [load, refreshCounterGate]),
  );

  useEffect(() => {
    if (!showOrderBoard) return;
    const t = setInterval(() => {
      void loadTokens();
    }, 12000);
    return () => clearInterval(t);
  }, [showOrderBoard, loadTokens]);

  const sortedTokens = useMemo(() => sortCafeDeskTokens(tokens), [tokens]);

  if (loading && !refreshing) return <LoadingState />;

  const roleLabel =
    isOwnerDesk ? 'Owner' : isManagerDesk ? 'Manager' : isBillerDesk ? 'Counter' : undefined;
  const dashProfile = isOwnerDesk
    ? 'owner'
    : isManagerDesk
      ? 'manager'
      : isBillerDesk
        ? 'biller'
        : navProfile;
  const accent = cafeDashboardAccent(dashProfile);
  const headerContext =
    isOwnerDesk ? 'All outlets' : isManagerDesk ? cafeName || 'Main outlet' : undefined;

  const nav = {
    approvals: () => stackNav.navigate('CafeFinanceApprovals'),
    bank: () => stackNav.navigate('CafeBankDeposits'),
    inventory: () => stackNav.navigate('CafeInventoryAdmin'),
    reports: () => stackNav.navigate('CafeReportsHub'),
    passes: () => stackNav.navigate('CafePassesList'),
    payroll: () => stackNav.navigate('CafePayroll'),
  };

  const openShift = () => {
    if (counterStatus === 'CLOSED_PENDING') {
      return;
    }
    if (counterCarryover && counterStatus === 'OPEN') {
      stackNav.navigate('CafePriorShiftSettlement');
      return;
    }
    if (cafeHasDedicatedShiftTab(user)) {
      navigation.navigate('CafeShift');
      return;
    }
    stackNav.navigate('CafeCashHandover', { simple: !showCounterLedger });
  };

  return (
    <AppScreen
      scroll
      padded
      style={{ paddingTop: 4, backgroundColor: theme.colors.background }}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => void load({ silent: true })} />
      }
    >
      <CafeDashboardHeader
        cafeName={cafeName}
        roleLabel={roleLabel}
        accent={accent}
        userInitials={userInitials(user)}
        contextLine={headerContext}
        onProfile={() => stackNav.navigate('CafeAccount')}
      />

      {isOwnerDesk ? (
        <CafeOwnerDashboard
          user={user}
          desk={ownerDesk ?? EMPTY_OWNER_BUSINESS_DESK}
          todaySales={stats.sales}
          todayBills={stats.bills}
          todayItems={stats.todayItems}
          lowStockCount={lowStock}
          activePassCount={activePassCount}
          recentActivity={ownerActivity}
          accent={accent}
          onNavigate={nav}
        />
      ) : null}

      {(isManagerDesk || isBillerDesk) && !isOwnerDesk ? (
        <CafeWorkStateAttendanceCard navigation={stackNav} user={user} />
      ) : null}

      {isManagerDesk && !isOwnerDesk ? (
        <CafeManagerOpsDesk
          user={user}
          accent={accent}
          stats={stats}
          tokens={sortedTokens}
          pendingTotal={financePending}
          handoverCount={pendingHandovers}
          expensePending={expensePending}
          lowStock={lowStock}
          draftPayroll={draftPayroll}
          expiringPasses={expiringPasses}
          onApprovals={() => stackNav.navigate('CafeFinanceApprovals')}
          onNewSale={() => navigation.navigate('CafeSales')}
          onViewAllTokens={() => stackNav.navigate('CafeTokenQueue')}
          onLowStock={() => stackNav.navigate('CafeInventoryAdmin')}
          onPasses={() => stackNav.navigate('CafePassesList')}
          onPayroll={() => stackNav.navigate('CafePayroll')}
          orderWorkflow={orderWorkflow}
          onMarkReady={async (orderId) => {
            await cafeApi.markOrderReady(orderId);
            await loadTokens();
            void load();
          }}
          onServed={async (orderId) => {
            await cafeApi.serveOrder(orderId);
            await loadTokens();
            void load();
          }}
        />
      ) : null}

      {isBillerDesk && !isOwnerDesk && !isManagerDesk ? (
        <>
          {awaitingManagerApproval || gateSessionStatus === 'CLOSED_PENDING' ? (
            <CafeSettlementPendingCard
              shiftBusinessDate={gateShiftDate || shiftBusinessDate}
              expectedInDrawer={counterShift.expectedInDrawer}
            />
          ) : null}
          {gateNeedsPrior && gateSessionStatus !== 'CLOSED_PENDING' ? (
            <View
              style={{
                marginBottom: 12,
                padding: 12,
                borderRadius: 12,
                backgroundColor: '#fff7ed',
                borderWidth: 1,
                borderColor: '#fdba74',
              }}
            >
              <Text style={{ fontWeight: '800', color: '#c2410c' }}>
                {primaryBlocker?.code === 'OPEN_SESSION_MUST_CLOSE'
                  ? 'Open session must close'
                  : `Open session (${gateShiftDate || shiftBusinessDate})`}
              </Text>
              <Text style={{ marginTop: 4, fontSize: 12, color: '#9a3412' }}>
                {primaryBlocker?.message ??
                  'Use the Shift tab to count cash and submit settlement, then return to the desk.'}
              </Text>
            </View>
          ) : null}
        <CafeCounterDesk
          user={user}
          accent={accent}
          counterStatus={counterStatus}
          deskBillingOpen={deskBillingOpen}
          shiftBusinessDate={shiftBusinessDate}
          requiresPriorSettlement={requiresPriorSettlement}
          shiftSales={shiftScopedSales ? stats.sales : 0}
          billCount={shiftScopedSales ? stats.bills : 0}
          paymentSplit={{ cash: cashToday, upi: upiToday, card: 0 }}
          stats={{ open: stats.open, kots: stats.kots }}
          tokens={sortedTokens}
          printerOk={Boolean(printerOk)}
          sessionOpenedAt={sessionOpenedAt}
          expectedInDrawer={counterShift.expectedInDrawer}
          onShiftAction={openShift}
          onNewSale={() => navigation.navigate('CafeSales')}
          onVerifyPass={() => stackNav.navigate('CafePassVerify')}
          onSellPass={() => stackNav.navigate('CafePassSale', undefined)}
          onRecentBills={() => stackNav.navigate('CafeBills')}
          onVoiceBilling={() => navigateFromCafeTab(navigation, 'CafeVoiceBilling')}
          onPrinter={() => stackNav.navigate('PrinterSettings')}
          onViewAllTokens={() => stackNav.navigate('CafeTokenQueue')}
          onServed={async (orderId) => {
            await cafeApi.serveOrder(orderId);
            await loadTokens();
            void load();
          }}
        />
        </>
      ) : null}

      {showPersonalCounterCard &&
      !isOwnerDesk &&
      !isBillerDesk &&
      showDeskCounterShiftCard(counterStatus, counterCarryover) ? (
        <CafeDeskCounterCard
          status={counterStatus}
          shift={counterShift}
          billCount={shiftScopedSales ? stats.bills : 0}
          shiftSales={shiftScopedSales ? stats.sales : 0}
          ledgerReady={ledgerReady}
          syncFailed={counterSyncFailed}
          carryover={counterCarryover}
          shiftBusinessDate={shiftBusinessDate}
          onManageShift={(intent) => {
            if (counterCarryover && counterStatus === 'OPEN') {
              stackNav.navigate('CafePriorShiftSettlement');
              return;
            }
            stackNav.navigate('CafeCashHandover', {
              ...(intent && intent !== 'manage' ? { focus: intent } : {}),
              simple: !showCounterLedger,
            });
          }}
        />
      ) : null}
    </AppScreen>
  );
}
