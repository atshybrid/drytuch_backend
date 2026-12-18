import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cafeApi } from '../../../lib/api';
import { unwrapData } from '../../../lib/unwrap';
import { formatInr } from '../../../lib/format';
import { CafeStackParamList } from '../../../navigation/types';
import {
  cafeCanBankTreasury,
  cafeCanCashApprove,
  cafeCanExpenseApprove,
} from '../../../lib/cafe-permissions';
import { useAuth } from '../../../lib/auth-context';
import {
  CafeFinanceCompactHeader,
  CafeFinanceDivider,
  CafeFinanceFilterChip,
  CafeFinanceListRow,
} from '../../../components/cafe/finance/CafeFinanceUi';
import { fmtFinanceDate } from '../../../lib/cafe-finance-format';
import { LoadingState } from '../../../components/ui';
import { RefreshControl } from '../../../components/ui/AppScreen';

type Kind = 'all' | 'cash' | 'expenses' | 'deposits';

type ApprovalRow = {
  id: string;
  kind: Exclude<Kind, 'all'>;
  title: string;
  subtitle: string;
  amount: number;
  at: string;
  handoverId?: string;
  expenseId?: string;
  openDeposits?: boolean;
};

export function CafeFinanceApprovalsScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();
  const { user } = useAuth();
  const canCash = cafeCanCashApprove(user);
  const canExp = cafeCanExpenseApprove(user);
  const canBank = cafeCanBankTreasury(user) && canCash;

  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Kind>('all');
  const [rows, setRows] = useState<ApprovalRow[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [hoRes, expRes, depRes] = await Promise.all([
        canCash ? cafeApi.listCashHandovers() : Promise.resolve({ data: { handovers: [] } }),
        canExp ? cafeApi.listExpenses('SUBMITTED') : Promise.resolve({ data: { expenses: [] } }),
        canBank ? cafeApi.listBankDeposits() : Promise.resolve({ data: { deposits: [] } }),
      ]);
      const items: ApprovalRow[] = [];
      for (const h of unwrapData<{ handovers?: Array<Record<string, unknown>> }>(hoRes.data).handovers ?? []) {
        if (h.status !== 'SUBMITTED') continue;
        const isCounter = h.settlementType === 'COUNTER_SETTLEMENT' || Boolean(h.sessionId);
        items.push({
          id: `h-${h.id}`,
          kind: 'cash',
          title: isCounter ? 'Counter settlement' : 'Cash handover',
          subtitle: String(h.businessDate ?? '').slice(0, 10),
          amount: Number(h.actualCash ?? 0),
          at: String(h.submittedAt ?? ''),
          handoverId: String(h.id),
        });
      }
      for (const e of unwrapData<{ expenses?: Array<Record<string, unknown>> }>(expRes.data).expenses ?? []) {
        items.push({
          id: `e-${e.id}`,
          kind: 'expenses',
          title: `Expense · ${String(e.category)}`,
          subtitle: String(e.vendor ?? ''),
          amount: Number(e.amount ?? 0),
          at: String(e.submittedAt ?? e.expenseDate ?? ''),
          expenseId: String(e.id),
        });
      }
      for (const d of unwrapData<{ deposits?: Array<Record<string, unknown>> }>(depRes.data).deposits ?? []) {
        if (d.status !== 'SUBMITTED') continue;
        items.push({
          id: `d-${d.id}`,
          kind: 'deposits',
          title: `Bank deposit · ${String(d.bankName)}`,
          subtitle: String(d.referenceNo ?? ''),
          amount: Number(d.amount ?? 0),
          at: String(d.depositDate ?? ''),
          openDeposits: true,
        });
      }
      items.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
      setRows(items);
    } finally {
      setLoading(false);
    }
  }, [canBank, canCash, canExp]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const filtered = useMemo(() => {
    if (filter === 'all') return rows;
    return rows.filter((r) => r.kind === filter);
  }, [rows, filter]);

  const chips: Kind[] = ['all', ...(canCash ? (['cash'] as Kind[]) : []), ...(canExp ? (['expenses'] as Kind[]) : []), ...(canBank ? (['deposits'] as Kind[]) : [])];

  if (loading && !rows.length) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
        <CafeFinanceCompactHeader title="Approvals" subtitle={`${rows.length} pending`} />
        <LoadingState />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <CafeFinanceCompactHeader title="Approvals" subtitle={`${rows.length} pending`} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingVertical: 10 }}>
        {chips.map((c) => (
          <CafeFinanceFilterChip
            key={c}
            label={c === 'all' ? 'All' : c.charAt(0).toUpperCase() + c.slice(1)}
            selected={filter === c}
            onPress={() => setFilter(c)}
          />
        ))}
      </View>
      <FlatList
        data={filtered}
        keyExtractor={(r) => r.id}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} />}
        contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}
        ListEmptyComponent={
          <Text style={{ textAlign: 'center', marginTop: 40, color: theme.colors.onSurfaceVariant }}>No pending approvals</Text>
        }
        ItemSeparatorComponent={() => <CafeFinanceDivider inset={16} />}
        renderItem={({ item }) => (
          <CafeFinanceListRow
            title={item.title}
            subtitle={item.subtitle}
            meta={fmtFinanceDate(item.at)}
            amount={formatInr(item.amount)}
            status="SUBMITTED"
            onPress={() => {
              if (item.handoverId) navigation.navigate('CafeHandoverDetail', { handoverId: item.handoverId });
              else if (item.expenseId) navigation.navigate('CafeExpenseDetail', { expenseId: item.expenseId });
              else if (item.openDeposits) navigation.navigate('CafeBankDeposits');
            }}
          />
        )}
      />
    </View>
  );
}
