import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { manufacturingApi } from '../../lib/api';
import { monthStart, todayIso } from '../../lib/format';
import { unwrapData } from '../../lib/unwrap';
import {
  ExpenseDetailSheet,
  ExpenseListCard,
  ExpenseStatusTabs,
  ExpenseSummaryHero,
  type ExpenseRow,
  type ExpenseTab,
  resolveExpenseStage,
} from '../../components/branch-expenses-ui';
import { useAuth } from '../../lib/auth-context';
import { getUserPermissions, mfgCanApproveExpenseAtStage } from '../../lib/branch-permissions';
import { useTradeDepotDesk } from '../../lib/depot-context';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import { spacing } from '../../theme/design-tokens';
import { LoadingState } from '../../components/ui';
import { TradeDeskSafeScreen } from '../../components/trade-desk-safe-screen';
import type { DepotStackParamList } from '../../navigation/types';

function mapRow(e: Record<string, unknown>): ExpenseRow {
  return {
    id: String(e.id),
    expenseNo: e.expenseNo ? String(e.expenseNo) : undefined,
    expenseDate: String(e.expenseDate ?? ''),
    categoryLabel: String(e.categoryLabel ?? 'Expense'),
    amount: Number(e.amount ?? 0),
    vendorName: e.vendorName ? String(e.vendorName) : null,
    description: e.description ? String(e.description) : null,
    paidVia: e.paidVia ? String(e.paidVia) : undefined,
    approvalStatus: String(e.approvalStatus ?? 'PENDING_APPROVAL'),
    approvalStage: e.approvalStage ? String(e.approvalStage) : undefined,
    approvalStageLabel: e.approvalStageLabel ? String(e.approvalStageLabel) : undefined,
    submittedBy: e.submittedBy ? String(e.submittedBy) : undefined,
  };
}

function statusForTab(tab: ExpenseTab, status: string) {
  if (tab === 'all') return true;
  if (tab === 'approved') return status === 'APPROVED';
  if (tab === 'rejected') return status === 'REJECTED';
  return status === 'PENDING_APPROVAL' || status === 'PENDING';
}

export function DepotExpensesScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<DepotStackParamList>>();
  const { desk } = useTradeDepotDesk();
  const { user } = useAuth();
  const permissions = getUserPermissions(user);
  const [tab, setTab] = useState<ExpenseTab>('pending');
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<ExpenseRow[]>([]);
  const [detailRow, setDetailRow] = useState<ExpenseRow | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await manufacturingApi.tradeDepotDeskExpenses({
        from: monthStart(),
        to: todayIso(),
      });
      const data = unwrapData<{
        expenses?: Array<Record<string, unknown>>;
        pendingExpenses?: Array<Record<string, unknown>>;
        rejectedExpenses?: Array<Record<string, unknown>>;
      }>(res.data);
      const all = [
        ...(data.pendingExpenses ?? []).map(mapRow),
        ...(data.expenses ?? []).map(mapRow),
        ...(data.rejectedExpenses ?? []).map(mapRow),
      ];
      setRows(all);
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const filtered = useMemo(
    () => rows.filter((r) => statusForTab(tab, r.approvalStatus)),
    [rows, tab],
  );

  const canApproveRow = (row: ExpenseRow) =>
    mfgCanApproveExpenseAtStage(permissions, resolveExpenseStage(row));

  if (loading && !rows.length) return <LoadingState message="Loading company expenses…" />;

  return (
    <TradeDeskSafeScreen style={{ flex: 1, backgroundColor: TRADE_DESK.bg }}>
      <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.md }}>
        <Pressable onPress={() => navigation.goBack()}>
          <Text style={{ fontWeight: '600', color: TRADE_DESK.primary }}>← Back</Text>
        </Pressable>
        <Text style={{ fontSize: 22, fontWeight: '800', color: TRADE_DESK.text, marginTop: 8 }}>
          Company expenses
        </Text>
        <Text style={{ fontSize: 12, color: TRADE_DESK.muted, marginTop: 4 }}>
          {desk?.legalEntity?.legalName ?? 'Child GST'} · pay from company bank on web Payments
        </Text>
        <Pressable
          onPress={() => navigation.navigate('DepotNewExpense')}
          style={{
            marginTop: 12,
            alignSelf: 'flex-start',
            backgroundColor: TRADE_DESK.primary,
            paddingHorizontal: 14,
            paddingVertical: 8,
            borderRadius: 8,
          }}
        >
          <Text style={{ color: '#fff', fontWeight: '700' }}>New expense</Text>
        </Pressable>
      </View>
      <ExpenseSummaryHero
        periodLabel={new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
        activeTab={tab}
        pendingCount={rows.filter((r) => r.approvalStatus === 'PENDING_APPROVAL').length}
        entryCount={rows.length}
        summary={{
          total: rows.reduce((s, r) => s + r.amount, 0),
          approved: rows.filter((r) => r.approvalStatus === 'APPROVED').reduce((s, r) => s + r.amount, 0),
          pending: rows.filter((r) => r.approvalStatus === 'PENDING_APPROVAL').reduce((s, r) => s + r.amount, 0),
          rejected: rows.filter((r) => r.approvalStatus === 'REJECTED').reduce((s, r) => s + r.amount, 0),
          approvedPct: 0,
          pendingPct: 0,
          rejectedPct: 0,
        }}
      />
      <ExpenseStatusTabs active={tab} onChange={setTab} />
      <FlatList
        data={filtered}
        keyExtractor={(r) => r.id}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} />}
        contentContainerStyle={{ paddingBottom: 100 }}
        renderItem={({ item }) => (
          <ExpenseListCard row={item} onPress={() => setDetailRow(item)} />
        )}
      />
      <ExpenseDetailSheet
        visible={detailRow != null}
        row={detailRow}
        onClose={() => setDetailRow(null)}
        canApprove={detailRow ? canApproveRow(detailRow) : false}
        onUpdated={() => void load()}
      />
    </TradeDeskSafeScreen>
  );
}
