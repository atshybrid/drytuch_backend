import React, { useCallback, useState } from 'react';
import { RefreshControl } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { salonApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import { Card, EmptyState, ListRow, LoadingState, Screen, SectionTitle } from '../../components/ui';

export function SalonCalendarScreen() {
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<Array<{ id: string; title: string; sub: string; status: string }>>(
    [],
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await salonApi.appointments();
      const data = unwrapData<{ appointments?: Array<Record<string, unknown>> }>(res.data);
      setRows(
        (data.appointments ?? []).map((a, i) => ({
          id: String(a.id ?? i),
          title: String((a.client as { name?: string })?.name ?? 'Client'),
          sub: String((a.service as { name?: string })?.name ?? ''),
          status: String(a.status ?? ''),
        })),
      );
    } catch {
      setRows([]);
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
      <SectionTitle>Calendar</SectionTitle>
      <Card>
        {rows.length === 0 ? (
          <EmptyState message="No bookings — use web desk to add walk-ins" />
        ) : (
          rows.map((r) => (
            <ListRow key={r.id} title={r.title} subtitle={r.sub} right={r.status} />
          ))
        )}
      </Card>
    </Screen>
  );
}
