import React, { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Button, Card, Divider, List, Text } from 'react-native-paper';
import { cafeApi } from '../../../lib/api';
import { formatInr } from '../../../lib/format';
import { monthRangeIst } from '../../../lib/cafe-date-ist';
import { unwrapData } from '../../../lib/unwrap';
import { AppScreen, RefreshControl } from '../../../components/ui/AppScreen';
import { LoadingState } from '../../../components/ui';
import { CafeStackParamList } from '../../../navigation/types';

function statusColor(status: string) {
  if (status === 'PAID') return '#15803d';
  if (status === 'APPROVED') return '#1d4ed8';
  return '#a16207';
}

export function CafePayrollScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();
  const [loading, setLoading] = useState(true);
  const [previewTotal, setPreviewTotal] = useState(0);
  const [previewLines, setPreviewLines] = useState<Array<{ name: string; role: string; daysPresent: number; netPay: number }>>([]);
  const [runs, setRuns] = useState<Array<{ id: string; status: string; totalNet: number; periodFrom: string; periodTo: string }>>([]);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const { from, to } = monthRangeIst();
    try {
      const [prevRes, runsRes] = await Promise.all([cafeApi.payrollPreview(from, to), cafeApi.listPayrollRuns()]);
      const prev = unwrapData<{ totalNet?: number; lines?: Array<Record<string, unknown>> }>(prevRes.data);
      const runData = unwrapData<{ runs?: Array<Record<string, unknown>> }>(runsRes.data);
      setPreviewTotal(Number(prev.totalNet ?? 0));
      setPreviewLines(
        (prev.lines ?? []).map((l) => ({
          name: String(l.name ?? ''),
          role: String(l.role ?? ''),
          daysPresent: Number(l.daysPresent ?? 0),
          netPay: Number(l.netPay ?? 0),
        })),
      );
      setRuns(
        (runData.runs ?? []).map((r) => ({
          id: String(r.id),
          status: String(r.status),
          totalNet: Number(r.totalNet ?? 0),
          periodFrom: String(r.periodFrom ?? '').slice(0, 10),
          periodTo: String(r.periodTo ?? '').slice(0, 10),
        })),
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function createRun() {
    const { from, to } = monthRangeIst();
    setCreating(true);
    try {
      const res = await cafeApi.createPayrollRun({ from, to });
      const data = unwrapData<{ run?: { id: string } }>(res.data);
      await load();
      if (data.run?.id) navigation.navigate('CafePayrollRunDetail', { runId: data.run.id });
    } finally {
      setCreating(false);
    }
  }

  if (loading && !runs.length && previewLines.length === 0) return <LoadingState />;

  return (
    <AppScreen scroll refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} />}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
        <Text variant="titleMedium" style={{ fontWeight: '800' }}>This month preview</Text>
        <Text variant="titleMedium" style={{ fontWeight: '800' }}>{formatInr(previewTotal)}</Text>
      </View>
      <Card mode="outlined" style={{ marginBottom: 16 }}>
        {previewLines.length === 0 ? (
          <Card.Content><Text style={{ opacity: 0.6 }}>No payroll lines — mark attendance first.</Text></Card.Content>
        ) : (
          previewLines.slice(0, 6).map((l, i) => (
            <React.Fragment key={l.name}>
              {i > 0 ? <Divider /> : null}
              <List.Item title={l.name} description={`${l.role} · ${l.daysPresent} days`} right={() => <Text>{formatInr(l.netPay)}</Text>} />
            </React.Fragment>
          ))
        )}
      </Card>
      <Button mode="contained" loading={creating} onPress={() => void createRun()} style={{ marginBottom: 20 }}>
        Create payroll run (draft)
      </Button>
      <Text variant="titleMedium" style={{ fontWeight: '800', marginBottom: 8 }}>Payroll runs</Text>
      {runs.length === 0 ? (
        <Text style={{ opacity: 0.6 }}>No runs yet</Text>
      ) : (
        runs.map((r) => (
          <List.Item
            key={r.id}
            title={`${r.periodFrom} → ${r.periodTo}`}
            description={r.status}
            titleStyle={{ fontWeight: '700' }}
            descriptionStyle={{ color: statusColor(r.status) }}
            right={() => <Text variant="titleMedium">{formatInr(r.totalNet)}</Text>}
            onPress={() => navigation.navigate('CafePayrollRunDetail', { runId: r.id })}
          />
        ))
      )}
    </AppScreen>
  );
}
