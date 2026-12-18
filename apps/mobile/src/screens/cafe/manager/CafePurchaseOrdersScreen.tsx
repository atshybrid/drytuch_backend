import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Chip, FAB, List, Searchbar, Text } from 'react-native-paper';
import { cafeApi } from '../../../lib/api';
import { formatInr } from '../../../lib/format';
import { cafeCanPurchaseCreate } from '../../../lib/cafe-permissions';
import { useAuth } from '../../../lib/auth-context';
import { unwrapData } from '../../../lib/unwrap';
import { AppScreen, RefreshControl } from '../../../components/ui/AppScreen';
import { EmptyState, LoadingState } from '../../../components/ui';
import { CafeStackParamList } from '../../../navigation/types';
import { PurchaseOrderRow, parseOrderList, statusColor } from './cafe-purchase-types';

type Filter = 'ALL' | 'DRAFT' | 'PENDING_APPROVAL' | 'ORDERED' | 'RECEIVED';

export function CafePurchaseOrdersScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();
  const { user } = useAuth();
  const canCreate = cafeCanPurchaseCreate(user);
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<PurchaseOrderRow[]>([]);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('ALL');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await cafeApi.listPurchaseOrders(filter === 'ALL' ? undefined : filter);
      setRows(parseOrderList(unwrapData(res.data)));
    } catch {
      setError('Could not load purchase orders');
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return rows;
    return rows.filter(
      (r) => r.poNo.toLowerCase().includes(t) || r.supplierName.toLowerCase().includes(t),
    );
  }, [rows, q]);

  if (loading && !rows.length && !error) return <LoadingState />;

  const filters: Filter[] = ['ALL', 'DRAFT', 'PENDING_APPROVAL', 'ORDERED', 'RECEIVED'];

  return (
    <AppScreen style={{ flex: 1 }}>
      {error ? <Text style={{ color: '#b91c1c', marginBottom: 8 }}>{error}</Text> : null}
      <Searchbar placeholder="PO no or supplier…" value={q} onChangeText={setQ} style={{ marginBottom: 8 }} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
        {filters.map((f) => (
          <Chip key={f} selected={filter === f} onPress={() => setFilter(f)} compact>
            {f === 'ALL' ? 'All' : f.replace(/_/g, ' ')}
          </Chip>
        ))}
      </View>
      <FlatList
        data={filtered}
        keyExtractor={(r) => r.id}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} />}
        ListEmptyComponent={<EmptyState message="No purchase orders" />}
        renderItem={({ item }) => (
          <List.Item
            title={item.poNo}
            description={`${item.supplierName} · ${item.status.replace(/_/g, ' ')}`}
            descriptionStyle={{ color: statusColor(item.status) }}
            onPress={() => navigation.navigate('CafePurchaseOrderDetail', { orderId: item.id })}
            right={() => <Text variant="titleMedium">{formatInr(item.totalAmount)}</Text>}
          />
        )}
      />
      {canCreate ? (
        <FAB
          icon="plus"
          style={{ position: 'absolute', right: 16, bottom: 16 }}
          onPress={() => navigation.navigate('CafePurchaseOrderForm', {})}
        />
      ) : null}
    </AppScreen>
  );
}
