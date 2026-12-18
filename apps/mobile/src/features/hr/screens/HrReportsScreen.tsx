import React, { useCallback, useState } from 'react';
import { RefreshControl, ScrollView } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Card, KV, PageHeader, StatTiles } from '../ui';
import { inr } from '../hrRules';
import { hrEmployeesListQuery } from '../hr-employee-query';
import { manufacturingApi } from '../../../lib/api';
import { unwrapData } from '../../../lib/unwrap';
import { monthStart, todayIso } from '../../../lib/format';
import { HrShell, useHrStackScrollPadding } from '../HrShell';

export function HrReportsScreen() {
  const scrollPad = useHrStackScrollPadding();
  const navigation = useNavigation();
  const [loading, setLoading] = useState(true);
  const [preview, setPreview] = useState<Record<string, unknown> | null>(null);
  const [headcount, setHeadcount] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const from = monthStart();
      const to = todayIso();
      const [prevRes, empRes] = await Promise.all([
        manufacturingApi.hrmPayrollPreview(from, to),
        manufacturingApi.hrmEmployees(hrEmployeesListQuery({ activeOnly: true }) as Record<string, unknown>),
      ]);
      setPreview(unwrapData(prevRes.data) as Record<string, unknown>);
      const emps = unwrapData<{ employees?: unknown[] }>(empRes.data)?.employees ?? [];
      setHeadcount(emps.length);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const net = Number(preview?.totalNet ?? preview?.netPay ?? 0);
  const gross = Number(preview?.totalGross ?? preview?.grossPay ?? 0);

  return (
    <HrShell>
      <ScrollView
        contentContainerStyle={{ padding: 16, ...scrollPad }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
      >
        <PageHeader title="HR reports" sub="Read-only · this month" onBack={() => navigation.goBack()} />
        <StatTiles
          items={[
            { label: 'Active headcount', value: headcount },
            { label: 'Payroll preview gross', value: inr(gross) },
            { label: 'Payroll preview net', value: inr(net) },
          ]}
        />
        <Card>
          <KV k="Period" v={`${monthStart()} → ${todayIso()}`} />
          <KV k="Source" v="hrm/payroll/preview + employees" />
        </Card>
      </ScrollView>
    </HrShell>
  );
}
