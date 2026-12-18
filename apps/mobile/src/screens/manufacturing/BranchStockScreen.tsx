import React, { useCallback, useMemo, useState } from 'react';
import { RefreshControl, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useFocusEffect, useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { Banner, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBranch } from '../../lib/branch-context';
import { EmptyState, LoadingState } from '../../components/ui';
import { useBranchStock } from '../../hooks/use-branch-stock';
import {
  StockInventoryListCard,
  StockListHeaderStats,
  StockScreenAppBar,
  type StockHubTab,
  type StockSmartFilter,
} from '../../components/manufacturing/branch-stock-screen-ui';
import { useDockScroll } from '../../features/manager-pulse/hive-dock';
import { BOTTOM_NAV_SCROLL_PAD } from '../../features/nav/bottom-nav-tokens';
import { spacing } from '../../theme/design-tokens';
import { BranchStockRequestScreen } from './BranchStockRequestScreen';
import { BranchStockInboundScreen } from './BranchStockInboundScreen';
import { BranchStockDamagesScreen } from './BranchStockDamagesScreen';
import { BranchStockReturnScreen } from './BranchStockReturnScreen';
import { BarcodeScannerModal } from '../../components/barcode-scanner-modal';
import type { BranchTabParamList } from '../../navigation/types';

export function BranchStockScreen() {
  const { branch } = useBranch();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<BottomTabNavigationProp<BranchTabParamList>>();
  const route = useRoute<RouteProp<BranchTabParamList, 'BranchStock'>>();
  const { items, summary, loading, error, catalogHint, reload } = useBranchStock(branch?.id);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<StockSmartFilter>('all');
  const [hubTab, setHubTab] = useState<StockHubTab>(route.params?.hubTab ?? 'inventory');
  const [scanOpen, setScanOpen] = useState(false);
  const onScroll = useDockScroll();

  useFocusEffect(
    useCallback(() => {
      void reload();
      const tab = route.params?.hubTab;
      if (tab) setHubTab(tab);
    }, [reload, route.params?.hubTab]),
  );

  const counts = useMemo(() => {
    let low = 0;
    let out = 0;
    for (const i of items) {
      const q = i.outletQuantity ?? i.quantity;
      if (q <= 0) out += 1;
      else if (i.lowStock) low += 1;
    }
    return { all: items.length, low, out };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((i) => {
      const counterQty = i.outletQuantity ?? i.quantity;
      if (filter === 'low' && !i.lowStock) return false;
      if (filter === 'out' && counterQty > 0) return false;
      if (!q) return true;
      const hay = [
        i.productName,
        i.variantName,
        i.brandName,
        i.sku,
        i.lotNo,
        i.batchNo,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [items, search, filter]);

  if (loading && !items.length && hubTab === 'inventory') {
    return <LoadingState message="Loading branch stock…" />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <StockScreenAppBar
        search={search}
        onSearchChange={setSearch}
        onScanPress={hubTab === 'inventory' ? () => setScanOpen(true) : undefined}
        onBack={() => navigation.navigate('BranchHome')}
        hubTab={hubTab}
        onHubTabChange={setHubTab}
        filter={filter}
        onFilterChange={setFilter}
        counts={counts}
        showInventoryFilters={hubTab === 'inventory'}
      />

      <BarcodeScannerModal
        visible={scanOpen}
        onClose={() => setScanOpen(false)}
        onScanned={(v) => setSearch(v)}
        title="Scan product barcode"
      />

      {hubTab === 'request' ? (
        <View style={{ flex: 1 }}>
          <BranchStockRequestScreen embedded />
        </View>
      ) : hubTab === 'received' ? (
        <View style={{ flex: 1 }}>
          <BranchStockInboundScreen embedded initialTab="pending" />
        </View>
      ) : hubTab === 'return' ? (
        <View style={{ flex: 1, minHeight: 280, backgroundColor: '#F1F5F0' }}>
          <BranchStockReturnScreen embedded searchQuery={search} />
        </View>
      ) : hubTab === 'damages' ? (
        <View style={{ flex: 1 }}>
          <BranchStockDamagesScreen embedded />
        </View>
      ) : (
        <Animated.FlatList
          data={filteredItems}
          keyExtractor={(item) => item.variantId}
          onScroll={onScroll}
          scrollEventThrottle={16}
          refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} />}
          contentContainerStyle={{
            paddingHorizontal: spacing.md,
            paddingTop: spacing.sm,
            paddingBottom: insets.bottom + BOTTOM_NAV_SCROLL_PAD + 16,
            flexGrow: 1,
          }}
          ListEmptyComponent={
            <EmptyState
              message={
                filter === 'low'
                  ? 'No low stock items'
                  : filter === 'out'
                    ? 'Nothing out at counter'
                    : search
                      ? 'No matches'
                      : catalogHint ?? 'No stock on hand at this branch'
              }
            />
          }
          ListHeaderComponent={
            <>
              {error ? (
                <Banner visible icon="alert-circle-outline" style={{ marginBottom: spacing.sm }}>
                  {error}
                </Banner>
              ) : null}
              <StockListHeaderStats
                skuCount={summary.skuCount || items.length}
                counterQty={Math.round(summary.outletTotalQuantity ?? summary.totalQuantity)}
              />
            </>
          }
          renderItem={({ item }) => (
            <StockInventoryListCard item={item} threshold={summary.lowStockThreshold} />
          )}
        />
      )}
    </View>
  );
}
