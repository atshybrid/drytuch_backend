import React, { useCallback, useMemo, useState } from 'react';
import { FlatList } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { FAB, List, Searchbar, Text } from 'react-native-paper';
import { cafeApi } from '../../../lib/api';
import { cafeCanPurchaseCreate } from '../../../lib/cafe-permissions';
import { useAuth } from '../../../lib/auth-context';
import { unwrapData } from '../../../lib/unwrap';
import { AppScreen, RefreshControl } from '../../../components/ui/AppScreen';
import { EmptyState, LoadingState } from '../../../components/ui';
import { CafeStackParamList } from '../../../navigation/types';

type Row = { id: string; name: string; phone: string; gstin: string };

export function CafeSuppliersScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();
  const { user } = useAuth();
  const canCreate = cafeCanPurchaseCreate(user);
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<Row[]>([]);
  const [q, setQ] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await cafeApi.listSuppliers(true);
      const data = unwrapData<{ suppliers?: Array<Record<string, unknown>> }>(res.data);
      setRows(
        (data.suppliers ?? []).map((s) => ({
          id: String(s.id),
          name: String(s.name ?? ''),
          phone: String(s.phone ?? ''),
          gstin: String(s.gstin ?? ''),
        })),
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return rows;
    return rows.filter((r) => r.name.toLowerCase().includes(t) || r.gstin.includes(t));
  }, [rows, q]);

  if (loading && !rows.length) return <LoadingState />;

  return (
    <AppScreen style={{ flex: 1 }}>
      <Searchbar placeholder="Search supplier…" value={q} onChangeText={setQ} style={{ marginBottom: 8 }} />
      <FlatList
        data={filtered}
        keyExtractor={(r) => r.id}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} />}
        ListEmptyComponent={<EmptyState message="No suppliers" />}
        renderItem={({ item }) => (
          <List.Item
            title={item.name}
            description={[item.phone, item.gstin].filter(Boolean).join(' · ')}
            onPress={() => navigation.navigate('CafeSupplierForm', { supplierId: item.id })}
          />
        )}
      />
      {canCreate ? (
        <FAB
          icon="plus"
          style={{ position: 'absolute', right: 16, bottom: 16 }}
          onPress={() => navigation.navigate('CafeSupplierForm', {})}
        />
      ) : null}
    </AppScreen>
  );
}
