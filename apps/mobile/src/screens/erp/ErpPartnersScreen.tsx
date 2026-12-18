import React, { useCallback, useState } from 'react';
import { RefreshControl } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { erpApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import { Card, EmptyState, ListRow, LoadingState, Screen, SectionTitle } from '../../components/ui';

export function ErpPartnersScreen() {
  const [loading, setLoading] = useState(true);
  const [partners, setPartners] = useState<Array<{ id: string; name: string; phone: string }>>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await erpApi.partners({ type: 'CUSTOMER', limit: 30 });
      const raw = unwrapData<{ data?: unknown[] }>(res.data);
      const list = (raw.data ?? raw ?? []) as Array<Record<string, unknown>>;
      setPartners(
        list.map((p, i) => ({
          id: String(p.id ?? i),
          name: String(p.displayName ?? p.name ?? 'Partner'),
          phone: String(p.mobile ?? p.phone ?? ''),
        })),
      );
    } catch {
      setPartners([]);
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
      <SectionTitle>Customers</SectionTitle>
      <Card>
        {partners.length === 0 ? (
          <EmptyState message="No partners yet" />
        ) : (
          partners.map((p) => (
            <ListRow key={p.id} title={p.name} subtitle={p.phone || undefined} />
          ))
        )}
      </Card>
    </Screen>
  );
}
