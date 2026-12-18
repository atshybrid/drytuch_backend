import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cafeApi } from '../../../lib/api';
import { unwrapData } from '../../../lib/unwrap';
import { CafeStackParamList } from '../../../navigation/types';
import { useAuth } from '../../../lib/auth-context';
import { canInventoryAccess } from '../../../lib/cafe-inventory-access';
import {
  InventoryQuickAction,
  InventoryScreenHeader,
  InventoryScreenShell,
  InventorySummaryGrid,
  MaterialCardRow,
  MovementRow,
} from '../../../components/cafe/inventory/InventoryUi';
import { RefreshControl } from '../../../components/ui/AppScreen';
import { EmptyState, LoadingState } from '../../../components/ui';
import {
  CafeMaterialRow,
  CafeMovementRow,
  parseMaterials,
  parseMovements,
  stockStatus,
} from './cafe-inventory-types';

export function CafeInventoryAdminScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();
  const { user } = useAuth();
  const canManage = canInventoryAccess(user, 'inventory.manage');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [materials, setMaterials] = useState<CafeMaterialRow[]>([]);
  const [recentMovements, setRecentMovements] = useState<CafeMovementRow[]>([]);
  const [usedToday, setUsedToday] = useState<number | undefined>();

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [matRes, movRes, dayRes] = await Promise.all([
        cafeApi.listMaterials({ includeInactive: canManage }),
        cafeApi.listMovements(),
        cafeApi.kitchenDay().catch(() => null),
      ]);
      const matData = unwrapData<{ materials?: unknown[]; lowStock?: number }>(matRes.data);
      setMaterials(parseMaterials(matData as Parameters<typeof parseMaterials>[0]));
      setRecentMovements(parseMovements(unwrapData(movRes.data)).slice(0, 5));
      if (dayRes) {
        const day = unwrapData<{ stock?: { rawUsedToday?: unknown[] } }>(dayRes.data);
        const n = day.stock?.rawUsedToday?.length ?? 0;
        setUsedToday(n > 0 ? n : undefined);
      }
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

  const lowStockMaterials = useMemo(
    () => materials.filter((m) => stockStatus(m) === 'low' || stockStatus(m) === 'out').slice(0, 4),
    [materials],
  );

  if (loading && !materials.length && !error) {
    return <LoadingState message="Loading inventory…" />;
  }

  return (
    <InventoryScreenShell>
      <InventoryScreenHeader
        title="Inventory & Stock"
        subtitle="Monitor materials, stock and movements"
        onSearch={() => navigation.navigate('CafeGlobalSearch')}
      />
      <ScrollView
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} />}
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
      >
        {error ? (
          <View style={{ paddingHorizontal: 16, marginBottom: 12 }}>
            <Text style={{ color: theme.colors.error }}>{error}</Text>
            <Pressable onPress={() => void load()}>
              <Text style={{ fontWeight: '700', color: theme.colors.primary, marginTop: 8 }}>Retry</Text>
            </Pressable>
          </View>
        ) : null}

        <View style={{ paddingHorizontal: 16 }}>
          <InventorySummaryGrid
            total={stats.total}
            low={stats.low}
            out={stats.out}
            usedToday={usedToday}
          />

          {canManage ? (
            <>
              <Text style={{ fontSize: 13, fontWeight: '800', marginBottom: 8 }}>Quick actions</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
                <InventoryQuickAction icon="plus" label="Add material" onPress={() => navigation.navigate('CafeInventoryMaterialForm', {})} />
                <InventoryQuickAction
                  icon="truck-delivery"
                  label="Add stock"
                  onPress={() => navigation.navigate('CafeInventoryMaterials', { filter: 'low' })}
                />
                <InventoryQuickAction
                  icon="delete-outline"
                  label="Record wastage"
                  onPress={() => navigation.navigate('CafeInventoryMaterials', { filter: 'low' })}
                />
                <InventoryQuickAction
                  icon="tune"
                  label="Adjust stock"
                  onPress={() => navigation.navigate('CafeInventoryMovements', {})}
                />
              </View>
            </>
          ) : null}

          {lowStockMaterials.length > 0 ? (
            <View style={{ marginBottom: 16 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <Text style={{ fontSize: 13, fontWeight: '800' }}>Low stock</Text>
                <Pressable onPress={() => navigation.navigate('CafeInventoryMaterials', { filter: 'low' })}>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: theme.colors.primary }}>View all</Text>
                </Pressable>
              </View>
              {lowStockMaterials.map((m) => (
                <MaterialCardRow
                  key={m.id}
                  material={m}
                  onPress={() => navigation.navigate('CafeInventoryMaterialDetail', { materialId: m.id })}
                />
              ))}
            </View>
          ) : null}

          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <Text style={{ fontSize: 13, fontWeight: '800' }}>Recent movements</Text>
            <Pressable onPress={() => navigation.navigate('CafeInventoryMovements', {})}>
              <Text style={{ fontSize: 12, fontWeight: '700', color: theme.colors.primary }}>History</Text>
            </Pressable>
          </View>
          {recentMovements.length === 0 ? (
            <EmptyState message="No stock movements yet. Purchase, consume or adjust stock to create history." />
          ) : (
            recentMovements.map((mv) => <MovementRow key={mv.id} movement={mv} />)
          )}

          <Pressable
            onPress={() => navigation.navigate('CafeInventoryMaterials', { filter: 'all' })}
            style={{ marginTop: 16, paddingVertical: 12, alignItems: 'center' }}
          >
            <Text style={{ fontWeight: '800', color: theme.colors.primary }}>View all materials</Text>
          </Pressable>
        </View>
      </ScrollView>
    </InventoryScreenShell>
  );
}
