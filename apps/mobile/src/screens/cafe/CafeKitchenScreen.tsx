import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Card, Chip, Text, useTheme } from 'react-native-paper';
import { cafeApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import { LoadingState } from '../../components/ui';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CafeCapabilityGuard } from '../../components/cafe/CafeRouteGuard';
import {
  CafeDashboardHeader,
  KitchenFilterTabs,
  OpsKpiStrip,
  orderSourceLabel,
} from '../../components/cafe/dashboard/DashboardUi';
import { cafeDashboardAccent, userInitials } from '../../lib/cafe-dashboard-theme';
import { useAuth } from '../../lib/auth-context';
import { CafeStackParamList } from '../../navigation/types';
import {
  KitchenTokenKotSheet,
  type KitchenSheetItem,
  type KitchenTokenSheetGroup,
} from '../../components/cafe/kitchen/KitchenTokenKotSheet';

type KotItem = {
  name: string;
  qty: number;
  readyQty: number;
  imageUrl?: string;
};

type KotRow = {
  id: string;
  kotNo: string;
  station: string;
  status: string;
  tokenNo: string;
  orderType?: string;
  tableNo?: string;
  customerName?: string;
  items: KotItem[];
  createdAt?: string;
};

type KotFilter = 'all' | 'preparing' | 'ready';

function parseItems(raw: unknown): KotItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((i: Record<string, unknown>) => {
    const qty = Math.max(1, Number(i.qty ?? i.quantity ?? 1));
    const readyQty = Math.min(qty, Math.max(0, Number(i.readyQty ?? 0)));
    return {
      name: String(i.name ?? i.itemName ?? 'Item'),
      qty,
      readyQty,
      imageUrl: i.imageUrl != null ? String(i.imageUrl) : undefined,
    };
  });
}

function minutesSince(iso?: string): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return null;
  return Math.max(0, Math.floor((Date.now() - t) / 60000));
}

function buildTokenGroups(kots: KotRow[], imageByName: Map<string, string>): KitchenTokenSheetGroup[] {
  const map = new Map<string, { kots: KotRow[]; items: KitchenSheetItem[] }>();
  for (const k of kots) {
    const key = k.tokenNo || k.id;
    if (!map.has(key)) map.set(key, { kots: [], items: [] });
    const bucket = map.get(key)!;
    bucket.kots.push(k);
    k.items.forEach((item, itemIndex) => {
      const img = item.imageUrl ?? imageByName.get(item.name.trim().toLowerCase());
      bucket.items.push({
        kotId: k.id,
        kotNo: k.kotNo,
        itemIndex,
        name: item.name,
        qty: item.qty,
        readyQty: item.readyQty,
        imageUrl: img,
      });
    });
  }
  return [...map.entries()].map(([tokenNo, { kots: groupKots, items }]) => {
    const ref = groupKots[0];
    const allReady = items.length > 0 && items.every((i) => i.readyQty >= i.qty);
    const status = allReady ? 'READY' : groupKots.some((g) => g.status === 'PREPARING') ? 'PREPARING' : ref.status;
    return {
      tokenNo,
      orderType: ref.orderType,
      tableNo: ref.tableNo,
      customerName: ref.customerName,
      items,
      allReady,
      status,
      createdAt: ref.createdAt,
      kots: groupKots.map((k) => ({
        id: k.id,
        kotNo: k.kotNo,
        status: k.status,
        items: k.items,
      })),
    };
  });
}

export function CafeKitchenScreen() {
  return (
    <CafeCapabilityGuard capability="tab.kitchen">
      <CafeKitchenScreenInner />
    </CafeCapabilityGuard>
  );
}

