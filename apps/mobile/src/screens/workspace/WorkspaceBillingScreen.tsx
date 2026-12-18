import React, { useCallback, useState } from 'react';
import { RefreshControl, Text } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { workspaceApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import { EmptyState, ListRow, LoadingState, Screen, SectionTitle } from '../../components/ui';
import { useTheme } from '../../theme/ThemeContext';

function inr(n: number) {
  return `₹${Math.round(n).toLocaleString('en-IN')}`;
}

export function WorkspaceBillingScreen() {
  const t = useTheme();
  const [loading, setLoading] = useState(true);
  const [invoices, setInvoices] = useState<Array<{ id: string; title: string; sub: string }>>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const month = new Date().toISOString().slice(0, 7);
      const res = await workspaceApi.invoices({ billingMonth: month });
      const data = unwrapData<{ invoices?: Array<Record<string, unknown>> }>(res.data);
      setInvoices(
        (data.invoices ?? []).map((inv, i) => ({
          id: String(inv.id ?? i),
          title: String(inv.invoiceNo ?? 'Invoice'),
          sub: `${String(inv.lesseeName ?? '')} · ${inr(Number(inv.balanceDue ?? 0))} due · ${String(inv.status ?? '')}`,
        })),
      );
    } catch {
      setInvoices([]);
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
      <Text style={{ fontSize: 22, fontWeight: '700', color: t.text, marginBottom: 12 }}>Billing</Text>
      <SectionTitle>This month</SectionTitle>
      {invoices.length === 0 ? (
        <EmptyState message="No invoices — generate monthly invoices in web admin" />
      ) : (
        invoices.map((inv) => <ListRow key={inv.id} title={inv.title} subtitle={inv.sub} />)
      )}
    </Screen>
  );
}
