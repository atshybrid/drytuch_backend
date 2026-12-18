import React, { useCallback, useState } from 'react';
import { RefreshControl, Text } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { workspaceApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import { EmptyState, ListRow, LoadingState, Screen, SectionTitle } from '../../components/ui';
import { useTheme } from '../../theme/ThemeContext';

export function WorkspaceUnitsScreen() {
  const t = useTheme();
  const [loading, setLoading] = useState(true);
  const [units, setUnits] = useState<Array<{ id: string; title: string; sub: string }>>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await workspaceApi.units();
      const data = unwrapData<{ units?: Array<Record<string, unknown>> }>(res.data);
      setUnits(
        (data.units ?? []).map((u, i) => ({
          id: String(u.id ?? i),
          title: String(u.unitNo ?? 'Unit'),
          sub: `${String(u.unitType ?? '')} · ${Number(u.areaSft ?? 0)} SFT · ${String(u.status ?? '')}`,
        })),
      );
    } catch {
      setUnits([]);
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
      <Text style={{ fontSize: 22, fontWeight: '700', color: t.text, marginBottom: 12 }}>Units</Text>
      <SectionTitle>Office spaces</SectionTitle>
      {units.length === 0 ? (
        <EmptyState message="No units — add units in web admin" />
      ) : (
        units.map((u) => <ListRow key={u.id} title={u.title} subtitle={u.sub} />)
      )}
    </Screen>
  );
}
