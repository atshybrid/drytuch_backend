import React, { useCallback, useState } from 'react';
import { RefreshControl, Text } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { workspaceApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import { EmptyState, ListRow, LoadingState, Screen, SectionTitle } from '../../components/ui';
import { useTheme } from '../../theme/ThemeContext';

export function WorkspaceLeasesScreen() {
  const t = useTheme();
  const [loading, setLoading] = useState(true);
  const [leases, setLeases] = useState<Array<{ id: string; title: string; sub: string }>>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await workspaceApi.leases('ACTIVE');
      const data = unwrapData<{ leases?: Array<Record<string, unknown>> }>(res.data);
      setLeases(
        (data.leases ?? []).map((l, i) => ({
          id: String(l.id ?? i),
          title: String(l.leaseNo ?? 'Lease'),
          sub: `${String((l.lessee as { name?: string })?.name ?? 'Lessee')} · ${String(l.status ?? '')}`,
        })),
      );
    } catch {
      setLeases([]);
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
      <Text style={{ fontSize: 22, fontWeight: '700', color: t.text, marginBottom: 12 }}>Leases</Text>
      <SectionTitle>Active agreements</SectionTitle>
      {leases.length === 0 ? (
        <EmptyState message="No active leases — create leases in web admin" />
      ) : (
        leases.map((l) => <ListRow key={l.id} title={l.title} subtitle={l.sub} />)
      )}
    </Screen>
  );
}
