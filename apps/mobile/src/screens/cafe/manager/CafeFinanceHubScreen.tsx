import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ActivityIndicator, Text, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cafeApi } from '../../../lib/api';
import { unwrapData } from '../../../lib/unwrap';
import { formatInr } from '../../../lib/format';
import { CafeStackParamList } from '../../../navigation/types';
import { useAuth } from '../../../lib/auth-context';
import {
  cafeCanBankTreasury,
  cafeCanCashApprove,
  cafeCanExpenseRead,
  cafeCanOperateCounterCash,
} from '../../../lib/cafe-permissions';
import {
  CafeFinanceCompactHeader,
  CafeFinanceDivider,
  CafeFinanceListRow,
  CafeFinanceMoneyHero,
  CafeFinanceQuickAction,
  CafeFinanceSectionTitle,
} from '../../../components/cafe/finance/CafeFinanceUi';
import { buildRecentFinanceActivity, signedAmount } from '../../../lib/cafe-finance-format';
import { LoadingState } from '../../../components/ui';
import { RefreshControl } from '../../../components/ui/AppScreen';

export function CafeFinanceHubScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();
  const { user } = useAuth();
  const canApprove = cafeCanCashApprove(user);
  const canBank = cafeCanBankTreasury(user);
  const canExpenses = cafeCanExpenseRead(user);
  const canCounter = cafeCanOperateCounterCash(user);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [balances, setBalances] = useState({ counter: 0, uncleared: 0, cash: 0, bank: 0 });
  const [treasury, setTreasury] = useState({
    awaitingReceive: 0,
    awaitingReceiveAmount: 0,
    awaitingClear: 0,
  });
  const [shift, setShift] = useState({ cashSales: 0, cashExpenses: 0, expectedInDrawer: 0 });
  const [pending, setPending] = useState({ total: 0, handover: 0, deposit: 0, expense: 0 });
  const [expenses, setExpenses] = useState<Array<Record<string, unknown>>>([]);
  const [deposits, setDeposits] = useState<Array<Record<string, unknown>>>([]);
  const [handovers, setHandovers] = useState<Array<Record<string, unknown>>>([]);

  const load = useCallback(async (silent?: boolean) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);
    try {
      const [balRes, sumRes, deskRes, pendRes, expRes, hoRes, depRes] = await Promise.all([
        cafeApi.treasuryBalances().catch(() => ({ data: {} })),
        canApprove ? cafeApi.treasurySummary().catch(() => ({ data: {} })) : Promise.resolve({ data: {} }),
        cafeApi.counterDeskSummary().catch(() => ({ data: {} })),
        cafeApi.cashPendingCounts().catch(() => ({ data: {} })),
        canExpenses ? cafeApi.listExpenses() : Promise.resolve({ data: { expenses: [] } }),
        cafeApi.listCashHandovers().catch(() => ({ data: { handovers: [] } })),
        canBank ? cafeApi.listBankDeposits() : Promise.resolve({ data: { deposits: [] } }),
      ]);
      const bal = unwrapData<{ counter?: number; uncleared?: number; cash?: number; bank?: number }>(
        balRes.data,
      );
      const sum = unwrapData<{
        balances?: { uncleared?: number; clearedCash?: number };
        handovers?: {
          awaitingReceive?: number;
          awaitingReceiveAmount?: number;
          awaitingClear?: number;
        };
      }>(sumRes.data);
      setBalances({
        counter: Number(bal.counter ?? 0),
        uncleared: Number(sum.balances?.uncleared ?? bal.uncleared ?? 0),
        cash: Number(sum.balances?.clearedCash ?? bal.cash ?? 0),
        bank: Number(bal.bank ?? 0),
      });
      setTreasury({
        awaitingReceive: Number(sum.handovers?.awaitingReceive ?? 0),
        awaitingReceiveAmount: Number(sum.handovers?.awaitingReceiveAmount ?? 0),
        awaitingClear: Number(sum.handovers?.awaitingClear ?? 0),
      });
      const desk = unwrapData<{ shift?: Record<string, number> }>(deskRes.data);
      const sh = desk.shift ?? {};
      setShift({
        cashSales: Number(sh.cashSales ?? 0),
        cashExpenses: Number(sh.cashExpenses ?? 0),
        expectedInDrawer: Number(sh.expectedInDrawer ?? 0),
      });
      const hoList =
        unwrapData<{ handovers?: Array<Record<string, unknown>> }>(hoRes.data).handovers ?? [];
      const submittedHandovers = hoList.filter((x) => x.status === 'SUBMITTED');
      const pc = unwrapData<Record<string, number>>(pendRes.data);
      const handoverFromList = submittedHandovers.length;
      const handoverCount = Math.max(Number(pc.handover ?? 0), handoverFromList);
      const expenseFromApi = Number(pc.expense ?? 0);
      setPending({
        total: Math.max(Number(pc.total ?? 0), handoverCount + expenseFromApi),
        handover: handoverCount,
        deposit: Number(pc.deposit ?? 0),
        expense: expenseFromApi,
      });
      setExpenses(unwrapData<{ expenses?: Array<Record<string, unknown>> }>(expRes.data).expenses ?? []);
      setHandovers(hoList);
      setDeposits(unwrapData<{ deposits?: Array<Record<string, unknown>> }>(depRes.data).deposits ?? []);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [canBank, canExpenses, canApprove]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const cashInHand = balances.counter + balances.cash;
  const activity = useMemo(
    () => buildRecentFinanceActivity({ expenses, deposits, handovers }),
    [expenses, deposits, handovers],
  );

  const pendingRows = useMemo(() => {
    const rows: Array<{ key: string; title: string; amount: number; onPress: () => void }> = [];
    for (const h of handovers.filter((x) => x.status === 'SUBMITTED').slice(0, 3)) {
      const isCounter = h.settlementType === 'COUNTER_SETTLEMENT' || Boolean(h.sessionId);
      const shiftDate = String(h.businessDate ?? '').slice(0, 10);
      rows.push({
        key: String(h.id),
        title: isCounter
          ? `Counter settlement${shiftDate ? ` · ${shiftDate}` : ''}`
          : 'Cash handover',
        amount: Number(h.actualCash ?? 0),
        onPress: () => navigation.navigate('CafeHandoverDetail', { handoverId: String(h.id) }),
      });
    }
    for (const e of expenses.filter((x) => x.status === 'SUBMITTED').slice(0, 3)) {
      rows.push({
        key: String(e.id),
        title: `Expense — ${String(e.category)}`,
        amount: Number(e.amount ?? 0),
        onPress: () => navigation.navigate('CafeExpenseDetail', { expenseId: String(e.id) }),
      });
    }
    return rows.slice(0, 4);
  }, [handovers, expenses, navigation]);

  const quickActions = [
    {
      key: 'handover',
      icon: 'cash-register',
      label: 'Cash handover',
      tint: '#fef3c7',
      visible: canCounter || canApprove,
      onPress: () =>
        canApprove
          ? navigation.navigate('CafeHandoverList')
          : navigation.navigate('CafeCashHandover', { simple: true }),
    },
    {
      key: 'bank-acct',
      icon: 'bank-outline',
      label: 'Bank accounts',
      tint: '#e0e7ff',
      visible: canBank,
      onPress: () => navigation.navigate('CafeBankAccounts'),
    },
    {
      key: 'bank',
      icon: 'bank',
      label: 'Bank deposit',
      tint: '#dbeafe',
      visible: canBank,
      onPress: () => navigation.navigate('CafeBankDeposits'),
    },
    {
      key: 'expense',
      icon: 'receipt',
      label: 'Add expense',
      tint: '#fce7f3',
      visible: canExpenses,
      onPress: () => navigation.navigate('CafeExpenses', { openAdd: true }),
    },
    {
      key: 'tx',
      icon: 'swap-horizontal',
      label: 'Transactions',
      tint: '#e0e7ff',
      visible: canExpenses || canApprove,
      onPress: () => navigation.navigate('CafeExpenses'),
    },
  ].filter((a) => a.visible);

  if (loading && !refreshing) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
        <CafeFinanceCompactHeader title="Cash & expenses" subtitle="Track cash, deposits and expenses" />
        <LoadingState />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <CafeFinanceCompactHeader
        title="Cash & expenses"
        subtitle="Track cash, deposits and expenses"
        right={loading ? <ActivityIndicator size={20} style={{ marginRight: 12 }} /> : undefined}
      />
      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} />}
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
      >
        <CafeFinanceMoneyHero
          label="Cleared company cash"
          amount={balances.cash}
          rows={[
            { label: 'Uncleared (with staff)', value: formatInr(balances.uncleared) },
            { label: 'Counter drawer (ledger)', value: formatInr(balances.counter) },
            { label: 'Bank', value: formatInr(balances.bank) },
          ]}
        />

        {canApprove && treasury.awaitingReceive > 0 ? (
          <Pressable
            onPress={() => navigation.navigate('CafeFinanceApprovals')}
            style={{
              marginHorizontal: 16,
              marginBottom: 8,
              padding: 14,
              borderRadius: 12,
              backgroundColor: '#fff7ed',
              borderWidth: 1,
              borderColor: '#fdba74',
            }}
          >
            <Text style={{ fontWeight: '800', color: '#c2410c' }}>Cash to receive</Text>
            <Text style={{ marginTop: 4, fontSize: 13, color: '#9a3412' }}>
              {treasury.awaitingReceive} handover{treasury.awaitingReceive === 1 ? '' : 's'} ·{' '}
              {formatInr(treasury.awaitingReceiveAmount)}
            </Text>
          </Pressable>
        ) : null}

        {quickActions.length > 0 ? (
          <>
            <CafeFinanceSectionTitle>Quick actions</CafeFinanceSectionTitle>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16 }}>
              {quickActions.map((a) => (
                <View key={a.key} style={{ width: '48%', flexGrow: 1 }}>
                  <CafeFinanceQuickAction icon={a.icon} label={a.label} tint={a.tint} onPress={a.onPress} />
                </View>
              ))}
            </View>
          </>
        ) : null}

        {canApprove ? (
          <>
            <CafeFinanceSectionTitle>Pending approval</CafeFinanceSectionTitle>
            {pending.total > 0 && pendingRows.length > 0 ? (
              <View>
                <Text style={{ marginHorizontal: 16, marginBottom: 8, fontSize: 13, fontWeight: '600', color: theme.colors.onSurfaceVariant }}>
                  {pending.total} item{pending.total === 1 ? '' : 's'} need approval
                </Text>
                {pendingRows.map((r, i) => (
                  <View key={r.key}>
                    {i > 0 ? <CafeFinanceDivider inset={16} /> : null}
                    <CafeFinanceListRow
                      title={r.title}
                      amount={formatInr(r.amount)}
                      amountTone="neutral"
                      onPress={r.onPress}
                    />
                  </View>
                ))}
                <Pressable
                  onPress={() => navigation.navigate('CafeFinanceApprovals')}
                  style={{ marginHorizontal: 16, marginTop: 12, paddingVertical: 10 }}
                >
                  <Text style={{ fontSize: 14, fontWeight: '800', color: theme.colors.primary }}>Review approvals</Text>
                </Pressable>
              </View>
            ) : pending.handover > 0 || pending.expense > 0 ? (
              <Pressable
                onPress={() => navigation.navigate('CafeFinanceApprovals')}
                style={{ marginHorizontal: 16, paddingVertical: 8 }}
              >
                <Text style={{ fontSize: 14, fontWeight: '700', color: theme.colors.primary }}>
                  {pending.handover > 0
                    ? `${pending.handover} counter settlement${pending.handover > 1 ? 's' : ''} waiting — review`
                    : `${pending.expense} expense(s) waiting — review`}
                </Text>
              </Pressable>
            ) : (
              <Text style={{ marginHorizontal: 16, fontSize: 13, color: theme.colors.onSurfaceVariant }}>
                You&apos;re all caught up
              </Text>
            )}
          </>
        ) : null}

        <CafeFinanceSectionTitle>Recent activity</CafeFinanceSectionTitle>
        {activity.length === 0 ? (
          <Text style={{ marginHorizontal: 16, fontSize: 13, color: theme.colors.onSurfaceVariant }}>No recent transactions</Text>
        ) : (
          activity.map((row, i) => (
            <View key={row.id}>
              {i > 0 ? <CafeFinanceDivider inset={16} /> : null}
              <CafeFinanceListRow
                title={row.title}
                subtitle={row.subtitle}
                amount={signedAmount(row.amount, row.direction)}
                amountTone={row.direction === 'in' ? 'in' : row.direction === 'out' ? 'out' : 'neutral'}
                meta={row.at ? undefined : undefined}
                status={row.status}
                onPress={
                  row.expenseId
                    ? () => navigation.navigate('CafeExpenseDetail', { expenseId: row.expenseId! })
                    : row.handoverId
                      ? () => navigation.navigate('CafeHandoverDetail', { handoverId: row.handoverId! })
                      : undefined
                }
              />
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}