function CafeKitchenScreenInner() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const stackNav = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();
  const accent = cafeDashboardAccent('kitchen');
  const [loading, setLoading] = useState(true);
  const [kots, setKots] = useState<KotRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState<KotFilter>('all');
  const [itemsToday, setItemsToday] = useState<number | null>(null);
  const [cafeName, setCafeName] = useState('');
  const [imageByName, setImageByName] = useState<Map<string, string>>(new Map());
  const [sheetGroup, setSheetGroup] = useState<KitchenTokenSheetGroup | null>(null);

  const load = useCallback(async (): Promise<KotRow[]> => {
    try {
      const [kotRes, dayRes, dashRes, menuRes] = await Promise.all([
        cafeApi.kots(),
        cafeApi.kitchenDay().catch(() => null),
        cafeApi.dashboard().catch(() => null),
        cafeApi.menu().catch(() => null),
      ]);
      const menuData = menuRes
        ? unwrapData<{ items?: Array<{ name?: string; imageUrl?: string }> }>(menuRes.data)
        : null;
      const imgMap = new Map<string, string>();
      for (const it of menuData?.items ?? []) {
        const name = String(it.name ?? '').trim().toLowerCase();
        const url = it.imageUrl != null ? String(it.imageUrl) : '';
        if (name && url) imgMap.set(name, url);
      }
      setImageByName(imgMap);

      const data = unwrapData<{ kots?: Array<Record<string, unknown>> }>(kotRes.data);
      const active = (data.kots ?? []).filter((k) => {
        const s = String(k.status ?? '');
        return s !== 'SERVED' && s !== 'CANCELLED';
      });
      const rows = active.map((k) => ({
        id: String(k.id),
        kotNo: String(k.kotNo ?? ''),
        station: String(k.station ?? ''),
        status: String(k.status ?? 'PENDING'),
        tokenNo: String((k.order as { tokenNo?: string })?.tokenNo ?? '—'),
        orderType: String((k.order as { orderType?: string })?.orderType ?? ''),
        tableNo: String((k.order as { table?: { tableNo?: string } })?.table?.tableNo ?? ''),
        customerName: String((k.order as { customerName?: string })?.customerName ?? ''),
        items: parseItems(k.items ?? k.itemsJson),
        createdAt: String(k.createdAt ?? ''),
      }));
      setKots(rows);
      if (dayRes) {
        const day = unwrapData<{ sales?: { platesSold?: Array<{ qty?: number }> } }>(dayRes.data);
        const totalQty = (day.sales?.platesSold ?? []).reduce((s, p) => s + Number(p.qty ?? 0), 0);
        setItemsToday(totalQty > 0 ? totalQty : null);
      }
      if (dashRes) {
        const dash = unwrapData<{ settings?: { cafeName?: string } }>(dashRes.data);
        setCafeName(String(dash.settings?.cafeName ?? ''));
      }
      return rows;
    } catch {
      setKots([]);
      return [];
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      load();
      const t = setInterval(load, 8000);
      return () => clearInterval(t);
    }, [load]),
  );

  const tokenGroups = useMemo(() => buildTokenGroups(kots, imageByName), [kots, imageByName]);

  const filteredGroups = useMemo(() => {
    return tokenGroups.filter((g) => {
      if (filter === 'ready') return g.allReady;
      if (filter === 'preparing') return !g.allReady;
      return true;
    });
  }, [tokenGroups, filter]);

  const oldestMin = useMemo(() => {
    let min: number | null = null;
    for (const g of tokenGroups) {
      const m = minutesSince(g.createdAt);
      if (m != null && (min == null || m > min)) min = m;
    }
    return min;
  }, [tokenGroups]);

  const preparingCount = tokenGroups.filter((g) => !g.allReady).length;
  const readyCount = tokenGroups.filter((g) => g.allReady).length;

  async function handleMarkItem(kotId: string, itemIndex: number, item: KitchenSheetItem) {
    const token = sheetGroup?.tokenNo ?? '';
    setBusy(true);
    try {
      await cafeApi.kotReadyItems(kotId, { indexes: [itemIndex] });
      const fresh = await load();
      const refreshed = buildTokenGroups(fresh, imageByName).find((g) => g.tokenNo === token);
      setSheetGroup(refreshed ?? null);
    } finally {
      setBusy(false);
    }
  }

  async function handleMarkAllInSheet() {
    if (!sheetGroup) return;
    const token = sheetGroup.tokenNo;
    setBusy(true);
    try {
      for (const k of sheetGroup.kots) {
        const pending = k.items.some((i) => i.readyQty < i.qty);
        if (pending) await cafeApi.kotReadyItems(k.id, { all: true });
      }
      await load();
      setSheetGroup(null);
    } finally {
      setBusy(false);
    }
  }

  async function startCooking(kotId: string) {
    setBusy(true);
    try {
      await cafeApi.kotStatus(kotId, 'PREPARING');
      await load();
    } finally {
      setBusy(false);
    }
  }

  const sheetNeedsStart = useMemo(() => {
    if (!sheetGroup) return [];
    return sheetGroup.kots
      .filter((k) => k.status === 'PENDING' || k.status === 'PRINTED')
      .map((k) => k.id);
  }, [sheetGroup]);

  if (loading && kots.length === 0) return <LoadingState message="Loading kitchen…" />;

  return (
    <>
      <ScrollView
        style={{ flex: 1, backgroundColor: theme.colors.background }}
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24 }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
      >
        <CafeDashboardHeader
          cafeName={cafeName || 'Gumasta Cafe'}
          roleLabel="Kitchen"
          accent={accent}
          userInitials={userInitials(user)}
          onProfile={() => stackNav.navigate('CafeAccount')}
        />

        <KitchenFilterTabs
          accent={accent}
          value={filter}
          onChange={setFilter}
          tabs={[
            { key: 'all', label: 'Tokens', count: tokenGroups.length },
            { key: 'preparing', label: 'Preparing', count: preparingCount },
            { key: 'ready', label: 'Ready', count: readyCount },
          ]}
        />

        <OpsKpiStrip
          accent={accent}
          items={[
            { label: 'Open tokens', value: tokenGroups.length },
            { label: 'Oldest order', value: oldestMin != null ? `${oldestMin} min` : '—' },
            { label: 'Items today', value: itemsToday ?? '—' },
          ]}
        />

        {filteredGroups.length === 0 ? (
          <Card mode="outlined">
            <Card.Content>
              <Text variant="bodyLarge">No active tokens</Text>
            </Card.Content>
          </Card>
        ) : (
          <View style={{ gap: 10 }}>
            {filteredGroups.map((g) => {
              const mins = minutesSince(g.createdAt);
              const done = g.items.filter((i) => i.readyQty >= i.qty).length;
              const preview = g.items.slice(0, 2).map((i) => i.name).join(', ');
              const tokenShort = g.tokenNo.replace(/^T-?/i, '') || g.tokenNo;
              return (
                <Pressable key={g.tokenNo} onPress={() => setSheetGroup(g)}>
                  <Card
                    mode="outlined"
                    style={{
                      borderColor: g.allReady ? '#86efac' : '#e7e5e4',
                      borderRadius: 16,
                      borderWidth: g.allReady ? 2 : 1,
                    }}
                  >
                    <Card.Content style={{ paddingVertical: 14 }}>
                      <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
                        <View
                          style={{
                            minWidth: 56,
                            paddingVertical: 8,
                            borderRadius: 14,
                            backgroundColor: g.allReady ? '#dcfce7' : '#ede9fe',
                            alignItems: 'center',
                          }}
                        >
                          <Text style={{ fontSize: 9, fontWeight: '800', color: '#6d28d9' }}>TOKEN</Text>
                          <Text style={{ fontSize: 24, fontWeight: '900', color: '#7c3aed' }}>{tokenShort}</Text>
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                            <Text style={{ fontWeight: '800', fontSize: 15 }} numberOfLines={1}>
                              {preview}
                              {g.items.length > 2 ? ` +${g.items.length - 2}` : ''}
                            </Text>
                            {mins != null ? (
                              <Text
                                style={{
                                  fontSize: 12,
                                  fontWeight: '800',
                                  color: mins >= 10 ? '#b91c1c' : '#c2410c',
                                }}
                              >
                                {mins}m
                              </Text>
                            ) : null}
                          </View>
                          <Text style={{ fontSize: 11, opacity: 0.55, marginTop: 4 }}>
                            {orderSourceLabel(g.orderType, g.tableNo, g.customerName)}
                          </Text>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 }}>
                            <Chip compact style={{ backgroundColor: g.allReady ? '#dcfce7' : '#ffedd5' }}>
                              {done}/{g.items.length} ready
                            </Chip>
                            <Text style={{ fontSize: 11, fontWeight: '700', color: '#7c3aed' }}>Tap to open</Text>
                          </View>
                        </View>
                      </View>
                    </Card.Content>
                  </Card>
                </Pressable>
              );
            })}
          </View>
        )}
      </ScrollView>

      <KitchenTokenKotSheet
        visible={sheetGroup != null}
        group={sheetGroup}
        startingKot={busy}
        markingAll={busy}
        markingItemKey={null}
        onClose={() => setSheetGroup(null)}
        onMarkItem={(kotId, idx, item) => void handleMarkItem(kotId, idx, item)}
        onMarkAll={() => void handleMarkAllInSheet()}
        onStartKot={(kotId) => void startCooking(kotId)}
        needsStartKotIds={sheetNeedsStart}
      />
    </>
  );
}
