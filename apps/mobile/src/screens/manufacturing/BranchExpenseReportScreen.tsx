import React, { useCallback, useState } from 'react';
import { RefreshControl } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { manufacturingApi } from '../../lib/api';
import { useBranch } from '../../lib/branch-context';
import { formatInr } from '../../lib/format';
import { unwrapData } from '../../lib/unwrap';
import {
  TreasuryPeriodPicker,
  treasuryPeriodForPreset,
  type TreasuryPeriod,
} from '../../components/manufacturing/treasury-period-picker';
import { HeroCard, MfgHeader } from '../../components/mfg-ui';
import { EmptyState, LoadingState, Screen, StatGrid } from '../../components/ui';
import { useTheme } from '../../theme/ThemeContext';

export function BranchExpenseReportScreen() {
  const { branch } = useBranch();
  const t = useTheme();
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState<TreasuryPeriod>(() => treasuryPeriodForPreset('month'));
  const [summary, setSummary] = useState<Record<string, number>>({});

  const load = useCallback(async () => {
    if (!branch) return;
    setLoading(true);
    try {
      const res = await manufacturingApi.branchExpenses(branch.id, { from: period.from, to: period.to });
      const data = unwrapData<{ summary?: Record<string, number>; expenses?: unknown[] }>(res.data);
      setSummary(data.summary ?? {});
    } catch {
      setSummary({});
    } finally {
      setLoading(false);
    }
  }, [branch, period.from, period.to]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  if (loading) return <LoadingState />;

  return (
    <Screen scroll refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}>
      <TreasuryPeriodPicker period={period} onChange={setPeriod} allowCustom />
      <HeroCard label="Approved expenses" value={formatInr(Number(summary.approvedTotal ?? 0))} />
      <StatGrid
        items={[
          { label: 'Approved', value: String(summary.approvedCount ?? 0) },
          { label: 'Pending', value: formatInr(Number(summary.pendingTotal ?? 0)) },
        ]}
      />
      <MfgHeader title="Expense summary" subtitle={`${period.from} → ${period.to}`} />
      <EmptyState message="Detailed category breakdown — coming in next sprint" />
    </Screen>
  );
}
