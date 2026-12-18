import React, { useCallback, useState } from 'react';
import { RefreshControl, Text } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { workspaceApi } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { unwrapData } from '../../lib/unwrap';
import {
  Card,
  EmptyState,
  LoadingState,
  Screen,
  SectionTitle,
  StatGrid,
} from '../../components/ui';
import { useTheme } from '../../theme/ThemeContext';

function inr(n: number) {
  return `₹${Math.round(n).toLocaleString('en-IN')}`;
}

export function WorkspaceHomeScreen() {
  const { user } = useAuth();
  const t = useTheme();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<Array<{ label: string; value: string }>>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await workspaceApi.dashboard();
      const data = unwrapData<{ stats?: Record<string, number> }>(res.data);
      const s = data.stats ?? {};
      setStats([
        { label: 'Units', value: String(s.units ?? 0) },
        { label: 'Vacant', value: String(s.vacantUnits ?? 0) },
        { label: 'Leases', value: String(s.activeLeases ?? 0) },
        { label: 'Pending', value: inr(Number(s.pendingCollection ?? 0)) },
      ]);
    } catch {
      setStats([]);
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
        {user?.tenant?.businessName ?? 'Workspace'}
      </Text>
      <Text style={{ color: t.muted, marginBottom: 16 }}>Property desk</Text>
      <StatGrid items={stats} />
      <SectionTitle>Overview</SectionTitle>
      <Card>
        <Text style={{ color: t.muted, fontSize: 14 }}>
          Manage units, leases, and GST rent billing from the tabs below.
        </Text>
      </Card>
      {stats.every((s) => s.value === '0' || s.value === '₹0') ? (
        <EmptyState message="No data yet — provision workspace or add units in web admin" />
      ) : null}
    </Screen>
  );
}
