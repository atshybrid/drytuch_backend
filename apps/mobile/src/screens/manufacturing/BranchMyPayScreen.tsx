import React, { useCallback, useState } from 'react';
import { Alert, Pressable, RefreshControl, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import * as Sharing from 'expo-sharing';
import { HrmScreenHeader } from '../../components/branch-hrm-ui';
import { TRADE_DESK, tradeDeskScreenStyle } from '../../theme/mfg-tokens';
import { manufacturingApi } from '../../lib/api';
import { useBranch } from '../../lib/branch-context';
import { formatInr, monthStart, todayIso } from '../../lib/format';
import { buildMobilePayslipHtml } from '../../lib/mfg-payslip-html';
import { unwrapData } from '../../lib/unwrap';
import { EmptyState, LoadingState, Screen } from '../../components/ui';
import { spacing } from '../../theme/design-tokens';

type PayslipRow = {
  lineId: string;
  periodFrom: string;
  periodTo: string;
  status: string;
  netPay: number;
  branchIncentive?: number;
};

export function BranchMyPayScreen() {
  const { branch } = useBranch();
  const navigation = useNavigation();
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<Record<string, number>>({});
  const [payroll, setPayroll] = useState<Record<string, unknown> | null>(null);
  const [incentive, setIncentive] = useState<Record<string, unknown> | null>(null);
  const [payslips, setPayslips] = useState<PayslipRow[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [compRes, slipRes] = await Promise.all([
        manufacturingApi.hrmMyCompensation(monthStart(), todayIso(), branch?.id),
        manufacturingApi.hrmMyPayslips(),
      ]);
      const data = unwrapData<{
        summary?: Record<string, number>;
        payroll?: Record<string, unknown>;
        incentive?: Record<string, unknown> | null;
      }>(compRes.data);
      setSummary(data.summary ?? {});
      setPayroll(data.payroll ?? null);
      setIncentive(data.incentive ?? null);
      const slips = unwrapData<{ payslips?: PayslipRow[] }>(slipRes.data).payslips ?? [];
      setPayslips(slips);
    } catch {
      setSummary({});
      setPayroll(null);
      setIncentive(null);
      setPayslips([]);
    } finally {
      setLoading(false);
    }
  }, [branch?.id]);

  const downloadPayslip = async (lineId: string) => {
    try {
      const res = await manufacturingApi.hrmMyPayslip(lineId);
      const payload = unwrapData<{ run?: Record<string, unknown>; line?: Record<string, unknown> }>(res.data);
      if (!payload.run || !payload.line) {
        Alert.alert('Payslip', 'Not available yet — HR must approve payroll first.');
        return;
      }
      const Print = await import('expo-print');
      const html = buildMobilePayslipHtml(
        branch?.name ?? 'Company',
        {
          periodFrom: String(payload.run.periodFrom),
          periodTo: String(payload.run.periodTo),
          status: String(payload.run.status),
        },
        payload.line,
      );
      const { uri } = await Print.printToFileAsync({ html });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: 'Payslip' });
      } else {
        Alert.alert('Saved', `Payslip file: ${uri}`);
      }
    } catch (e) {
      Alert.alert('Download failed', e instanceof Error ? e.message : 'Try again');
    }
  };

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  if (loading) return <LoadingState message="Loading pay…" />;

  const pr = payroll as Record<string, number> | null;

  return (
    <Screen
      scroll
      style={tradeDeskScreenStyle()}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
    >
      <HrmScreenHeader
        title="Salary & incentives"
        subtitle={`${branch?.name ?? 'Branch'} · month to date`}
        onBack={() => navigation.goBack()}
      />

      <View style={card}>
        <Text style={label}>Estimated net pay (preview)</Text>
        <Text style={value}>{formatInr(summary.netPay ?? 0)}</Text>
        <Text style={sub}>
          Basic {formatInr(Number(pr?.salaryBasic ?? pr?.baseAmount ?? summary.baseAmount ?? 0))}
          {pr?.salaryHra ? ` · HRA ${formatInr(Number(pr.salaryHra))}` : ''}
          {pr?.salaryTa ? ` · TA ${formatInr(Number(pr.salaryTa))}` : ''}
          {pr?.salaryDa ? ` · DA ${formatInr(Number(pr.salaryDa))}` : ''}
        </Text>
        <Text style={sub}>
          Paid days {summary.daysPresent ?? 0}
          {summary.halfDays != null ? ` · Half ${summary.halfDays}` : ''}
          · Deductions {formatInr(summary.deductions ?? 0)}
          {pr?.tdsDeduction ? ` (incl. TDS ${formatInr(Number(pr.tdsDeduction))})` : ''}
        </Text>
      </View>

      {incentive ? (
        <View style={card}>
          <Text style={label}>Branch incentive ({String(incentive.periodMonth ?? '')})</Text>
          <Text style={value}>{formatInr(Number(incentive.netIncentive ?? 0))}</Text>
          <Text style={sub}>
            Role {String(incentive.staffRole ?? '')} · Sales {formatInr(Number(incentive.salesIncentive ?? 0))} · Items{' '}
            {formatInr(Number(incentive.itemIncentive ?? 0))} · {String(incentive.status ?? '')}
          </Text>
        </View>
      ) : (
        <EmptyState message="No branch incentive run yet" />
      )}

      <Text style={sectionTitle}>Approved payslips</Text>
      {payslips.length ? (
        payslips.map((p) => (
          <Pressable key={p.lineId} style={card} onPress={() => void downloadPayslip(p.lineId)}>
            <Text style={label}>
              {String(p.periodFrom).slice(0, 10)} – {String(p.periodTo).slice(0, 10)}
            </Text>
            <Text style={value}>{formatInr(p.netPay)}</Text>
            <Text style={sub}>
              {p.status} · Tap to download PDF
              {p.branchIncentive ? ` · Incentive ${formatInr(p.branchIncentive)}` : ''}
            </Text>
          </Pressable>
        ))
      ) : (
        <Text style={sub}>No approved payslips yet. After HR approves payroll, they appear here.</Text>
      )}

      <Text style={{ fontSize: 11, color: TRADE_DESK.muted, marginTop: spacing.md, paddingHorizontal: 4 }}>
        Branch incentives may be paid separately if enabled on your employee profile. Final amounts are on the approved payslip.
      </Text>
    </Screen>
  );
}

const card = {
  backgroundColor: TRADE_DESK.card,
  borderRadius: 16,
  borderWidth: 1,
  borderColor: TRADE_DESK.border,
  padding: spacing.lg,
  marginBottom: spacing.md,
} as const;
const label = { fontSize: 12, color: TRADE_DESK.muted, fontWeight: '700' } as const;
const value = { fontSize: 26, fontWeight: '800', color: TRADE_DESK.text, marginTop: 4 } as const;
const sub = { fontSize: 12, color: TRADE_DESK.muted, marginTop: 6 } as const;
const sectionTitle = { fontSize: 14, fontWeight: '800', color: TRADE_DESK.text, marginBottom: spacing.sm } as const;
