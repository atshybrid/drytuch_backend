import React, { useCallback, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Menu, Snackbar, Text, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cafeApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import { AppScreen, RefreshControl } from '../../components/ui/AppScreen';
import { LoadingState } from '../../components/ui';
import { CafeCapabilityGuard } from '../../components/cafe/CafeRouteGuard';
import { submitInventoryMovement } from '../../lib/cafe-inventory-movements';
import type { CafeMaterialRow } from './manager/cafe-inventory-types';
import { parseMaterials } from './manager/cafe-inventory-types';
import { parseMovements } from './manager/cafe-inventory-types';
import { todayIst, daysAgoIst } from '../../lib/cafe-date-ist';
import { KitchenLogConsumptionSheet } from '../../components/cafe/kitchen/KitchenLogConsumptionSheet';
import {
  KitchenRawDateAnchor,
  KitchenRawEmptyMaterials,
  KitchenRawFilterTabs,
  KitchenRawMaterialRow,
  KitchenRawSearch,
  KitchenRawStatsStrip,
  type RawUsageFilter,
} from '../../components/cafe/kitchen/KitchenRawUsageUi';

export function CafeRawStockScreen() {
  return (
    <CafeCapabilityGuard capability="tab.raw">
      <CafeRawStockScreenInner />
    </CafeCapabilityGuard>
  );
}

function movementOnDate(iso: string, businessDate: string): boolean {
  const d = iso.slice(0, 10);
  return d === businessDate;
}

function CafeRawStockScreenInner() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const [businessDate, setBusinessDate] = useState(todayIst());
  const [dateMenu, setDateMenu] = useState(false);
  const [materials, setMaterials] = useState<CafeMaterialRow[]>([]);
  const [usageByMaterialId, setUsageByMaterialId] = useState<Record<string, number>>({});
  const [dominantUnit, setDominantUnit] = useState('kg');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<RawUsageFilter>('all');
  const [selected, setSelected] = useState<CafeMaterialRow | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [snack, setSnack] = useState<string | null>(null);

  const dateOptions = useMemo(() => {
    return [0, 1, 2, 3, 4, 5, 6].map((n) => ({
      label: n === 0 ? 'Today' : n === 1 ? 'Yesterday' : daysAgoIst(n),
      value: daysAgoIst(n),
    }));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [matRes, movRes, dayRes] = await Promise.all([
        cafeApi.listMaterials(),
        cafeApi.listMovements(),
        cafeApi.kitchenDay(businessDate),
      ]);
      const mats = parseMaterials(unwrapData(matRes.data)).filter((m) => m.isActive);
      setMaterials(mats);

      const allMov = parseMovements(unwrapData(movRes.data));
      const usage: Record<string, number> = {};
      for (const m of allMov) {
        if (m.movementType !== 'CONSUMPTION') continue;
        if (!movementOnDate(m.movementDate, businessDate)) continue;
        usage[m.materialId] = (usage[m.materialId] ?? 0) + m.quantity;
      }

      const day = unwrapData<{
        stock?: { rawUsedToday?: Array<{ name: string; unit: string; qty: number }> };
      }>(dayRes.data);
      const nameToId = new Map(mats.map((m) => [m.name.toLowerCase(), m.id]));
      for (const row of day.stock?.rawUsedToday ?? []) {
        const id = nameToId.get(row.name.toLowerCase());
        if (id) usage[id] = Math.max(usage[id] ?? 0, Number(row.qty ?? 0));
      }
      setUsageByMaterialId(usage);

      const usedIds = Object.keys(usage).filter((id) => usage[id] > 0);
      const unitCounts = new Map<string, number>();
      for (const id of usedIds) {
        const mat = mats.find((m) => m.id === id);
        if (!mat) continue;
        unitCounts.set(mat.unit, (unitCounts.get(mat.unit) ?? 0) + 1);
      }
      let topUnit = 'kg';
      let topN = 0;
      for (const [u, n] of unitCounts) {
        if (n > topN) {
          topN = n;
          topUnit = u;
        }
      }
      if (usedIds.length === 0 && mats[0]) topUnit = mats[0].unit;
      setDominantUnit(topUnit);
    } catch {
      setMaterials([]);
      setUsageByMaterialId({});
    } finally {
      setLoading(false);
    }
  }, [businessDate]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const materialsUsed = useMemo(
    () => Object.values(usageByMaterialId).filter((q) => q > 0).length,
    [usageByMaterialId],
  );

  const totalQty = useMemo(() => {
    let sum = 0;
    for (const m of materials) {
      const q = usageByMaterialId[m.id] ?? 0;
      if (q > 0 && m.unit === dominantUnit) sum += q;
    }
    return Math.round(sum * 100) / 100;
  }, [materials, usageByMaterialId, dominantUnit]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return materials
      .filter((m) => {
        if (q && !m.name.toLowerCase().includes(q)) return false;
        const used = (usageByMaterialId[m.id] ?? 0) > 0;
        if (filter === 'used') return used;
        if (filter === 'unused') return !used;
        return true;
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [materials, search, filter, usageByMaterialId]);

  if (loading && materials.length === 0) return <LoadingState message="Loading raw materials…" />;

  return (
    <AppScreen style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <Menu
        visible={dateMenu}
        onDismiss={() => setDateMenu(false)}
        anchor={<KitchenRawDateAnchor businessDate={businessDate} onPress={() => setDateMenu(true)} />}
      >
        {dateOptions.map((opt) => (
          <Menu.Item
            key={opt.value}
            title={opt.label}
            onPress={() => {
              setBusinessDate(opt.value);
              setDateMenu(false);
            }}
          />
        ))}
      </Menu>

      <KitchenRawStatsStrip materialsUsed={materialsUsed} totalQty={totalQty} unitLabel={dominantUnit} />
      <KitchenRawSearch value={search} onChange={setSearch} />
      <KitchenRawFilterTabs value={filter} onChange={setFilter} />

      <ScrollView
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} />}
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
      >
        {materials.length === 0 ? (
          <KitchenRawEmptyMaterials />
        ) : filtered.length === 0 ? (
          <Text style={{ padding: 24, textAlign: 'center', opacity: 0.6 }}>No materials match your search.</Text>
        ) : (
          <View>
            {filtered.map((m) => (
              <KitchenRawMaterialRow
                key={m.id}
                material={m}
                usedTodayQty={usageByMaterialId[m.id] ?? 0}
                onLog={() => {
                  setSelected(m);
                  setSheetOpen(true);
                }}
              />
            ))}
          </View>
        )}
      </ScrollView>

      <KitchenLogConsumptionSheet
        visible={sheetOpen}
        material={selected}
        movementDate={businessDate}
        onClose={() => setSheetOpen(false)}
        onSave={async (payload) => {
          if (!selected) return;
          await submitInventoryMovement(selected.id, {
            kind: 'CONSUMPTION',
            quantity: payload.quantity,
            notes: payload.notes || 'Kitchen consumption',
            movementDate: payload.movementDate,
          });
          setSnack(`${payload.quantity} ${selected.unit} logged for ${selected.name}`);
          await load();
        }}
      />
      <Snackbar visible={!!snack} onDismiss={() => setSnack(null)} duration={3000}>{snack}</Snackbar>
    </AppScreen>
  );
}
