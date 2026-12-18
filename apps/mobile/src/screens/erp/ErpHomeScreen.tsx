import React, { useCallback, useState } from 'react';
import { RefreshControl, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { erpApi } from '../../lib/api';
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

export function ErpHomeScreen() {
  const { user } = useAuth();
  const t = useTheme();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [stats, setStats] = useState<Array<{ label: string; value: string }>>([]);
  const [movers, setMovers] = useState<Array<{ name: string; qty: string }>>([]);

  const load = useCallback(async () => {
    try {
      const [summaryRes, moversRes] = await Promise.all([
        erpApi.stockSummary(),
        erpApi.fastMovers(8),
      ]);
      const summary = unwrapData<Record<string, unknown>>(summaryRes.data);
      setStats([
        { label: 'SKUs', value: String(summary.totalSkus ?? '—') },
        { label: 'Stock qty', value: String(summary.totalQty ?? '—') },
        { label: 'Low stock', value: String(summary.lowStockCount ?? '—') },
        {
          label: 'Industry',
          value: user?.industry?.code?.slice(0, 8) ?? 'ERP',
        },
      ]);
      const raw = unwrapData<{ items?: unknown[] }>(moversRes.data);
      const list = (raw.items ?? raw ?? []) as Array<Record<string, unknown>>;
      setMovers(
        list.slice(0, 6).map((m) => ({
          name: String(m.productName ?? m.name ?? 'Item'),
          qty: String(m.totalQty ?? m.quantity ?? ''),
        })),
      );
    } catch {
      setStats([{ label: 'Status', value: 'Offline?' }]);
      setMovers([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.industry?.code]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      load();
    }, [load]),
  );

  if (loading) return <LoadingState />;

  return (
    <Screen scroll refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}>
      <Text style={{ fontSize: 26, fontWeight: '800', color: t.text }}>
        {user?.tenant?.businessName ?? user?.fullName}
      </Text>
      <Text style={{ color: t.muted, marginBottom: 16 }}>
        {user?.industry?.name ?? 'Field ERP'}
      </Text>
      <StatGrid items={stats} />
      <SectionTitle>Fast movers (30d)</SectionTitle>
      <Card>
        {movers.length === 0 ? (
          <EmptyState message="No sales data yet" />
        ) : (
          movers.map((m) => (
            <ListRow key={m.name} title={m.name} right={m.qty ? `${m.qty} sold` : undefined} />
          ))
        )}
      </Card>
    </Screen>
  );
}
