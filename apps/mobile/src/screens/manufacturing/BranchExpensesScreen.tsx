import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState, FlatList, RefreshControl, Text, View } from 'react-native';
import { useFocusEffect, useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { BranchStackParamList } from '../../navigation/types';
import { manufacturingApi } from '../../lib/api';
import { useBranch } from '../../lib/branch-context';
import { formatPeriodRangeLabel } from '../../lib/format';
import { unwrapData } from '../../lib/unwrap';
import {
  TreasuryPeriodPicker,
  treasuryPeriodForPreset,
  type TreasuryPeriod,
} from '../../components/manufacturing/treasury-period-picker';
import {
  AddExpenseFab,
  ExpenseDetailSheet,
  ExpenseListCard,
  ExpenseStatusTabs,
  ExpenseSummaryHero,
  ExpensesAppBar,
  type ExpenseMonthSummary,
  type ExpenseRow,
  type ExpenseTab,
  resolveExpenseStage,
} from '../../components/branch-expenses-ui';
import { useAuth } from '../../lib/auth-context';
import { getUserPermissions, mfgCanApproveExpenseAtStage } from '../../lib/branch-permissions';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import { spacing } from '../../theme/design-tokens';
import { LoadingState } from '../../components/ui';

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

function statusForTab(tab: ExpenseTab, status: string): boolean {
  if (tab === 'all') return true;
  if (tab === 'approved') return status === 'APPROVED';
  if (tab === 'rejected') return status === 'REJECTED';
  return status === 'PENDING_APPROVAL' || status === 'PENDING';
}

function isPendingStatus(status: string) {
  return status === 'PENDING_APPROVAL' || status === 'PENDING';
}

export function BranchExpensesScreen() {
  const { branch } = useBranch();
  const navigation = useNavigation<NativeStackNavigationProp<BranchStackParamList>>();
  const route = useRoute<RouteProp<BranchStackParamList, 'BranchExpenses'>>();
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState<TreasuryPeriod>(() => treasuryPeriodForPreset('month'));
  const [rows, setRows] = useState<ExpenseRow[]>([]);
  const [summary, setSummary] = useState<ExpenseMonthSummary>({
    total: 0,
    approved: 0,
    pending: 0,
    rejected: 0,
    approvedPct: 0,
    pendingPct: 0,
    rejectedPct: 0,
  });
  const [tab, setTab] = useState<ExpenseTab>(route.params?.tab ?? 'all');
  const [search, setSearch] = useState('');
  const { user } = useAuth();
  const permissions = getUserPermissions(user);
  const canApproveRow = (row: ExpenseRow) =>
    mfgCanApproveExpenseAtStage(permissions, resolveExpenseStage(row));
  const [detailRow, setDetailRow] = useState<ExpenseRow | null>(null);

  const periodLabel = useMemo(
    () => formatPeriodRangeLabel(period.from, period.to),
    [period.from, period.to],
  );

  const tabCounts = useMemo(() => {
    const pending = rows.filter((r) => isPendingStatus(r.approvalStatus)).length;
    const approved = rows.filter((r) => r.approvalStatus === 'APPROVED').length;
    const rejected = rows.filter((r) => r.approvalStatus === 'REJECTED').length;
    return {
      all: rows.length,
      pending,
      approved,
      rejected,
    } satisfies Record<ExpenseTab, number>;
  }, [rows]);

  const pendingCount = tabCounts.pending;

  const load = useCallback(async () => {
    if (!branch) return;
    setLoading(true);
    try {
      const res = await manufacturingApi.branchExpenses(branch.id, {
        from: period.from,
        to: period.to,
      });
      const data = unwrapData<{
        expenses?: Array<Record<string, unknown>>;
        pendingExpenses?: Array<Record<string, unknown>>;
        rejectedExpenses?: Array<Record<string, unknown>>;
        summary?: Record<string, number>;
      }>(res.data);
      const approved = (data.expenses ?? []).map(mapRow);
      const pending = (data.pendingExpenses ?? []).map(mapRow);
      const rejected = (data.rejectedExpenses ?? []).map(mapRow);
      const all = [...pending, ...approved, ...rejected];
      setRows(all);

      const approvedTotal = Number(data.summary?.approvedTotal ?? approved.reduce((s, e) => s + e.amount, 0));
      const pendingTotal = Number(data.summary?.pendingTotal ?? pending.reduce((s, e) => s + e.amount, 0));
      const rejectedTotal = rejected.reduce((s, e) => s + e.amount, 0);
      const total = approvedTotal + pendingTotal + rejectedTotal;
      const pct = (n: number) => (total > 0 ? Math.round((n / total) * 100) : 0);

      setSummary({
        total,
        approved: approvedTotal,
        pending: pendingTotal,
        rejected: rejectedTotal,
        approvedPct: pct(approvedTotal),
        pendingPct: pct(pendingTotal),
        rejectedPct: pct(rejectedTotal),
      });
    } catch {
      setRows([]);
      setSummary({
        total: 0,
        approved: 0,
        pending: 0,
        rejected: 0,
        approvedPct: 0,
        pendingPct: 0,
        rejectedPct: 0,
      });
    } finally {
      setLoading(false);
    }
  }, [branch, period.from, period.to]);

  useFocusEffect(
    useCallback(() => {
      void load();
      if (route.params?.openAdd) {
        navigation.navigate('BranchNewExpense');
        navigation.setParams({ openAdd: undefined });
      }
    }, [load, navigation, route.params?.openAdd]),
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void load();
    });
    return () => sub.remove();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows
      .filter((r) => statusForTab(tab, r.approvalStatus))
      .filter((r) => {
        if (!q) return true;
        return (
          r.categoryLabel.toLowerCase().includes(q) ||
          (r.description?.toLowerCase().includes(q) ?? false) ||
          (r.vendorName?.toLowerCase().includes(q) ?? false) ||
          (r.expenseNo?.toLowerCase().includes(q) ?? false)
        );
      })
      .sort((a, b) => b.expenseDate.localeCompare(a.expenseDate));
  }, [rows, tab, search]);

  if (!branch) return <LoadingState message="No branch" />;
  if (loading && !rows.length) return <LoadingState message="Loading expenses…" />;

  return (
    <View style={{ flex: 1, backgroundColor: TRADE_DESK.bg }}>
      <ExpensesAppBar
        branchName={branch.name}
        search={search}
        onSearchChange={setSearch}
        onBack={() => navigation.goBack()}
      />
      <FlatList
        data={filtered}
        keyExtractor={(r) => r.id}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} />}
        ListHeaderComponent={
          <>
            <TreasuryPeriodPicker period={period} onChange={setPeriod} allowCustom />
            <ExpenseStatusTabs active={tab} onChange={setTab} counts={tabCounts} />
            <ExpenseSummaryHero
              summary={summary}
              periodLabel={periodLabel}
              activeTab={tab}
              pendingCount={pendingCount}
              entryCount={rows.length}
            />
            <Text
              style={{
                marginHorizontal: spacing.lg,
                marginTop: spacing.lg,
                marginBottom: spacing.sm,
                fontSize: 15,
                fontWeight: '800',
                color: TRADE_DESK.text,
              }}
            >
              Entries ({filtered.length})
            </Text>
          </>
        }
        renderItem={({ item }) => (
          <ExpenseListCard
            row={item}
            needsYourApproval={canApproveRow(item) && isPendingStatus(item.approvalStatus)}
            onPress={() => setDetailRow(item)}
          />
        )}
        ListEmptyComponent={
          <Text
            style={{
              textAlign: 'center',
              color: TRADE_DESK.muted,
              paddingHorizontal: spacing.xl,
              paddingTop: spacing.xxl,
              fontWeight: '600',
              lineHeight: 20,
            }}
          >
            {search
              ? 'No expenses match your search.'
              : `No ${tab === 'all' ? '' : tab + ' '}expenses for ${periodLabel}. Try Last month or widen dates.`}
          </Text>
        }
        contentContainerStyle={{ paddingBottom: 100 }}
      />

      <AddExpenseFab onPress={() => navigation.navigate('BranchNewExpense')} />

      <ExpenseDetailSheet
        visible={detailRow != null}
        row={detailRow}
        canApprove={detailRow ? canApproveRow(detailRow) : false}
        onClose={() => setDetailRow(null)}
        onUpdated={() => void load()}
      />
    </View>
  );
}
