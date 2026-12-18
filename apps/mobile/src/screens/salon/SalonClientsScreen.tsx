import React, { useCallback, useState } from 'react';
import { RefreshControl } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { salonApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import { Card, EmptyState, ListRow, LoadingState, Screen, SectionTitle } from '../../components/ui';

export function SalonClientsScreen() {
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<Array<{ id: string; name: string; mobile: string; spend: string }>>(
    [],
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await salonApi.clients();
      const data = unwrapData<{ clients?: Array<Record<string, unknown>> }>(res.data);
      setRows(
        (data.clients ?? []).map((c, i) => ({
          id: String(c.id ?? i),
          name: String(c.name ?? ''),
          mobile: String(c.mobile ?? ''),
          spend: `₹${Number(c.totalSpend ?? 0).toLocaleString('en-IN')}`,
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
      <SectionTitle>Customer CMS</SectionTitle>
      <Card>
        {rows.length === 0 ? (
          <EmptyState message="No clients" />
        ) : (
          rows.map((c) => (
            <ListRow key={c.id} title={c.name} subtitle={c.mobile} right={c.spend} />
          ))
        )}
      </Card>
    </Screen>
  );
}
