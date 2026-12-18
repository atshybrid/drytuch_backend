import React, { useCallback, useState } from 'react';
import { RefreshControl, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { manufacturingApi } from '../../lib/api';
import { useBranch } from '../../lib/branch-context';
import { formatInr } from '../../lib/format';
import { unwrapData } from '../../lib/unwrap';
import { MfgHeader } from '../../components/mfg-ui';
import { EmptyState, LoadingState, Screen, StatGrid } from '../../components/ui';
import { useTheme } from '../../theme/ThemeContext';
import { spacing } from '../../theme/design-tokens';
import { TRADE_DESK } from '../../theme/mfg-tokens';

export function BranchSalesAnalyticsScreen() {
  const { branch } = useBranch();
  const t = useTheme();
  const [loading, setLoading] = useState(true);
  const [trend, setTrend] = useState<Array<{ month: string; sales: number; bills: number; cashSales: number }>>([]);
  const [summary, setSummary] = useState<Record<string, number>>({});

  const load = useCallback(async () => {
    if (!branch?.id) return;
    setLoading(true);
    try {
      const res = await manufacturingApi.retailBranchAnalytics(branch.id);
      const data = unwrapData<{
        monthlyTrend?: Array<{ month: string; sales: number; bills: number; cashSales: number }>;
        summary?: Record<string, number>;
      }>(res.data);
      setTrend(data.monthlyTrend ?? []);
      setSummary(data.summary ?? {});
    } catch {
      setTrend([]);
      setSummary({});
    } finally {
      setLoading(false);
    }
  }, [branch?.id]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  if (loading && !trend.length) return <LoadingState />;

  const maxSales = Math.max(...trend.map((m) => m.sales), 1);

  return (
    <Screen scroll refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}>
      <MfgHeader title="Sales analytics" subtitle={branch?.name ?? '6 month trend'} />
      <StatGrid
        items={[
          { label: 'This month', value: formatInr(summary.currentMonthSales ?? 0) },
          { label: 'MoM growth', value: `${summary.monthOverMonthGrowthPct ?? 0}%` },
          { label: 'Last 30 days', value: formatInr(summary.salesLast30Days ?? 0) },
          { label: 'Bills (30d)', value: String(summary.billsLast30Days ?? 0) },
        ]}
      />
      {!trend.length ? (
        <EmptyState message="No sales data yet" />
      ) : (
        <View style={{ paddingHorizontal: spacing.lg }}>
          {trend.map((m) => (
            <View
              key={m.month}
              style={{
                marginBottom: spacing.sm,
                padding: spacing.md,
                borderRadius: 14,
                backgroundColor: TRADE_DESK.card,
                borderWidth: 1,
                borderColor: TRADE_DESK.border,
              }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
                <Text style={{ fontWeight: '700', color: t.text }}>{m.month}</Text>
                <Text style={{ fontWeight: '800', color: t.primary }}>{formatInr(m.sales)}</Text>
              </View>
              <View
                style={{
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: `${t.primary}14`,
                  overflow: 'hidden',
                }}
              >
                <View
                  style={{
                    height: 8,
                    width: `${Math.max(4, (m.sales / maxSales) * 100)}%`,
                    backgroundColor: t.primary,
                    borderRadius: 4,
                  }}
                />
              </View>
              <Text style={{ color: t.muted, fontSize: 12, marginTop: 6 }}>
                {m.bills} bills · Cash {formatInr(m.cashSales)}
              </Text>
            </View>
          ))}
        </View>
      )}
    </Screen>
  );
}
