import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { CompositeNavigationProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Banner } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { manufacturingApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import { useTradeDepotDesk } from '../../lib/depot-context';
import {
  fetchDepotBrandCatalog,
  mergeDepotOnHand,
  catalogLabel,
  type DepotCatalogItem,
} from '../../lib/depot-brand-catalog';
import {
  DepotStockHubTab,
  StockOutletListCard,
  type StockSmartFilter,
} from '../../components/manufacturing/branch-stock-screen-ui';
import { DepotSegRow, DepotStockGridCard } from '../../components/manufacturing/depot-desk-ui';
import { EmptyState, LoadingState } from '../../components/ui';
import { useDockScroll } from '../../features/manager-pulse/hive-dock';
import { BOTTOM_NAV_SCROLL_PAD } from '../../features/nav/bottom-nav-tokens';
import { spacing } from '../../theme/design-tokens';
import type { DepotStackParamList, DepotTabParamList } from '../../navigation/types';
import { DepotNewPoSheet } from '../../components/manufacturing/DepotNewPoSheet';
import {
  DepotChildScreen,
  DepotPillTabs,
  DepotSearchField,
  DepotStockReplenishFlow,
} from '../../components/manufacturing/depot-child-ui';
import { TRADE_DESK } from '../../theme/mfg-tokens';

const DEPOT_HUB_TABS: Array<{ id: DepotStockHubTab; label: string }> = [
  { id: 'inventory', label: 'My products' },
  { id: 'outlets', label: 'Outlets' },
];

type BranchRow = {
  branchId: string;
  code: string;
  name: string;
  skuCount: number;
  totalQty: number;
  hasGodown: boolean;
};

const LOW_THRESHOLD = 5;
const DEFAULT_PO_QTY = 10;

export function DepotStockScreen() {
  const { desk, refresh } = useTradeDepotDesk();
  const insets = useSafeAreaInsets();
  const route = useRoute<RouteProp<DepotTabParamList, 'DepotStock'>>();
  const navigation = useNavigation<
    CompositeNavigationProp<
      BottomTabNavigationProp<DepotTabParamList>,
      NativeStackNavigationProp<DepotStackParamList>
    >
  >();
  const legalEntityId = desk?.legalEntity?.id ?? desk?.employee.legalEntityId ?? undefined;
  const onScroll = useDockScroll();
  const companyLabel = desk?.legalEntity?.legalName ?? 'Child company';

  const [catalog, setCatalog] = useState<DepotCatalogItem[]>([]);
  const [branches, setBranches] = useState<BranchRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<StockSmartFilter>('all');
  const [hubTab, setHubTab] = useState<DepotStockHubTab>('inventory');
  const [poSheet, setPoSheet] = useState(false);
  const [prefillLow, setPrefillLow] = useState(false);
  const [poCart, setPoCart] = useState<Array<{ variantId: string; label: string; qty: number }>>([]);

  const reload = useCallback(async () => {
    if (!legalEntityId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    const [stockRes, overviewRes, cat] = await Promise.allSettled([
      manufacturingApi.tradeDepotDeskStock(),
      manufacturingApi.tradeDepotDeskBranchStockOverview(),
      fetchDepotBrandCatalog(legalEntityId),
    ]);
    let stockItems: Array<{ variantId: string; quantity: number; lowStock?: boolean }> = [];
    if (stockRes.status === 'fulfilled') {
      stockItems =
        unwrapData<{ items?: Array<{ variantId: string; quantity: number; lowStock?: boolean }> }>(
          stockRes.value.data,
        ).items ?? [];
    } else {
      setError('Could not load depot stock');
    }
    if (cat.status === 'fulfilled') {
      setCatalog(mergeDepotOnHand(cat.value, stockItems));
    } else {
      setCatalog([]);
    }
    if (overviewRes.status === 'fulfilled') {
      setBranches(unwrapData<{ branches?: BranchRow[] }>(overviewRes.value.data).branches ?? []);
    } else {
      setBranches(
        (desk?.retailBranches ?? []).map((b) => ({
          branchId: b.id,
          code: b.code,
          name: b.name,
          skuCount: 0,
          totalQty: 0,
          hasGodown: true,
        })),
      );
    }
    setLoading(false);
  }, [legalEntityId, desk?.retailBranches]);

  useFocusEffect(useCallback(() => { void reload(); }, [reload]));

  useFocusEffect(
    useCallback(() => {
      const hub = route.params?.hubTab;
      if (hub === 'inventory' || hub === 'outlets') setHubTab(hub);
      if (route.params?.openPoSheet) {
        setPoSheet(true);
        setPrefillLow(true);
      }
    }, [route.params?.hubTab, route.params?.openPoSheet]),
  );

  const counts = useMemo(() => {
    let low = 0;
    let out = 0;
    for (const c of catalog) {
      const q = c.onHand;
      if (q <= 0) out += 1;
      else if (q < LOW_THRESHOLD) low += 1;
    }
    return { all: catalog.length, low, out };
  }, [catalog]);

  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalog.filter((c) => {
      if (filter === 'low' && (c.onHand <= 0 || c.onHand >= LOW_THRESHOLD)) return false;
      if (filter === 'out' && c.onHand > 0) return false;
      if (!q) return true;
      const hay = [c.productName, c.variantName, c.sku].filter(Boolean).join(' ').toLowerCase();
      return hay.includes(q);
    });
  }, [catalog, search, filter]);

  const filteredBranches = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return branches;
    return branches.filter((b) => `${b.code} ${b.name}`.toLowerCase().includes(q));
  }, [branches, search]);

  const addToPoCart = useCallback((item: DepotCatalogItem) => {
    const label = catalogLabel(item);
    const gap = Math.max(DEFAULT_PO_QTY, LOW_THRESHOLD - item.onHand);
    const addQty = item.onHand < LOW_THRESHOLD ? gap : DEFAULT_PO_QTY;
    setPoCart((prev) => {
      const hit = prev.find((x) => x.variantId === item.variantId);
      if (!hit) return [...prev, { variantId: item.variantId, label, qty: addQty }];
      return prev.map((x) =>
        x.variantId === item.variantId ? { ...x, qty: x.qty + addQty } : x,
      );
    });
  }, []);

  const buildLowCart = useCallback(() => {
    const lines: Array<{ variantId: string; label: string; qty: number }> = [];
    for (const c of catalog) {
      if (c.onHand >= LOW_THRESHOLD) continue;
      const gap = Math.max(1, LOW_THRESHOLD - c.onHand);
      lines.push({ variantId: c.variantId, label: catalogLabel(c), qty: gap });
    }
    return lines;
  }, [catalog]);

  const openPoSheet = useCallback((lowOnly: boolean) => {
    if (lowOnly) {
      const lines = buildLowCart();
      setPoCart(lines);
      setPrefillLow(lines.length === 0);
    } else {
      setPrefillLow(poCart.length === 0);
    }
    setPoSheet(true);
  }, [buildLowCart, poCart.length]);

  const poCartMap = useMemo(() => new Map(poCart.map((l) => [l.variantId, l.qty])), [poCart]);

  if (loading && !catalog.length && hubTab === 'inventory') {
    return <LoadingState message="Loading your products…" />;
  }

  const fabBottom = insets.bottom + BOTTOM_NAV_SCROLL_PAD;

  return (
    <View style={{ flex: 1, backgroundColor: TRADE_DESK.bg }}>
      <DepotChildScreen eyebrow={companyLabel} title="Stock" />

      {hubTab === 'inventory' ? <DepotStockReplenishFlow /> : null}

      <DepotPillTabs
        value={hubTab}
        onChange={(v) => setHubTab(v as DepotStockHubTab)}
        options={DEPOT_HUB_TABS.map((t) => ({ id: t.id, label: t.label }))}
      />

      <DepotSearchField
        value={search}
        onChangeText={setSearch}
        placeholder={hubTab === 'inventory' ? 'Search product' : 'Search outlet'}
      />

      {hubTab === 'inventory' ? (
        <>
          <DepotSegRow
            value={filter}
            onChange={setFilter}
            options={[
              { id: 'all', label: `All (${counts.all})` },
              { id: 'low', label: `Low (${counts.low})` },
              { id: 'out', label: `Out (${counts.out})` },
            ]}
          />
          {(counts.low > 0 || counts.out > 0) && filter !== 'all' ? (
            <Pressable style={styles.lowCta} onPress={() => openPoSheet(true)}>
              <Text style={styles.lowCtaText}>Request all low / out from factory</Text>
            </Pressable>
          ) : null}
        </>
      ) : null}

      {hubTab === 'outlets' ? (
        <Animated.FlatList
          data={filteredBranches}
          keyExtractor={(b) => b.branchId}
          onScroll={onScroll}
          scrollEventThrottle={16}
          refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void reload()} />}
          contentContainerStyle={{
            paddingHorizontal: spacing.md,
            paddingTop: spacing.sm,
            paddingBottom: fabBottom + 24,
            flexGrow: 1,
          }}
          ListEmptyComponent={<EmptyState message={search ? 'No matches' : 'No outlets'} />}
          renderItem={({ item: b }) => (
            <StockOutletListCard
              code={b.code}
              name={b.name}
              skuCount={b.skuCount}
              totalQty={b.totalQty}
              onPress={() =>
                navigation.navigate('DepotOutletStock', {
                  branchId: b.branchId,
                  branchName: b.name,
                  branchCode: b.code,
                })
              }
            />
          )}
        />
      ) : (
        <Animated.FlatList
          data={filteredCatalog}
          keyExtractor={(c) => c.variantId}
          numColumns={2}
          onScroll={onScroll}
          scrollEventThrottle={16}
          refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void reload()} />}
          contentContainerStyle={{
            paddingHorizontal: spacing.sm,
            paddingTop: spacing.xs,
            paddingBottom: fabBottom + 72,
            flexGrow: 1,
          }}
          columnWrapperStyle={styles.gridRow}
          ListEmptyComponent={
            <EmptyState
              message={
                filter === 'low'
                  ? 'No low items'
                  : filter === 'out'
                    ? 'Nothing out of stock'
                    : search
                      ? 'No matches'
                      : 'No products for this child company brand'
              }
            />
          }
          ListHeaderComponent={
            error ? (
              <Banner visible icon="alert-circle-outline" style={{ marginBottom: spacing.sm, marginHorizontal: 8 }}>
                {error}
              </Banner>
            ) : null
          }
          renderItem={({ item: c }) => (
            <View style={styles.gridCell}>
              <DepotStockGridCard
                productName={c.productName}
                variantName={c.variantName}
                sku={c.sku}
                imageUrl={c.imageUrl}
                onHand={Math.round(c.onHand)}
                minQty={LOW_THRESHOLD}
                poRequestQty={poCartMap.get(c.variantId)}
                onPress={() => addToPoCart(c)}
              />
            </View>
          )}
        />
      )}

      {hubTab === 'inventory' ? (
        <View style={[styles.fabRow, { bottom: fabBottom }]}>
          <Pressable
            style={styles.fabSecondary}
            onPress={() => navigation.navigate('DepotPurchase')}
          >
            <Text style={styles.fabSecondaryText}>Purchase · inward & collect</Text>
          </Pressable>
          <Pressable style={styles.fabPrimary} onPress={() => openPoSheet(false)}>
            <Text style={styles.fabPrimaryText}>
              {poCart.length ? `Send PO (${poCart.length})` : 'Request from factory'}
            </Text>
          </Pressable>
        </View>
      ) : null}

      <DepotNewPoSheet
        visible={poSheet}
        onClose={() => {
          setPoSheet(false);
          setPrefillLow(false);
        }}
        legalEntityId={legalEntityId}
        buyerName={desk?.legalEntity?.legalName}
        prefillLow={prefillLow}
        initialCart={poCart.length ? poCart : undefined}
        onSent={() => {
          setPoCart([]);
          void refresh();
          void reload();
          navigation.navigate('DepotPurchase');
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  gridRow: { gap: 10, paddingHorizontal: 4 },
  gridCell: { flex: 1, maxWidth: '50%' },
  lowCta: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 12,
    backgroundColor: TRADE_DESK.surface,
    borderWidth: 1,
    borderColor: TRADE_DESK.earth,
  },
  lowCtaText: { fontSize: 13, fontWeight: '800', color: TRADE_DESK.earth },
  fabRow: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    flexDirection: 'row',
    gap: 8,
  },
  fabSecondary: {
    flex: 1,
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
  },
  fabSecondaryText: { fontSize: 12, fontWeight: '800', color: TRADE_DESK.forest, textAlign: 'center' },
  fabPrimary: {
    flex: 1.2,
    backgroundColor: TRADE_DESK.primary,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  fabPrimaryText: { fontSize: 13, fontWeight: '800', color: TRADE_DESK.primaryDark, textAlign: 'center' },
});
