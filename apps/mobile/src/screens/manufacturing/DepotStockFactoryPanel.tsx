import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { manufacturingApi } from '../../lib/api';
import {
  catalogLabel,
  fetchDepotBrandCatalog,
  type DepotCatalogItem,
} from '../../lib/depot-brand-catalog';
import {
  StockRequestCatalogHeader,
  StockRequestProductCard,
  StockRequestStickyBar,
  type StockRequestProductRow,
} from '../../components/branch-stock-request-ui';
import { BOTTOM_NAV_SCROLL_PAD } from '../../features/nav/bottom-nav-tokens';
import { spacing } from '../../theme/design-tokens';
import { TRADE_DESK } from '../../theme/mfg-tokens';

type CartLine = { variantId: string; label: string; qty: number };

function toRequestRow(item: DepotCatalogItem): StockRequestProductRow {
  return {
    variantId: item.variantId,
    productName: item.productName,
    variantName: item.variantName,
    sku: item.sku,
    imageUrl: item.imageUrl,
    stockQty: item.onHand,
    lowStock: item.onHand <= 0,
    category: 'All',
  };
}

export function DepotStockFactoryPanel({
  legalEntityId,
  search,
  onSent,
}: {
  legalEntityId?: string;
  search: string;
  onSent?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const tabBarPad = insets.bottom + BOTTOM_NAV_SCROLL_PAD;
  const [catalog, setCatalog] = useState<DepotCatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!legalEntityId) return;
    setLoading(true);
    try {
      setCatalog(await fetchDepotBrandCatalog(legalEntityId));
    } catch {
      setCatalog([]);
    } finally {
      setLoading(false);
    }
  }, [legalEntityId]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return catalog;
    return catalog.filter((c) =>
      `${c.productName} ${c.variantName ?? ''} ${c.sku ?? ''}`.toLowerCase().includes(q),
    );
  }, [catalog, search]);

  const cartQty = (id: string) => cart.find((c) => c.variantId === id)?.qty ?? 0;
  const totalUnits = cart.reduce((s, c) => s + c.qty, 0);

  const bump = (item: DepotCatalogItem, delta: number) => {
    setCart((prev) => {
      const existing = prev.find((l) => l.variantId === item.variantId);
      if (!existing) {
        return delta > 0 ? [...prev, { variantId: item.variantId, label: catalogLabel(item), qty: delta }] : prev;
      }
      const qty = existing.qty + delta;
      if (qty <= 0) return prev.filter((l) => l.variantId !== item.variantId);
      return prev.map((l) => (l.variantId === item.variantId ? { ...l, qty } : l));
    });
  };

  const submit = async () => {
    if (!cart.length) {
      Alert.alert('Add items', 'Tap + on products to build a factory PO.');
      return;
    }
    setSaving(true);
    try {
      await manufacturingApi.tradeDepotDeskCreateInterCompanyPo({
        lines: cart.map((c) => ({ variantId: c.variantId, productName: c.label, quantity: c.qty })),
        notes: 'Mobile depot — factory PO from stock',
      });
      setCart([]);
      Alert.alert('PO sent', 'Plant will dispatch when ready.');
      onSent?.();
      await load();
    } catch (e) {
      Alert.alert('Failed', e instanceof Error ? e.message : 'Could not create PO');
    } finally {
      setSaving(false);
    }
  };

  const listHeader = (
    <StockRequestCatalogHeader
      count={filtered.length}
      query={search}
      subtitle="Your company brand FG only · inter-company PO to main plant"
    />
  );

  return (
    <View style={{ flex: 1, backgroundColor: TRADE_DESK.bg }}>
      <FlatList
        data={filtered}
        keyExtractor={(item) => item.variantId}
        numColumns={2}
        columnWrapperStyle={styles.catalogRow}
        contentContainerStyle={{
          paddingHorizontal: spacing.lg,
          paddingBottom: tabBarPad + (cart.length ? 120 : 24),
          flexGrow: 1,
        }}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void load().finally(() => setRefreshing(false));
            }}
          />
        }
        ListHeaderComponent={listHeader}
        ListEmptyComponent={
          <Text style={styles.empty}>
            {loading ? 'Loading catalog…' : 'No brand products — link FG on web.'}
          </Text>
        }
        renderItem={({ item }) => (
          <View style={styles.catalogCell}>
            <StockRequestProductCard
              item={toRequestRow(item)}
              threshold={1}
              requestQty={cartQty(item.variantId)}
              onIncrement={() => bump(item, 1)}
              onDecrement={() => bump(item, -1)}
              onLongPress={() => bump(item, 10)}
              stockLocationLabel="in depot"
            />
          </View>
        )}
      />
      <StockRequestStickyBar
        itemCount={cart.length}
        totalUnits={totalUnits}
        saving={saving}
        onSend={() => void submit()}
        bottomInset={tabBarPad}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  catalogRow: { gap: spacing.sm, marginBottom: spacing.sm },
  catalogCell: { flex: 1, maxWidth: '50%' },
  empty: { textAlign: 'center', color: TRADE_DESK.muted, padding: 32 },
});
