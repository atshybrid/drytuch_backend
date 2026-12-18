import React, { useCallback, useState } from 'react';
import { RefreshControl, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { HrmScreenHeader } from '../../components/branch-hrm-ui';
import { TRADE_DESK, tradeDeskScreenStyle } from '../../components/branch-trade-dashboard-ui';
import { manufacturingApi } from '../../lib/api';
import { useBranch } from '../../lib/branch-context';
import { formatInr, todayIso } from '../../lib/format';
import { unwrapData } from '../../lib/unwrap';
import { EmptyState, LoadingState, Screen } from '../../components/ui';

function monthRange(): { from: string; to: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const from = `${y}-${String(m + 1).padStart(2, '0')}-01`;
  const to = todayIso();
  return { from, to };
}

type PayrollLine = {
  employeeId: string;
  employeeName?: string;
  employeeCode?: string;
  daysPresent?: number;
  netPay?: number;
  baseAmount?: number;
  incentives?: number;
  deductions?: number;
};

export function BranchEmployeePayrollScreen() {
  const { branch } = useBranch();
  const navigation = useNavigation();
  const [loading, setLoading] = useState(true);
  const [lines, setLines] = useState<PayrollLine[]>([]);
  const [totals, setTotals] = useState({ net: 0, gross: 0 });
  const range = monthRange();

  const load = useCallback(async () => {
    if (!branch) return;
    setLoading(true);
    try {
      const res = await manufacturingApi.branchPayrollSummary(branch.id, range.from, range.to);
      const data = unwrapData<{
        lines?: Array<Record<string, unknown>>;
        totalNet?: number;
        totalGross?: number;
      }>(res.data);
      const mapped = (data.lines ?? []).map((l) => ({
        employeeId: String(l.employeeId ?? ''),
        employeeName: String(l.fullName ?? (l as { employeeName?: string }).employeeName ?? 'Employee'),
        employeeCode: String((l as { employeeCode?: string }).employeeCode ?? '—'),
        daysPresent: Number(l.daysPresent ?? 0),
        netPay: Number(l.netPay ?? 0),
        baseAmount: Number(l.baseAmount ?? 0),
        incentives: Number(l.incentives ?? 0),
        deductions: Number(l.deductions ?? 0),
      }));
      setLines(mapped);
      setTotals({ net: Number(data.totalNet ?? 0), gross: Number(data.totalGross ?? 0) });
    } catch {
      setLines([]);
    } finally {
      setLoading(false);
    }
  }, [branch, range.from, range.to]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  if (loading && !lines.length) return <LoadingState message="Payroll…" />;

  return (
    <Screen
      scroll
      style={tradeDeskScreenStyle()}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
    >
      <HrmScreenHeader
        title="Payroll & attendance"
        subtitle={`${branch?.name} · ${range.from} → ${range.to}`}
        onBack={() => navigation.goBack()}
      />

      <View style={summaryStyle.card}>
        <Text style={summaryStyle.label}>Branch net (MTD)</Text>
        <Text style={summaryStyle.value}>{formatInr(totals.net)}</Text>
        <Text style={summaryStyle.sub}>Gross {formatInr(totals.gross)}</Text>
      </View>

      {!lines.length ? (
        <EmptyState message="No payroll lines for this period yet" />
      ) : (
        lines.map((l) => (
          <View key={l.employeeId} style={summaryStyle.row}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '800', color: TRADE_DESK.text }}>{l.employeeName}</Text>
              <Text style={{ fontSize: 11, color: TRADE_DESK.muted }}>
                {l.employeeCode} · {l.daysPresent ?? 0} days present
              </Text>
            </View>
            <Text style={{ fontWeight: '800', color: TRADE_DESK.forest }}>{formatInr(l.netPay ?? 0)}</Text>
          </View>
        ))
      )}
    </Screen>
  );
}

const summaryStyle = {
  card: {
    backgroundColor: TRADE_DESK.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    padding: 16,
    marginBottom: 16,
  } as const,
  label: { fontSize: 12, color: TRADE_DESK.muted, fontWeight: '700' } as const,
  value: { fontSize: 28, fontWeight: '800', color: TRADE_DESK.text, marginTop: 4 } as const,
  sub: { fontSize: 12, color: TRADE_DESK.muted, marginTop: 4 } as const,
  row: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 12,
    backgroundColor: TRADE_DESK.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    padding: 14,
    marginBottom: 8,
  },
};
