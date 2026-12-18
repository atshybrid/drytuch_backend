import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Alert, View } from 'react-native';
import { RouteProp, useFocusEffect, useNavigation, usePreventRemove, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { CafeStackParamList } from '../../../navigation/types';
import { useCafeCounterGate } from '../../../lib/cafe-counter-gate-context';
import { promptBiometric } from '../../../auth/biometric';
import { Button, Card, List, Snackbar, Text, TextInput } from 'react-native-paper';
import { cafeApi } from '../../../lib/api';
import { formatInr } from '../../../lib/format';
import { todayIst } from '../../../lib/cafe-date-ist';
import {
  cafeCanBankTreasury,
  cafeCanBilling,
  cafeCanCashApprove,
  cafeCanCashManage,
  cafeCanOperateCounterCash,
} from '../../../lib/cafe-permissions';
import { useAuth } from '../../../lib/auth-context';
import { getCafeNavProfile } from '../../../lib/cafe-nav-config';
import {
  counterStatusMeta,
  resolveCafeBillingFromDesk,
} from '../../../lib/cafe-counter-status';
import { fetchCafeCounterDesk } from '../../../lib/cafe-fetch-counter-desk';
import { navigateToCafeDesk } from '../../../navigation/cafe-stack-nav';
import { unwrapData } from '../../../lib/unwrap';
import { AppScreen, RefreshControl } from '../../../components/ui/AppScreen';
import { LoadingState } from '../../../components/ui';
import { CafeSettlementPendingCard } from '../../../components/cafe/CafeSettlementPendingCard';
import { CafeShiftSettlementFormCard } from '../../../components/cafe/CafeShiftSettlementFormCard';
import {
  clearLocalSettlementPending,
  markLocalSettlementPending,
  readLocalSettlementPending,
} from '../../../lib/cafe-settlement-pending-store';

function fmtIst(iso: string | null | undefined) {
  if (!iso) return null;
  try {
    return new Date(iso).toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      day: 'numeric',
      month: 'short',
    });
  } catch {
    return iso;
  }
}

type Session = {
  status?: string;
  openingCash?: number;
  openedAt?: string;
  closedAt?: string;
  businessDate?: string;
};

const PAY_LABELS: Record<string, string> = {
  CASH: 'Cash',
  UPI: 'UPI',
  CARD: 'Card',
  CREDIT: 'Credit',
  PASS: 'Pass',
  MIXED: 'Mixed',
};

