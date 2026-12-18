import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshControl, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useTheme } from 'react-native-paper';
import { manufacturingApi } from '../../lib/api';
import { useBranch } from '../../lib/branch-context';
import { unwrapData } from '../../lib/unwrap';
import {
  ExpenseDetailSheet,
  ExpenseListCard,
  type ExpenseRow,
  type ExpenseTab,
} from '../../components/branch-expenses-ui';
import { ManagerDashboardScroll } from '../../components/manufacturing/branch-manager-dashboard';
import {
  OwnerExpenseReportHeader,
  type OwnerExpenseScopeOption,
} from '../../components/manufacturing/owner-expense-report-header';
import {
  treasuryPeriodForPreset,
  type TreasuryPeriod,
} from '../../components/manufacturing/treasury-period-picker';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import { spacing } from '../../theme/design-tokens';
import { LoadingState } from '../../components/ui';

type LegalEntity = { id: string; legalName: string; isPrimary?: boolean };

type ScopeMode = 'all' | 'factory' | 'company' | 'branch';

type ScopeFilter =
  | { kind: 'all' }
  | { kind: 'factory' }
  | { kind: 'entity'; legalEntityId: string; label: string }
  | { kind: 'branch'; retailBranchId: string; label: string };

function mapExpenseRow(e: Record<string, unknown>): ExpenseRow {
  const branch = e.retailBranch as { name?: string } | null | undefined;
  const employee = e.employee as { fullName?: string } | null | undefined;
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
    submittedBy: employee?.fullName ? String(employee.fullName) : undefined,
    retailBranchId: e.retailBranchId != null ? String(e.retailBranchId) : null,
    branchName: branch?.name ? String(branch.name) : null,
    legalEntityId: e.legalEntityId != null ? String(e.legalEntityId) : null,
  };
}

function statusForTab(tab: ExpenseTab, status: string): boolean {
  if (tab === 'all') return true;
  if (tab === 'approved') return status === 'APPROVED';
  if (tab === 'rejected') return status === 'REJECTED';
  return status === 'PENDING_APPROVAL' || status === 'PENDING';
}

