import React, { useCallback, useState } from 'react';
import { Alert, View } from 'react-native';
import { useFocusEffect, useNavigation, usePreventRemove } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Button, Card, Snackbar, Text } from 'react-native-paper';
import { CafeShiftSettlementFormCard } from '../../components/cafe/CafeShiftSettlementFormCard';
import { cafeApi } from '../../lib/api';
import { formatInr } from '../../lib/format';
import { todayIst } from '../../lib/cafe-date-ist';
import { cafeCanOperateCounterCash } from '../../lib/cafe-permissions';
import { useAuth } from '../../lib/auth-context';
import { useCafeCounterGate } from '../../lib/cafe-counter-gate-context';
import { unwrapData } from '../../lib/unwrap';
import { AppScreen, RefreshControl } from '../../components/ui/AppScreen';
import { LoadingState } from '../../components/ui';
import type { CafeStackParamList } from '../../navigation/types';
import { promptBiometric } from '../../auth/biometric';

/**
 * Mandatory full-screen — no back until prior business day counter is settled.
 */
export function CafePriorShiftSettlementScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();
  const { refresh: refreshGate } = useCafeCounterGate();
  const { user } = useAuth();
  const canSettleOwnShift = cafeCanOperateCounterCash(user);
  const today = todayIst();

  const [loading, setLoading] = useState(true);
  const [shiftDate, setShiftDate] = useState('');
  const [mustSettle, setMustSettle] = useState(false);
  const [shift, setShift] = useState({ openingCash: 0, cashSales: 0, cashExpenses: 0, expectedInDrawer: 0 });
  const [sales, setSales] = useState({ billCount: 0, totalSales: 0 });
  const [actual, setActual] = useState('');
  const [lateCloseReason, setLateCloseReason] = useState('');
  const [explanation, setExplanation] = useState('');
  const [acting, setActing] = useState(false);
  const [snack, setSnack] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await cafeApi.counterDeskSummary();
      const desk = unwrapData<{
        carryover?: boolean;
        requiresPriorSettlement?: boolean;
        shiftBusinessDate?: string;
        session?: { status?: string } | null;
        shift?: Record<string, number>;
        sales?: { billCount?: number; totalSales?: number };
      }>(res.data);
      const status = String(desk.session?.status ?? 'NOT_OPENED');
      const carry = Boolean(desk.carryover);
      const needs = Boolean(desk.requiresPriorSettlement) || (carry && status === 'OPEN');
      setMustSettle(needs);
      setShiftDate(String(desk.shiftBusinessDate ?? today));
      const sh = desk.shift ?? {};
      setShift({
        openingCash: Number(sh.openingCash ?? 0),
        cashSales: Number(sh.cashSales ?? 0),
        cashExpenses: Number(sh.cashExpenses ?? 0),
        expectedInDrawer: Number(sh.expectedInDrawer ?? 0),
      });
      setSales({
        billCount: Number(desk.sales?.billCount ?? 0),
        totalSales: Number(desk.sales?.totalSales ?? 0),
      });
      if (!needs && !done) {
        navigation.replace('CafeTabs');
        return;
      }
      if (status === 'OPEN' && !actual) {
        setActual(String(sh.expectedInDrawer ?? ''));
      }
    } catch (e) {
      setSnack(e instanceof Error ? e.message : 'Could not load counter');
    } finally {
      setLoading(false);
    }
  }, [done, navigation, today]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  usePreventRemove(mustSettle && !done, () => {
    Alert.alert(
      'Settlement required',
      `Close the ${shiftDate || 'previous'} counter shift before using the app.`,
    );
  });

  React.useLayoutEffect(() => {
    navigation.setOptions({
      headerShown: false,
      gestureEnabled: false,
    });
  }, [navigation]);

  async function submitSettlement() {
    const a = Number(actual);
    if (!Number.isFinite(a) || a < 0) {
      setSnack('Enter actual cash counted');
      return;
    }
    if (!lateCloseReason.trim()) {
      setSnack('Enter reason for late close');
      return;
    }
    if (!canSettleOwnShift) {
      setSnack('You cannot close this shift — ask manager');
      return;
    }
    const bio = await promptBiometric('Confirm prior shift settlement');
    if (!bio.success) {
      const ok = await new Promise<boolean>((resolve) => {
        Alert.alert('Complete settlement?', 'Drawer cash moves to office account.', [
          { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
          { text: 'Confirm', style: 'destructive', onPress: () => resolve(true) },
        ]);
      });
      if (!ok) return;
    }
    setActing(true);
    try {
      const note = [
        `Late close (${shiftDate}): ${lateCloseReason.trim()}`,
        explanation.trim(),
      ]
        .filter(Boolean)
        .join(' | ');
      await cafeApi.closeCounter({
        actualCash: a,
        explanation: note,
        lateCloseReason: lateCloseReason.trim(),
        idempotencyKey: `prior-settle-${shiftDate}-${user?.id ?? 'u'}`,
      });
      setDone(true);
      setMustSettle(false);
      await refreshGate();
      setSnack('Prior shift settled — opening desk');
      navigation.reset({
        index: 0,
        routes: [{ name: 'CafeTabs', params: { screen: 'CafeHome' } }],
      });
    } catch (e) {
      setSnack(e instanceof Error ? e.message : 'Settlement failed');
    } finally {
      setActing(false);
    }
  }

  function goDesk() {
    void refreshGate();
    navigation.reset({
      index: 0,
      routes: [{ name: 'CafeTabs' }],
    });
  }

  function openTodayCounter() {
    navigation.reset({
      index: 1,
      routes: [
        { name: 'CafeTabs' },
        { name: 'CafeCashHandover', params: { focus: 'open' } },
      ],
    });
  }

  if (loading && !shiftDate) return <LoadingState />;

  return (
    <AppScreen
      scroll
      padded
      style={{ paddingTop: 48 }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} />}
    >
      <Text variant="headlineSmall" style={{ fontWeight: '900', marginBottom: 4 }}>
        Close previous shift
      </Text>
      <Text variant="bodyMedium" style={{ opacity: 0.65, marginBottom: 16 }}>
        Today {today} · your {shiftDate || 'prior'} shift is still open. Close it and hand cash to
        manager for approval — then you can open today&apos;s counter.
      </Text>

      {done ? (
        <Card style={{ borderRadius: 16, backgroundColor: '#f0fdf4' }}>
          <Card.Content>
            <Text variant="titleMedium" style={{ fontWeight: '800', color: '#15803d', marginBottom: 8 }}>
              {shiftDate} shift settled
            </Text>
            <Text variant="bodySmall" style={{ marginBottom: 16, opacity: 0.75 }}>
              Desk is available. Open today&apos;s counter when you start billing.
            </Text>
            <Button mode="contained" icon="view-dashboard" style={{ marginBottom: 8, borderRadius: 10 }} onPress={goDesk}>
              Go to desk
            </Button>
            {canSettleOwnShift ? (
              <Button mode="outlined" icon="door-open" style={{ borderRadius: 10 }} onPress={openTodayCounter}>
                Open counter for {today}
              </Button>
            ) : null}
          </Card.Content>
        </Card>
      ) : (
        <>
          <Card mode="elevated" style={{ marginBottom: 12, borderRadius: 14 }}>
            <Card.Content>
              <Text variant="titleSmall" style={{ fontWeight: '800', marginBottom: 8 }}>
                {shiftDate} · shift summary
              </Text>
              <Row label="Bills" value={String(sales.billCount)} />
              <Row label="Total sales" value={formatInr(sales.totalSales)} />
              <Row label="Opening float" value={formatInr(shift.openingCash)} />
              <Row label="Cash sales" value={formatInr(shift.cashSales)} />
              <Row label="Expected in drawer" value={formatInr(shift.expectedInDrawer)} bold />
            </Card.Content>
          </Card>

          {canSettleOwnShift ? (
            <CafeShiftSettlementFormCard
              active={mustSettle && !done}
              shiftBusinessDate={shiftDate}
              expectedInDrawer={shift.expectedInDrawer}
              needsPriorSettlement
              showLateReason
              actual={actual}
              onActualChange={setActual}
              explanation={explanation}
              onExplanationChange={setExplanation}
              lateCloseReason={lateCloseReason}
              onLateCloseReasonChange={setLateCloseReason}
              acting={acting}
              submitLabel={`Review settlement for ${shiftDate}`}
              onSubmit={() => void submitSettlement()}
            />
          ) : (
            <Card style={{ backgroundColor: '#fff7ed', borderRadius: 14 }}>
              <Card.Content>
                <Text variant="bodyMedium" style={{ color: '#c2410c', fontWeight: '700' }}>
                  Ask a manager to close settlement for {shiftDate}.
                </Text>
              </Card.Content>
            </Card>
          )}
        </>
      )}

      <Snackbar visible={!!snack} onDismiss={() => setSnack(null)} duration={5000}>{snack}</Snackbar>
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
