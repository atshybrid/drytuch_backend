import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';
import { RouteProp, useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { FAB, Searchbar, Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cafeApi } from '../../../lib/api';
import { unwrapData } from '../../../lib/unwrap';
import { CafeStackParamList } from '../../../navigation/types';
import { canInventoryAccess } from '../../../lib/cafe-inventory-access';
import { useAuth } from '../../../lib/auth-context';
import {
  INVENTORY_BRAND,
  INVENTORY_BRAND_SOFT,
  InventoryFilterChips,
  InventoryScreenHeader,
  InventoryScreenShell,
  InventoryStatCards,
  MaterialCardRow,
} from '../../../components/cafe/inventory/InventoryUi';
import { RefreshControl } from '../../../components/ui/AppScreen';
import { EmptyState, LoadingState } from '../../../components/ui';
import {
  CafeMaterialRow,
  StockFilter,
  parseMaterials,
  stockStatus,
} from './cafe-inventory-types';

type Route = RouteProp<CafeStackParamList, 'CafeInventoryMaterials'>;

export function CafeInventoryMaterialsScreen() {
  const route = useRoute<Route>();
  const navigation = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const canManage = canInventoryAccess(user, 'inventory.manage');
  const initialFilter = route.params?.filter ?? 'all';

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [materials, setMaterials] = useState<CafeMaterialRow[]>([]);
  const [search, setSearch] = useState('');
  const [stockFilter, setStockFilter] = useState<StockFilter>(initialFilter);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await cafeApi.listMaterials({ includeInactive: canManage });
      const data = unwrapData<{ materials?: unknown[] }>(res.data);
      setMaterials(parseMaterials(data as Parameters<typeof parseMaterials>[0]));
    } catch {
      setError('Unable to load inventory');
    } finally {
      setLoading(false);
    }
  }, [canManage]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const stats = useMemo(() => {
    let low = 0;
    let out = 0;
    let healthy = 0;
    for (const m of materials) {
      const s = stockStatus(m);
      if (s === 'low') low += 1;
      else if (s === 'out') out += 1;
      else healthy += 1;
    }
    return { total: materials.length, low, out, healthy };
  }, [materials]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return materials.filter((m) => {
      if (stockFilter === 'low' && stockStatus(m) !== 'low') return false;
      if (stockFilter === 'out' && stockStatus(m) !== 'out') return false;
      if (q && !m.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [materials, search, stockFilter]);

  if (loading && !materials.length && !error) return <LoadingState message="Loading materials…" />;

  return (
    <InventoryScreenShell>
      <InventoryScreenHeader
        title="Materials"
        subtitle="Manage raw materials & stock"
        onBack={() => navigation.goBack()}
        onFilter={() => setStockFilter(stockFilter === 'low' ? 'all' : 'low')}
      />
      {error ? (
        <View style={{ padding: 16 }}>
          <Text style={{ color: '#b91c1c', marginBottom: 8 }}>{error}</Text>
          <Text onPress={() => void load()} style={{ fontWeight: '700', color: '#b45309' }}>Retry</Text>
        </View>
      ) : null}
      {materials.length > 0 ? (
        <InventoryStatCards
          total={stats.total}
          low={stats.low}
          out={stats.out}
          healthy={stats.healthy}
        />
      ) : null}
      <View style={{ paddingHorizontal: 16, marginBottom: 8 }}>
        <Searchbar
          placeholder="Search materials…"
          value={search}
          onChangeText={setSearch}
          elevation={0}
          style={{ borderRadius: 14, backgroundColor: '#f5f3ff' }}
          inputStyle={{ fontSize: 15 }}
        />
      </View>
      <InventoryFilterChips
        value={stockFilter}
        onChange={setStockFilter}
        counts={{ low: stats.low, out: stats.out }}
      />
      <FlatList
        data={filtered}
        keyExtractor={(m) => m.id}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} />}
        contentContainerStyle={{ paddingBottom: insets.bottom + 88 }}
        ListEmptyComponent={
          <EmptyState
            message={
              materials.length === 0
                ? 'No materials yet. Add your first raw material to start tracking stock.'
                : 'No materials match your filters.'
            }
          />
        }
        renderItem={({ item }) => (
          <MaterialCardRow
            material={item}
            onPress={() => navigation.navigate('CafeInventoryMaterialDetail', { materialId: item.id })}
          />
        )}
      />
      {canManage ? (
        <FAB
          icon="plus"
          color={INVENTORY_BRAND}
          style={{
            position: 'absolute',
            right: 20,
            bottom: insets.bottom + 20,
            backgroundColor: INVENTORY_BRAND_SOFT,
          }}
          onPress={() => navigation.navigate('CafeInventoryMaterialForm', {})}
        />
      ) : null}
    </InventoryScreenShell>
  );
}
