import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { RouteProp, useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  INVENTORY_BRAND,
  INVENTORY_BRAND_SOFT,
  MovementDateHeader,
  MovementRow,
  InventoryScreenHeader,
  InventoryScreenShell,
} from '../../../components/cafe/inventory/InventoryUi';
import { cafeApi } from '../../../lib/api';
import { unwrapData } from '../../../lib/unwrap';
import { RefreshControl } from '../../../components/ui/AppScreen';
import { EmptyState, LoadingState } from '../../../components/ui';
import { CafeStackParamList } from '../../../navigation/types';
import { CafeMovementRow, parseMovements } from './cafe-inventory-types';

type Route = RouteProp<CafeStackParamList, 'CafeInventoryMovements'>;
type TypeFilter = 'ALL' | 'PURCHASE' | 'CONSUMPTION' | 'WASTAGE' | 'ADJUSTMENT' | 'OPENING';

function movementDayKey(iso: string): string {
  if (!iso) return 'Unknown';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  const today = new Date();
  const sameDay =
    d.getDate() === today.getDate() &&
    d.getMonth() === today.getMonth() &&
    d.getFullYear() === today.getFullYear();
  if (sameDay) {
    return `Today, ${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`;
  }
  return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

function isWastageRow(row: CafeMovementRow): boolean {
  const notes = row.notes?.toLowerCase() ?? '';
  return notes.startsWith('wastage') || notes.includes('waste');
}

function matchesFilter(row: CafeMovementRow, filter: TypeFilter): boolean {
  if (filter === 'ALL') return true;
  if (filter === 'WASTAGE') return isWastageRow(row);
  if (filter === 'ADJUSTMENT') return row.movementType === 'ADJUSTMENT' && !isWastageRow(row);
  return row.movementType === filter;
}

type ListItem = { type: 'header'; key: string; label: string } | { type: 'row'; key: string; movement: CafeMovementRow };

export function CafeInventoryMovementsScreen() {
  const route = useRoute<Route>();
  const navigation = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();
  const insets = useSafeAreaInsets();
  const materialId = route.params?.materialId;
  const materialName = route.params?.materialName;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<CafeMovementRow[]>([]);
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('ALL');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await cafeApi.listMovements(materialId);
      setRows(parseMovements(unwrapData(res.data)));
    } catch {
      setError('Unable to load movement history');
    } finally {
      setLoading(false);
    }
  }, [materialId]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const listData = useMemo((): ListItem[] => {
    const filtered = rows.filter((r) => matchesFilter(r, typeFilter));
    const items: ListItem[] = [];
    let lastDay = '';
    for (const mv of filtered) {
      const day = movementDayKey(mv.movementDate);
      if (day !== lastDay) {
        lastDay = day;
        items.push({ type: 'header', key: `h-${day}`, label: day });
      }
      items.push({ type: 'row', key: mv.id, movement: mv });
    }
    return items;
  }, [rows, typeFilter]);

  if (loading && !rows.length && !error) return <LoadingState message="Loading history…" />;

  const filters: { id: TypeFilter; label: string }[] = [
    { id: 'ALL', label: 'All' },
    { id: 'PURCHASE', label: 'Purchase' },
    { id: 'CONSUMPTION', label: 'Consumption' },
    { id: 'WASTAGE', label: 'Wastage' },
    { id: 'ADJUSTMENT', label: 'Adjustment' },
    { id: 'OPENING', label: 'Opening' },
  ];

  return (
    <InventoryScreenShell>
      <InventoryScreenHeader
        title="Movement history"
        subtitle={materialName ?? 'All materials'}
        onBack={() => navigation.goBack()}
      />
      {error ? (
        <View style={{ paddingHorizontal: 16, marginBottom: 8 }}>
          <Text style={{ color: '#b91c1c', fontWeight: '600' }}>{error}</Text>
          <Pressable onPress={() => void load()}>
            <Text style={{ fontWeight: '800', color: '#c2410c', marginTop: 8 }}>Retry</Text>
          </Pressable>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, marginBottom: 8 }}>
        {filters.map((f) => {
          const selected = typeFilter === f.id;
          return (
            <Pressable
              key={f.id}
              onPress={() => setTypeFilter(f.id)}
              style={{
                paddingHorizontal: 12,
                paddingVertical: 8,
                borderRadius: 20,
                borderWidth: 1,
                borderColor: selected ? INVENTORY_BRAND : '#e7e5e4',
                backgroundColor: selected ? INVENTORY_BRAND_SOFT : '#fff',
              }}
            >
              <Text style={{ fontSize: 12, fontWeight: '800', color: selected ? INVENTORY_BRAND : '#57534e' }}>
                {f.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <FlatList
        data={listData}
        keyExtractor={(item) => item.key}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} />}
        ListEmptyComponent={
          <EmptyState message="No stock movements yet. Purchase, consume or adjust stock to create history." />
        }
        renderItem={({ item }) =>
          item.type === 'header' ? (
            <MovementDateHeader label={item.label} />
          ) : (
            <MovementRow movement={item.movement} />
          )
        }
        contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}
      />
    </InventoryScreenShell>
  );
}
