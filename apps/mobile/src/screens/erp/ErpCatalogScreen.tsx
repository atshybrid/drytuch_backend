import React, { useCallback, useState } from 'react';
import { RefreshControl } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { erpApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import { Card, EmptyState, ListRow, LoadingState, Screen, SectionTitle } from '../../components/ui';

export function ErpCatalogScreen() {
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<Array<{ id: string; name: string; sub: string }>>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await erpApi.catalogItems({ limit: 40 });
      const raw = unwrapData<{ data?: unknown[]; items?: unknown[] }>(res.data);
      const list = (raw.data ?? raw.items ?? raw ?? []) as Array<Record<string, unknown>>;
      setItems(
        list.map((p, i) => ({
          id: String(p.id ?? i),
          name: String(p.name ?? p.productName ?? 'Product'),
          sub: String(p.code ?? p.sku ?? ''),
        })),
      );
    } catch {
      setItems([]);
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
      <SectionTitle>Catalog</SectionTitle>
      <Card>
        {items.length === 0 ? (
          <EmptyState message="No items — import from global catalog on web" />
        ) : (
          items.map((p) => <ListRow key={p.id} title={p.name} subtitle={p.sub} />)
        )}
      </Card>
    </Screen>
  );
}