export function CafeCashHandoverScreen({ embeddedShiftTab }: { embeddedShiftTab?: boolean } = {}) {
  const route = useRoute<RouteProp<CafeStackParamList, 'CafeCashHandover'>>();
  const navigation = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();
  const settlementLock = Boolean(route.params?.settlementLock);
  const { refresh: refreshGate } = useCafeCounterGate();
  const { user } = useAuth();
  const profile = getCafeNavProfile(user);
  const isManager = profile === 'manager' || profile === 'owner';
  const canManage = cafeCanCashManage(user);
  const canApprove = cafeCanCashApprove(user);
  const canOpenShift = cafeCanOperateCounterCash(user);
  const simpleShift = Boolean(
    embeddedShiftTab ||
      (route.params?.simple === true) ||
      (!canApprove && profile !== 'owner' && !canManage),
  );
  const showBankLedger = cafeCanBankTreasury(user);
  const onBottomTab = navigation.getParent()?.getState()?.type === 'tab';
  const date = todayIst();
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<Session | null>(null);
  const [balances, setBalances] = useState({ counter: 0, cash: 0, bank: 0 });
  const [ledgerReady, setLedgerReady] = useState(true);
  const [shift, setShift] = useState({
    openingCash: 0,
    cashSales: 0,
    cashExpenses: 0,
    expectedInDrawer: 0,
  });
  const [opening, setOpening] = useState('');
  const [actual, setActual] = useState('');
  const [explanation, setExplanation] = useState('');
  const [lateCloseReason, setLateCloseReason] = useState('');
  const [handovers, setHandovers] = useState<Array<Record<string, unknown>>>([]);
  const [pendingPurchases, setPendingPurchases] = useState<Array<Record<string, unknown>>>([]);
  const [sales, setSales] = useState({
    billCount: 0,
    totalSales: 0,
    byPayment: {} as Record<string, number>,
    topItems: [] as Array<{ name: string; qty: number; amount: number }>,
  });
  const [carryover, setCarryover] = useState(false);
  const [shiftBusinessDate, setShiftBusinessDate] = useState(date);
  const [priorShiftSettled, setPriorShiftSettled] = useState(false);
  const [billingStatus, setBillingStatus] = useState('NOT_OPENED');
  const [acting, setActing] = useState(false);
  const [snack, setSnack] = useState<string | null>(null);
  const [deskSyncFailed, setDeskSyncFailed] = useState(false);
  const [deskPartial, setDeskPartial] = useState(false);
  const [requiresPriorSettlement, setRequiresPriorSettlement] = useState(false);
  const [requiresLateCloseReason, setRequiresLateCloseReason] = useState(false);
  const [closingShiftDate, setClosingShiftDate] = useState(date);
  const [pendingSettlementDate, setPendingSettlementDate] = useState<string | null>(null);
  const [awaitingManagerApproval, setAwaitingManagerApproval] = useState(false);
  const [localPendingDate, setLocalPendingDate] = useState<string | null>(null);
  const [submittedHandoverPending, setSubmittedHandoverPending] = useState(false);
  const [closeSubmitted, setCloseSubmitted] = useState(false);
  const pendingExitRef = useRef(false);

  const todayBillingOpen = billingStatus === 'OPEN';
  const sessionOpen = session?.status === 'OPEN';
  const settlementPending =
    closeSubmitted ||
    awaitingManagerApproval ||
    Boolean(localPendingDate) ||
    billingStatus === 'CLOSED_PENDING' ||
    session?.status === 'CLOSED_PENDING' ||
    Boolean(pendingSettlementDate) ||
    submittedHandoverPending;
  const needsPriorSettlement =
    !settlementPending &&
    sessionOpen &&
    (requiresPriorSettlement || (carryover && !todayBillingOpen));
  const status = todayBillingOpen
    ? 'OPEN'
    : settlementPending
      ? 'CLOSED_PENDING'
      : needsPriorSettlement
        ? 'NOT_OPENED'
        : (session?.status ?? billingStatus ?? 'NOT_OPENED');
  const isOpen = todayBillingOpen;
  const lockedPriorSettlement =
    settlementLock &&
    needsPriorSettlement &&
    !todayBillingOpen &&
    !settlementPending &&
    !closeSubmitted;
  const showOpenToday =
    canOpenShift &&
    !needsPriorSettlement &&
    !priorShiftSettled &&
    !isOpen &&
    billingStatus !== 'CLOSED_PENDING';
  const showClosePrior = canOpenShift && needsPriorSettlement;
  const showCloseToday = canOpenShift && isOpen && !needsPriorSettlement;
  const showClose =
    (showClosePrior || showCloseToday) && !settlementPending;
  const showSettlementDone = priorShiftSettled && !isOpen;

  const load = useCallback(async () => {
    setLoading(true);
    setDeskSyncFailed(false);
    try {
      const [deskPack, listRes, pendingRes] = await Promise.all([
        fetchCafeCounterDesk().catch(() => null),
        cafeApi.listCashHandovers().catch(() => ({ data: { handovers: [] } })),
        canApprove
          ? cafeApi.listPendingPurchasePayments().catch(() => ({ data: { payments: [] } }))
          : Promise.resolve({ data: { payments: [] } }),
      ]);
      if (!deskPack) {
        setDeskSyncFailed(true);
        return;
      }
      setDeskPartial(deskPack.source === 'counter-today');
      const desk = deskPack.desk;
      const needsPrior = Boolean(desk.requiresPriorSettlement);
      setRequiresPriorSettlement(needsPrior);
      setPendingSettlementDate(
        desk.pendingSettlementDate ? String(desk.pendingSettlementDate) : null,
      );
      setAwaitingManagerApproval(Boolean(desk.awaitingManagerApproval));
      setRequiresLateCloseReason(Boolean(desk.requiresLateCloseReason));
      setClosingShiftDate(
        String(desk.closingShiftBusinessDate ?? desk.shiftBusinessDate ?? date),
      );
      const awaitingApproval =
        desk.billingStatus === 'CLOSED_PENDING' || Boolean(desk.pendingSettlementDate);
      const s = (awaitingApproval
        ? (desk.session ?? desk.todaySession ?? null)
        : needsPrior
          ? desk.session
          : (desk.todaySession ?? desk.session ?? null)) as Session | null;
      const bill = resolveCafeBillingFromDesk({
        billingStatus: desk.billingStatus,
        billingOpen: desk.billingOpen,
        requiresPriorSettlement: desk.requiresPriorSettlement,
        session: desk.session,
        todaySession: desk.todaySession,
      });
      setSession(s);
      setBillingStatus(bill);
      setCarryover(Boolean(desk.carryover));
      setShiftBusinessDate(String(desk.shiftBusinessDate ?? s?.businessDate ?? date));
      const sh = desk.shift ?? {};
      setShift({
        openingCash: Number(sh.openingCash ?? 0),
        cashSales: Number(sh.cashSales ?? 0),
        cashExpenses: Number(sh.cashExpenses ?? 0),
        expectedInDrawer: Number(sh.expectedInDrawer ?? 0),
      });
      setOpening(String(sh.openingCash ?? s?.openingCash ?? ''));
      const bal = desk.balances ?? {};
      setBalances({
        counter: Number(bal.counter ?? 0),
        cash: Number(bal.cash ?? 0),
        bank: Number(bal.bank ?? 0),
      });
      setLedgerReady(bal.ledgerReady !== false);
      const sal = desk.sales ?? {};
      setSales({
        billCount: Number(sal.billCount ?? 0),
        totalSales: Number(sal.totalSales ?? 0),
        byPayment: sal.byPayment ?? {},
        topItems: sal.topItems ?? [],
      });
      const list = unwrapData<{ handovers?: Array<Record<string, unknown>> }>(listRes.data);
      const allHandovers = list.handovers ?? [];
      setHandovers(allHandovers);
      const mineSubmitted = allHandovers.some(
        (h) =>
          h.status === 'SUBMITTED' &&
          (h.submittedBy === user?.id || h.submittedByUserId === user?.id),
      );
      setSubmittedHandoverPending(mineSubmitted || awaitingApproval);
      if (!awaitingApproval && !mineSubmitted && bill !== 'CLOSED_PENDING' && user?.id) {
        void clearLocalSettlementPending(user.id);
        setLocalPendingDate(null);
      }
      const pp = unwrapData<{ payments?: Array<Record<string, unknown>> }>(pendingRes.data);
      setPendingPurchases(pp.payments ?? []);
    } catch {
      setDeskSyncFailed(true);
    } finally {
      setLoading(false);
    }
  }, [canApprove, user?.id]);

  const meta =
    needsPriorSettlement && sessionOpen && !settlementPending
      ? {
          label: 'Prior shift open',
          short: 'PRIOR',
          color: '#c2410c',
          bg: '#fff7ed',
          hint: `Close ${shiftBusinessDate} before billing on ${date}`,
        }
      : counterStatusMeta(status);
  const openedLabel = fmtIst(session?.openedAt);
  const closedLabel = fmtIst(session?.closedAt);

  usePreventRemove(settlementLock && lockedPriorSettlement && !settlementPending, () => {
    Alert.alert(
      'Complete settlement',
      'Close the previous shift and settle cash before using the app.',
    );
  });

  React.useEffect(() => {
    if (!settlementLock || loading || !settlementPending) return;
    navigation.reset({
      index: 0,
      routes: [{ name: 'CafeTabs', params: { screen: 'CafeHome' } }],
    });
    void refreshGate();
  }, [settlementLock, settlementPending, loading, navigation, refreshGate]);

  React.useLayoutEffect(() => {
    navigation.setOptions({
      headerBackVisible: !lockedPriorSettlement || priorShiftSettled,
      gestureEnabled: !lockedPriorSettlement || priorShiftSettled,
      title: lockedPriorSettlement && !priorShiftSettled
        ? 'Prior shift settlement'
        : simpleShift
          ? 'My shift'
          : 'Counter shift',
    });
  }, [navigation, lockedPriorSettlement, priorShiftSettled, simpleShift]);

  const goToDesk = useCallback(() => {
    if (settlementLock) {
      navigation.reset({
        index: 0,
        routes: [{ name: 'CafeTabs', params: { screen: 'CafeHome' } }],
      });
      return;
    }
    if (embeddedShiftTab) {
      navigateToCafeDesk(navigation);
      return;
    }
    navigation.navigate('CafeTabs', { screen: 'CafeHome' });
  }, [embeddedShiftTab, navigation, settlementLock]);

  useFocusEffect(
    useCallback(() => {
      void load();
      if (user?.id) {
        void readLocalSettlementPending(user.id).then((d) => {
          setLocalPendingDate(d);
          if (d && (embeddedShiftTab || settlementLock)) {
            goToDesk();
          }
        });
      }
    }, [load, user?.id, embeddedShiftTab, settlementLock, goToDesk]),
  );

  React.useEffect(() => {
    if (!settlementPending || loading) return;
    if (pendingExitRef.current) return;
    pendingExitRef.current = true;
    goToDesk();
  }, [settlementPending, loading, goToDesk]);

  React.useEffect(() => {
    if (!settlementLock || loading || needsPriorSettlement || embeddedShiftTab) return;
    navigation.reset({
      index: 0,
      routes: [{ name: 'CafeTabs', params: { screen: 'CafeHome' } }],
    });
    void refreshGate();
  }, [settlementLock, loading, needsPriorSettlement, embeddedShiftTab, navigation, refreshGate]);

  const pendingApprovals = useMemo(
    () => handovers.filter((h) => h.status === 'SUBMITTED'),
    [handovers],
  );

  async function openCounter() {
    const o = Number(opening);
    if (!Number.isFinite(o) || o < 0) {
      setSnack('Enter opening float in drawer');
      return;
    }
    setActing(true);
    try {
      const res = await cafeApi.openCounter({ openingCash: o, businessDate: date });
      const opened = unwrapData<{ alreadyOpen?: boolean }>(res.data);
      await load();
      await refreshGate();
      setSnack(opened.alreadyOpen ? 'Counter is already open — you can bill now' : 'Counter opened');
      const deskAfter = await fetchCafeCounterDesk().catch(() => null);
      const canBillNow = Boolean(deskAfter?.desk.billingOpen && !deskAfter.desk.requiresPriorSettlement);
      if (canBillNow) {
        navigation.reset({
          index: 0,
          routes: [{ name: 'CafeTabs', params: { screen: 'CafeSales' } }],
        });
      }
    } catch (e) {
      setSnack(e instanceof Error ? e.message : 'Could not open counter');
    } finally {
      setActing(false);
    }
  }

  async function confirmCloseCounter() {
    const a = Number(actual);
    if (!Number.isFinite(a) || a < 0) {
      setSnack('Enter actual cash counted');
      return;
    }
    const diff = round2(a - shift.expectedInDrawer);
    const summary = [
      `${sales.billCount} bills · ${formatInr(sales.totalSales)} sales`,
      `Expected drawer ${formatInr(shift.expectedInDrawer)} · You counted ${formatInr(a)}`,
      Math.abs(diff) > 0.01 ? `Difference ${formatInr(diff)}` : 'Matches expected',
    ].join('\n');
    const bio = await promptBiometric('Confirm counter close & settlement');
    if (bio.success) {
      await closeCounter();
      return;
    }
    const proceed = await new Promise<boolean>((resolve) => {
      Alert.alert(
        'Close counter?',
        `${summary}\n\nCash moves to office account and drawer clears.`,
        [
          { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
          { text: 'Close shift', style: 'destructive', onPress: () => resolve(true) },
        ],
      );
    });
    if (proceed) await closeCounter();
  }

  function round2(n: number) {
    return Math.round(n * 100) / 100;
  }

  async function closeCounter() {
    const a = Number(actual);
    if (closeSubmitted || settlementPending) return;
    setActing(true);
    try {
      const lateClose =
        requiresLateCloseReason || carryover || needsPriorSettlement || closingShiftDate < date;
      const cashDiff = Math.abs(round2(a - shift.expectedInDrawer)) > 0.01;
      const reasonText = lateCloseReason.trim();
      if (lateClose && !reasonText) {
        setSnack('Choose why you are closing this shift late');
        setActing(false);
        return;
      }
      if (cashDiff && !explanation.trim()) {
        setSnack('Choose a reason for the cash difference');
        setActing(false);
        return;
      }
      const note = lateClose
        ? [
            `Late close (${closingShiftDate}): ${reasonText}`,
            cashDiff && explanation.trim() ? `Cash diff: ${explanation.trim()}` : '',
          ]
            .filter(Boolean)
            .join(' | ')
        : cashDiff
          ? explanation.trim()
          : undefined;
      const res = await cafeApi.closeCounter({
        actualCash: a,
        explanation: note,
        lateCloseReason: lateClose ? reasonText : undefined,
        idempotencyKey: `close-${closingShiftDate}-${user?.id ?? 'u'}`,
      });
      const data = unwrapData<{
        autoApproved?: boolean;
        approvalHint?: string;
        duplicate?: boolean;
      }>(res.data);
      setActual('');
      setExplanation('');
      setCloseSubmitted(true);
      setSubmittedHandoverPending(true);
      setBillingStatus('CLOSED_PENDING');
      if (user?.id) {
        void markLocalSettlementPending(user.id, closingShiftDate);
        setLocalPendingDate(closingShiftDate);
      }
      if (settlementLock || carryover) {
        setPriorShiftSettled(true);
      }
      setSnack(
        data.autoApproved
          ? 'Settlement complete — drawer cleared, cash in office account'
          : data.approvalHint ?? 'Sent for approval — office cash updates after approval',
      );
      goToDesk();
      void refreshGate();
      void load();
    } catch (e) {
      setSnack(e instanceof Error ? e.message : 'Close failed');
      setActing(false);
    }
  }

  if (loading && !session && !settlementPending) return <LoadingState />;

  if (settlementPending) {
    return (
      <AppScreen scroll safeTop refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} />}>
        <Text variant="headlineSmall" style={{ fontWeight: '900', marginBottom: 12 }}>
          {simpleShift ? 'My shift' : 'Counter shift'}
        </Text>
        <CafeSettlementPendingCard
          shiftBusinessDate={shiftBusinessDate}
          expectedInDrawer={shift.expectedInDrawer}
        />
        <Button mode="contained" icon="view-dashboard" onPress={goToDesk} style={{ marginTop: 12, borderRadius: 10 }}>
          Back to desk
        </Button>
        <Snackbar visible={!!snack} onDismiss={() => setSnack(null)} duration={4000}>{snack}</Snackbar>
      </AppScreen>
    );
  }

  return (
    <AppScreen
      scroll
      safeTop={!onBottomTab && !embeddedShiftTab}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} />}
    >
      <Text variant="labelLarge" style={{ opacity: 0.55, marginBottom: onBottomTab || embeddedShiftTab ? 12 : 4 }}>
        {date}
      </Text>
      {!onBottomTab && !embeddedShiftTab ? (
        <Text variant="headlineSmall" style={{ fontWeight: '900', marginBottom: 12 }}>
          {simpleShift ? 'My shift' : 'Counter shift'}
        </Text>
      ) : null}

      {deskSyncFailed ? (
        <Card style={{ marginBottom: 12, backgroundColor: '#fef2f2', borderRadius: 12 }}>
          <Card.Content>
            <Text variant="bodyMedium" style={{ color: '#b91c1c', fontWeight: '700' }}>
              Could not load counter data. Check Wi‑Fi, API host in .env, and that the API is running on port 3000.
            </Text>
            <Button mode="contained-tonal" style={{ marginTop: 10 }} onPress={() => void load()}>
              Retry
            </Button>
          </Card.Content>
        </Card>
      ) : null}

      {deskPartial && !deskSyncFailed && !simpleShift ? (
        <Card style={{ marginBottom: 12, backgroundColor: '#fffbeb', borderRadius: 12 }}>
          <Card.Content>
            <Text variant="bodySmall" style={{ color: '#92400e' }}>
              Shift ledger is limited — pull to refresh. If sales stay ₹0, restart the API and try again.
            </Text>
          </Card.Content>
        </Card>
      ) : null}

      {(needsPriorSettlement || lockedPriorSettlement) && !priorShiftSettled && !settlementPending ? (
        <Card style={{ marginBottom: 12, backgroundColor: '#fff7ed', borderRadius: 12 }}>
          <Card.Content>
            <Text variant="bodyMedium" style={{ color: '#c2410c', fontWeight: '700' }}>
              {shiftBusinessDate} shift still open — complete settlement below. Open counter for {date} only after this.
            </Text>
          </Card.Content>
        </Card>
      ) : null}

      {billingStatus === 'CLOSED_PENDING' ? (
        <Card style={{ marginBottom: 12, backgroundColor: '#fef3c7', borderRadius: 12 }}>
          <Card.Content>
            <Text variant="bodyMedium" style={{ color: '#92400e', fontWeight: '700' }}>
              {profile === 'owner'
                ? 'Approve manager settlement below — then they can open a new shift.'
                : 'Settlement pending approval — you cannot open or bill until it is approved.'}
            </Text>
          </Card.Content>
        </Card>
      ) : null}

      {showSettlementDone && !isOpen && !settlementPending ? (
        <Card style={{ marginBottom: 14, backgroundColor: '#f0fdf4', borderRadius: 14 }}>
          <Card.Content>
            <Text variant="titleMedium" style={{ color: '#15803d', fontWeight: '800', marginBottom: 8 }}>
              Prior shift settled
            </Text>
            <Text variant="bodySmall" style={{ opacity: 0.75, marginBottom: 12 }}>
              You can use the app again. Open today&apos;s counter when you are ready to bill.
            </Text>
            <Button
              mode="contained"
              icon="check"
              style={{ borderRadius: 10 }}
              onPress={() => {
                void refreshGate();
                goToDesk();
              }}
            >
              Back to desk
            </Button>
          </Card.Content>
        </Card>
      ) : null}

      <Card style={{ marginBottom: 14, borderRadius: 16, backgroundColor: meta.bg }}>
        <Card.Content>
          <Text variant="titleLarge" style={{ fontWeight: '900', color: meta.color }}>{meta.label}</Text>
          <Text variant="bodySmall" style={{ marginTop: 4, color: meta.color, opacity: 0.85 }}>{meta.hint}</Text>
          {openedLabel ? (
            <Text variant="labelMedium" style={{ marginTop: 10, opacity: 0.7 }}>
              Opened {openedLabel}
            </Text>
          ) : null}
          {closedLabel && status !== 'OPEN' ? (
            <Text variant="labelMedium" style={{ marginTop: 4, opacity: 0.7 }}>
              Closed {closedLabel}
            </Text>
          ) : null}
        </Card.Content>
      </Card>

      <Card mode="elevated" style={{ marginBottom: 12, borderRadius: 16, backgroundColor: '#fafaf9' }}>
        <Card.Content>
          <Text variant="labelMedium" style={{ opacity: 0.5, marginBottom: 4 }}>Shift settlement</Text>
          <Text variant="titleMedium" style={{ fontWeight: '900', marginBottom: 12 }}>
            {shiftBusinessDate}
          </Text>
          <Row label="Bills (this shift)" value={String(sales.billCount)} />
          <Row label="Total sales" value={formatInr(sales.totalSales)} />
          {Object.entries(sales.byPayment)
            .filter(([, v]) => v > 0)
            .sort((a, b) => b[1] - a[1])
            .map(([k, v]) => (
              <Row key={k} label={PAY_LABELS[k] ?? k} value={formatInr(v)} />
            ))}
          <View style={{ height: 1, backgroundColor: '#e2e8f0', marginVertical: 10 }} />
          <Row label="Opening float" value={formatInr(shift.openingCash)} />
          <Row label="Cash in drawer (sales)" value={`+ ${formatInr(shift.cashSales)}`} />
          <Row label="Petty cash" value={`− ${formatInr(shift.cashExpenses)}`} />
          <View style={{ height: 1, backgroundColor: '#e2e8f0', marginVertical: 10 }} />
          <Row label="Expected in drawer" value={formatInr(shift.expectedInDrawer)} bold />
        </Card.Content>
      </Card>

      {sales.topItems.length > 0 && !simpleShift ? (
        <Card mode="outlined" style={{ marginBottom: 12, borderRadius: 14 }}>
          <Card.Content>
            <Text variant="titleSmall" style={{ fontWeight: '800', marginBottom: 8 }}>Top items (shift)</Text>
            {sales.topItems.slice(0, 6).map((it) => (
              <View
                key={it.name}
                style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}
              >
                <Text variant="bodySmall" style={{ flex: 1, opacity: 0.8 }} numberOfLines={1}>
                  {it.name} × {it.qty}
                </Text>
                <Text variant="bodySmall" style={{ fontWeight: '700' }}>{formatInr(it.amount)}</Text>
              </View>
            ))}
          </Card.Content>
        </Card>
      ) : null}

      {!simpleShift && ledgerReady ? (
        <Card mode="outlined" style={{ marginBottom: 14, borderRadius: 14 }}>
          <Card.Content>
            <Text variant="labelMedium" style={{ opacity: 0.55, marginBottom: 8 }}>
              {showBankLedger ? 'Cash accounts' : 'Branch cash (no bank)'}
            </Text>
            <View style={{ flexDirection: 'row' }}>
              <Acct title="Drawer" amount={balances.counter} />
              <Acct title="Office cash" amount={balances.cash} />
              {showBankLedger ? <Acct title="Bank" amount={balances.bank} /> : null}
            </View>
          </Card.Content>
        </Card>
      ) : !simpleShift ? (
        <Card style={{ marginBottom: 14, backgroundColor: '#fef2f2' }}>
          <Card.Content>
            <Text variant="bodySmall" style={{ color: '#b91c1c' }}>Treasury ledger offline — restart API after migration.</Text>
          </Card.Content>
        </Card>
      ) : null}

      {isOpen && cafeCanBilling(user) && !showClose ? (
        <Card mode="elevated" style={{ marginBottom: 14, borderRadius: 14, backgroundColor: '#f0fdf4' }}>
          <Card.Content>
            <Text variant="titleSmall" style={{ fontWeight: '800', marginBottom: 8, color: '#15803d' }}>
              Counter is open
            </Text>
            <Text variant="bodySmall" style={{ marginBottom: 12, opacity: 0.75 }}>
              Billing is allowed. Use the Bill tab to take orders.
            </Text>
            <Button
              mode="contained"
              icon="point-of-sale"
              style={{ borderRadius: 10 }}
              onPress={() => navigation.navigate('CafeTabs', { screen: 'CafeSales' })}
            >
              Go to billing
            </Button>
          </Card.Content>
        </Card>
      ) : null}

      {showOpenToday ? (
        <Card mode="elevated" style={{ marginBottom: 14, borderRadius: 14 }}>
          <Card.Content>
            <Text variant="titleSmall" style={{ fontWeight: '800', marginBottom: 8 }}>Open today&apos;s shift</Text>
            <TextInput
              label="Opening float in drawer (₹)"
              value={opening}
              onChangeText={setOpening}
              keyboardType="decimal-pad"
              mode="outlined"
              style={{ marginBottom: 12 }}
            />
            <Button mode="contained" loading={acting} onPress={() => void openCounter()} icon="door-open">
              Open counter
            </Button>
          </Card.Content>
        </Card>
      ) : null}

      {showClose ? (
        <CafeShiftSettlementFormCard
          active={showClose}
          shiftBusinessDate={shiftBusinessDate}
          expectedInDrawer={shift.expectedInDrawer}
          needsPriorSettlement={needsPriorSettlement}
          showLateReason={
            requiresLateCloseReason ||
            carryover ||
            needsPriorSettlement ||
            closingShiftDate < date
          }
          actual={actual}
          onActualChange={setActual}
          explanation={explanation}
          onExplanationChange={setExplanation}
          lateCloseReason={lateCloseReason}
          onLateCloseReasonChange={setLateCloseReason}
          acting={acting}
          submitDisabled={closeSubmitted || settlementPending}
          submitLabel={needsPriorSettlement ? 'Review settlement' : 'Review & close counter'}
          onSubmit={() => void confirmCloseCounter()}
        />
      ) : null}

      {status === 'CLOSED_PENDING' ? (
        <Card style={{ marginBottom: 14, backgroundColor: '#fff7ed' }}>
          <Card.Content>
            <Text variant="bodyMedium" style={{ color: '#c2410c', fontWeight: '700' }}>
              Settlement pending — billing blocked until manager approves.
            </Text>
          </Card.Content>
        </Card>
      ) : null}

      {status === 'APPROVED' ? (
        <Card style={{ marginBottom: 14, backgroundColor: '#f0fdf4' }}>
          <Card.Content>
            <Text variant="bodyMedium" style={{ color: '#15803d', fontWeight: '700' }}>
              Today&apos;s shift is complete. Drawer ₹0 — totals in office cash account.
            </Text>
          </Card.Content>
        </Card>
      ) : null}

      {canApprove && (pendingApprovals.length > 0 || pendingPurchases.length > 0) ? (
          <>
          <Text variant="titleMedium" style={{ fontWeight: '800', marginBottom: 8 }}>Approve</Text>
          {pendingApprovals.map((h) => (
            <List.Item
              key={String(h.id)}
              title={
                h.settlementType === 'COUNTER_SETTLEMENT' || h.sessionId
                  ? 'Counter settlement'
                  : 'Cash handover'
              }
              description={`Shift ${String(h.businessDate ?? '').slice(0, 10)} · Actual ${formatInr(Number(h.actualCash ?? 0))} · diff ${formatInr(Number(h.difference ?? 0))}`}
              right={() => (
                <Button compact onPress={() => void cafeApi.approveCashHandover(String(h.id)).then(load)}>
                  Approve
                </Button>
              )}
            />
          ))}
          {pendingPurchases.map((p) => (
            <List.Item
              key={String(p.id)}
              title={`Purchase cash ${formatInr(Number(p.amount ?? 0))}`}
              right={() => (
                <Button
                  compact
                  onPress={() => void cafeApi.approvePurchasePayment(String(p.id)).then(load)}
                >
                  Approve
                </Button>
              )}
            />
          ))}
        </>
      ) : null}

      <Snackbar visible={!!snack} onDismiss={() => setSnack(null)} duration={4000}>{snack}</Snackbar>
    </AppScreen>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
      <Text variant="bodyMedium" style={{ opacity: 0.65 }}>{label}</Text>
      <Text variant={bold ? 'titleMedium' : 'bodyMedium'} style={{ fontWeight: bold ? '900' : '600' }}>
        {value}
      </Text>
    </View>
  );
}

function Acct({ title, amount }: { title: string; amount: number }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Text variant="titleMedium" style={{ fontWeight: '900' }}>{formatInr(amount)}</Text>
      <Text variant="labelSmall" style={{ opacity: 0.5, textAlign: 'center' }}>{title}</Text>
    </View>
  );
}
