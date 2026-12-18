import React, { useCallback, useState } from 'react';
import { RouteProp, useFocusEffect, useRoute } from '@react-navigation/native';
import { Button, Chip, Divider, List, Snackbar, Text } from 'react-native-paper';
import { cafeApi } from '../../../lib/api';
import { formatInr } from '../../../lib/format';
import { unwrapData } from '../../../lib/unwrap';
import { AppScreen, RefreshControl } from '../../../components/ui/AppScreen';
import { LoadingState } from '../../../components/ui';
import { CafeStackParamList } from '../../../navigation/types';

type Route = RouteProp<CafeStackParamList, 'CafePayrollRunDetail'>;

export function CafePayrollRunDetailScreen() {
  const route = useRoute<Route>();
  const runId = route.params.runId;
  const [loading, setLoading] = useState(true);
  const [run, setRun] = useState<{
    status: string;
    totalNet: number;
    periodFrom: string;
    periodTo: string;
    lines: Array<{ name: string; role: string; daysPresent: number; netPay: number }>;
  } | null>(null);
  const [acting, setActing] = useState(false);
  const [snack, setSnack] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await cafeApi.getPayrollRun(runId);
      const data = unwrapData<{ run?: Record<string, unknown> }>(res.data);
      const r = data.run;
      if (!r) {
        setRun(null);
        return;
      }
      setRun({
        status: String(r.status),
        totalNet: Number(r.totalNet ?? 0),
        periodFrom: String(r.periodFrom ?? '').slice(0, 10),
        periodTo: String(r.periodTo ?? '').slice(0, 10),
        lines: ((r.lines as Array<Record<string, unknown>>) ?? []).map((l) => ({
          name: String((l.staff as { name?: string })?.name ?? '—'),
          role: String((l.staff as { role?: string })?.role ?? ''),
          daysPresent: Number(l.daysPresent ?? 0),
          netPay: Number(l.netPay ?? 0),
        })),
      });
    } finally {
      setLoading(false);
    }
  }, [runId]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function approve() {
    setActing(true);
    try {
      await cafeApi.approvePayrollRun(runId);
      await load();
      setSnack('Approved');
    } catch {
      setSnack('Approve failed');
    } finally {
      setActing(false);
    }
  }

  async function markPaid() {
    setActing(true);
    try {
      await cafeApi.markPayrollRunPaid(runId);
      await load();
      setSnack('Marked paid');
    } catch {
      setSnack('Could not mark paid');
    } finally {
      setActing(false);
    }
  }

  if (loading && !run) return <LoadingState />;
  if (!run) return <AppScreen><Text>Payroll run not found</Text></AppScreen>;

  return (
    <AppScreen scroll refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} />}>
      <Text variant="headlineSmall" style={{ fontWeight: '800' }}>{run.periodFrom} → {run.periodTo}</Text>
      <Chip style={{ alignSelf: 'flex-start', marginVertical: 8 }}>{run.status}</Chip>
      <Text variant="titleLarge" style={{ fontWeight: '800', marginBottom: 16 }}>{formatInr(run.totalNet)}</Text>
      {run.status === 'DRAFT' ? (
        <Button mode="contained" loading={acting} onPress={() => void approve()} style={{ marginBottom: 12 }}>
          Approve run
        </Button>
      ) : null}
      {run.status === 'APPROVED' ? (
        <Button mode="contained" loading={acting} onPress={() => void markPaid()} style={{ marginBottom: 12 }}>
          Mark as paid
        </Button>
      ) : null}
      <Text variant="titleMedium" style={{ fontWeight: '800', marginBottom: 8 }}>Lines</Text>
      {run.lines.map((l, i) => (
        <React.Fragment key={`${l.name}-${i}`}>
          {i > 0 ? <Divider /> : null}
          <List.Item title={l.name} description={`${l.role} · ${l.daysPresent} days`} right={() => <Text>{formatInr(l.netPay)}</Text>} />
        </React.Fragment>
      ))}
      <Snackbar visible={!!snack} onDismiss={() => setSnack(null)} duration={2500}>{snack}</Snackbar>
    </AppScreen>
  );
}
