import React, { useCallback, useState } from 'react';
import { RefreshControl } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { salonApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import { Card, EmptyState, ListRow, LoadingState, Screen, SectionTitle } from '../../components/ui';

export function SalonBillingScreen() {
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<Array<{ id: string; no: string; total: string; client: string }>>(
    [],
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await salonApi.invoices();
      const data = unwrapData<{ invoices?: Array<Record<string, unknown>> }>(res.data);
      setRows(
        (data.invoices ?? []).map((inv, i) => ({
          id: String(inv.id ?? i),
          no: String(inv.invoiceNo ?? ''),
          total: `₹${Number(inv.total ?? 0).toLocaleString('en-IN')}`,
          client: String((inv.client as { name?: string })?.name ?? ''),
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
      <SectionTitle>GST invoices</SectionTitle>
      <Card>
        {rows.length === 0 ? (
          <EmptyState message="No invoices — create bills on web desk" />
        ) : (
          rows.map((r) => (
            <ListRow key={r.id} title={r.no} subtitle={r.client} right={r.total} />
          ))
        )}
      </Card>
    </Screen>
  );
}
