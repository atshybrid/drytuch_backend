import React, { useCallback, useState } from 'react';
import { RefreshControl, Text } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { salonApi } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { unwrapData } from '../../lib/unwrap';
import {
  Card,
  EmptyState,
  ListRow,
  LoadingState,
  Screen,
  SectionTitle,
  StatGrid,
} from '../../components/ui';
import { useTheme } from '../../theme/ThemeContext';

function inr(n: number) {
  return `₹${Math.round(n).toLocaleString('en-IN')}`;
}

export function SalonHomeScreen() {
  const { user } = useAuth();
  const t = useTheme();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<Array<{ label: string; value: string }>>([]);
  const [board, setBoard] = useState<Array<{ id: string; title: string; sub: string; time: string }>>(
    [],
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await salonApi.dashboard();
      const data = unwrapData<{
        stats?: Record<string, number>;
        todayBoard?: Array<Record<string, unknown>>;
      }>(res.data);
      const s = data.stats ?? {};
      setStats([
        { label: 'Today', value: String(s.todayAppointments ?? 0) },
        { label: 'Revenue', value: inr(Number(s.todayRevenue ?? 0)) },
        { label: 'Clients', value: String(s.clients ?? 0) },
        { label: 'Month', value: inr(Number(s.monthRevenue ?? 0)) },
      ]);
      setBoard(
        (data.todayBoard ?? []).slice(0, 8).map((a, i) => ({
          id: String(a.id ?? i),
          title: String((a.client as { name?: string })?.name ?? 'Client'),
          sub: String((a.service as { name?: string })?.name ?? 'Service'),
          time: new Date(String(a.startAt)).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          }),
        })),
      );
    } catch {
      setStats([]);
      setBoard([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (loading) return <LoadingState />;

  return (
    <Screen scroll refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}>
      <Text style={{ fontSize: 26, fontWeight: '800', color: t.text }}>
        {user?.tenant?.businessName ?? 'Salon desk'}
      </Text>
      <Text style={{ color: t.muted, marginBottom: 16 }}>Front desk</Text>
      <StatGrid items={stats} />
      <SectionTitle>Today&apos;s board</SectionTitle>
      <Card>
        {board.length === 0 ? (
          <EmptyState message="No appointments today" />
        ) : (
          board.map((a) => (
            <ListRow key={a.id} title={a.title} subtitle={a.sub} right={a.time} />
          ))
        )}
      </Card>
    </Screen>
  );
}