function formatSectionDate(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

export function OwnerExpenseReportScreen() {
  const theme = useTheme();
  const { branches } = useBranch();

  const [loading, setLoading] = useState(true);
  const [entities, setEntities] = useState<LegalEntity[]>([]);
  const [period, setPeriod] = useState<TreasuryPeriod>(() => treasuryPeriodForPreset('month'));
  const [scopeMode, setScopeMode] = useState<ScopeMode>('all');
  const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>(null);
  const [selectedBranchId, setSelectedBranchId] = useState<string | null>(null);
  const [tab, setTab] = useState<ExpenseTab>('all');
  const [search, setSearch] = useState('');
  const [rows, setRows] = useState<ExpenseRow[]>([]);
  const [summary, setSummary] = useState<Record<string, number>>({});
  const [pendingCount, setPendingCount] = useState(0);
  const [detailRow, setDetailRow] = useState<ExpenseRow | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const res = await manufacturingApi.listLegalEntities();
        const data = unwrapData<{ entities?: LegalEntity[]; legalEntities?: LegalEntity[] }>(res.data);
        const list = data.entities ?? data.legalEntities ?? [];
        setEntities(list);
        if (list.length) {
          setSelectedCompanyId((prev) => prev ?? list[0].id);
        }
      } catch {
        setEntities([]);
      }
    })();
  }, []);

  useEffect(() => {
    if (branches.length) {
      setSelectedBranchId((prev) => prev ?? branches[0].id);
    }
  }, [branches]);

  const scope: ScopeFilter = useMemo(() => {
    if (scopeMode === 'factory') return { kind: 'factory' };
    if (scopeMode === 'company' && selectedCompanyId) {
      const e = entities.find((x) => x.id === selectedCompanyId);
      return { kind: 'entity', legalEntityId: selectedCompanyId, label: e?.legalName ?? 'Company' };
    }
    if (scopeMode === 'branch' && selectedBranchId) {
      const b = branches.find((x) => x.id === selectedBranchId);
      return { kind: 'branch', retailBranchId: selectedBranchId, label: b?.name ?? 'Branch' };
    }
    return { kind: 'all' };
  }, [scopeMode, selectedCompanyId, selectedBranchId, entities, branches]);

  const scopeLabel = useMemo(() => {
    if (scope.kind === 'factory') return 'Factory / HQ';
    if (scope.kind === 'entity') return scope.label;
    if (scope.kind === 'branch') {
      const b = branches.find((x) => x.id === scope.retailBranchId);
      return b?.code ? `${b.name} · ${b.code}` : scope.label;
    }
    return 'All companies & branches';
  }, [scope, branches]);

  const companyOptions: OwnerExpenseScopeOption[] = useMemo(
    () =>
      entities.map((e) => ({
        id: e.id,
        label: e.legalName,
        subtitle: e.isPrimary ? 'Primary company' : 'Child company',
      })),
    [entities],
  );

  const branchOptions: OwnerExpenseScopeOption[] = useMemo(
    () =>
      branches.map((b) => ({
        id: b.id,
        label: b.name,
        subtitle: b.code || b.city || undefined,
      })),
    [branches],
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params: {
        from: string;
        to: string;
        retailBranchId?: string;
        legalEntityId?: string;
      } = { from: period.from, to: period.to };
      if (scope.kind === 'branch') params.retailBranchId = scope.retailBranchId;
      if (scope.kind === 'entity') params.legalEntityId = scope.legalEntityId;

      const res = await manufacturingApi.listExpenses(params);
      const data = unwrapData<{
        expenses?: Array<Record<string, unknown>>;
        summary?: Record<string, number>;
        pendingCount?: number;
      }>(res.data);

      let list = (data.expenses ?? []).map(mapExpenseRow);
      if (scope.kind === 'factory') {
        list = list.filter((r) => !r.retailBranchId);
      }

      setRows(list);
      setSummary(data.summary ?? {});
      setPendingCount(Number(data.pendingCount ?? 0));
    } catch {
      setRows([]);
      setSummary({});
      setPendingCount(0);
    } finally {
      setLoading(false);
    }
  }, [period.from, period.to, scope]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows
      .filter((r) => statusForTab(tab, r.approvalStatus))
      .filter((r) => {
        if (!q) return true;
        return (
          r.categoryLabel.toLowerCase().includes(q) ||
          (r.vendorName?.toLowerCase().includes(q) ?? false) ||
          (r.description?.toLowerCase().includes(q) ?? false) ||
          (r.expenseNo?.toLowerCase().includes(q) ?? false) ||
          (r.branchName?.toLowerCase().includes(q) ?? false)
        );
      })
      .sort((a, b) => b.expenseDate.localeCompare(a.expenseDate));
  }, [rows, tab, search]);

  const totals = useMemo(() => {
    const approved = filtered.filter((r) => r.approvalStatus === 'APPROVED');
    const pending = filtered.filter((r) => r.approvalStatus === 'PENDING_APPROVAL' || r.approvalStatus === 'PENDING');
    return {
      approvedSum: approved.reduce((s, r) => s + r.amount, 0),
      pendingSum: pending.reduce((s, r) => s + r.amount, 0),
      count: filtered.length,
      pendingN: pending.length,
    };
  }, [filtered]);

  const categoryBreakdown = useMemo(() => {
    return Object.entries(summary)
      .filter(([k]) => k !== 'total')
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([key, amount]) => ({
        key,
        label: key.replace(/_/g, ' '),
        amount: Number(amount),
      }));
  }, [summary]);

  const sections = useMemo(() => {
    const byDate = new Map<string, ExpenseRow[]>();
    for (const row of filtered) {
      const key = row.expenseDate.slice(0, 10);
      const prev = byDate.get(key) ?? [];
      prev.push(row);
      byDate.set(key, prev);
    }
    return [...byDate.entries()]
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([date, data]) => ({ title: formatSectionDate(date), data }));
  }, [filtered]);

  if (loading && !rows.length) {
    return <LoadingState message="Loading expense report…" />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <ManagerDashboardScroll
        topInset={0}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} />}
      >
        <OwnerExpenseReportHeader
          period={period}
          onPeriodChange={setPeriod}
          scopeMode={scopeMode}
          onScopeModeChange={setScopeMode}
          scopeLabel={scopeLabel}
          companyOptions={companyOptions}
          branchOptions={branchOptions}
          selectedCompanyId={selectedCompanyId}
          selectedBranchId={selectedBranchId}
          onSelectCompany={setSelectedCompanyId}
          onSelectBranch={setSelectedBranchId}
          approvedTotal={totals.approvedSum}
          pendingTotal={totals.pendingSum}
          entryCount={totals.count}
          signOffCount={pendingCount || totals.pendingN}
          categoryBreakdown={categoryBreakdown}
          statusTab={tab}
          onStatusTabChange={setTab}
          search={search}
          onSearchChange={setSearch}
        />

        <View style={{ paddingHorizontal: spacing.lg }}>
          <Text style={{ fontSize: 13, fontWeight: '800', color: TRADE_DESK.text, marginBottom: spacing.sm }}>
            By date · {filtered.length} expense{filtered.length === 1 ? '' : 's'}
          </Text>

          {sections.length === 0 ? (
            <Text style={{ textAlign: 'center', color: TRADE_DESK.muted, paddingVertical: spacing.xl }}>
              No expenses for this filter.
            </Text>
          ) : (
            sections.map((section) => (
              <View key={section.title} style={{ marginBottom: spacing.md }}>
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '800',
                    color: TRADE_DESK.forestMuted,
                    marginBottom: spacing.sm,
                    textTransform: 'uppercase',
                    letterSpacing: 0.4,
                  }}
                >
                  {section.title}
                </Text>
                {section.data.map((row) => (
                  <ExpenseListCard key={row.id} row={row} onPress={() => setDetailRow(row)} />
                ))}
              </View>
            ))
          )}
        </View>
      </ManagerDashboardScroll>

      <ExpenseDetailSheet
        visible={Boolean(detailRow)}
        row={detailRow}
        onClose={() => setDetailRow(null)}
        canApprove={false}
        onUpdated={() => void load()}
      />
    </View>
  );
}
