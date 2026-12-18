import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, RefreshControl, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { manufacturingApi } from '../../lib/api';
import { useBranch } from '../../lib/branch-context';
import { unwrapData } from '../../lib/unwrap';
import {
  LowStockEmpty,
  LowStockFilterBar,
  LowStockFooter,
  LowStockHeader,
  LowStockItemCard,
  LowStockSummaryHero,
  filterLowStockItems,
  lowStockCounts,
  lowStockDeficitUnits,
  lowStockSeedCart,
  type LowStockFilter,
  type LowStockRow,
} from '../../components/branch-low-stock-ui';
import { TradeDeskSafeScreen } from '../../components/trade-desk-safe-screen';
import { LoadingState } from '../../components/ui';
import { BranchStackParamList } from '../../navigation/types';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import { spacing } from '../../theme/design-tokens';
import type { StockItem } from './stock/stock-types';

export function BranchLowStockScreen() {
  const { branch } = useBranch();
  const navigation = useNavigation<NativeStackNavigationProp<BranchStackParamList>>();
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<LowStockRow[]>([]);
  const [threshold, setThreshold] = useState(10);
  const [filter, setFilter] = useState<LowStockFilter>('all');

  const load = useCallback(async () => {
    if (!branch) return;
    setLoading(true);
    try {
      const res = await manufacturingApi.branchStock(branch.id);
      const data = unwrapData<{
        items?: StockItem[];
        lowStockThreshold?: number;
      }>(res.data);
      const th = Number(data.lowStockThreshold ?? 10);
      setThreshold(th);
      setItems(
        (data.items ?? [])
          .filter((i) => Boolean(i.lowStock) || Number(i.quantity) < th)
          .map((i) => ({
            variantId: String(i.variantId),
            productName: String(i.productName ?? 'Product'),
            variantName: i.variantName ? String(i.variantName) : undefined,
            quantity: Number(i.quantity ?? 0),
            imageUrl: String(i.imageUrl ?? '') || undefined,
          })),
      );
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [branch]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const counts = useMemo(() => lowStockCounts(items, threshold), [items, threshold]);
  const filtered = useMemo(() => filterLowStockItems(items, filter, threshold), [items, filter, threshold]);
  const allDeficit = useMemo(() => lowStockDeficitUnits(items, threshold), [items, threshold]);
  const filteredDeficit = useMemo(() => lowStockDeficitUnits(filtered, threshold), [filtered, threshold]);

  const goRequest = (lines: LowStockRow[]) => {
    navigation.navigate('BranchStockRequest', { seedCart: lowStockSeedCart(lines, threshold) });
  };

  const filterLabel =
    filter === 'out' ? 'Out of stock' : filter === 'low' ? 'Running low' : undefined;

  if (loading && !items.length) return <LoadingState message="Checking stock levels…" />;

  return (
    <TradeDeskSafeScreen>
      <View style={{ flex: 1, backgroundColor: TRADE_DESK.bg }}>
        <FlatList
          data={filtered}
          keyExtractor={(i) => i.variantId}
          refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={TRADE_DESK.forest} />}
          contentContainerStyle={{ paddingBottom: spacing.xxxl + 100 }}
          ListHeaderComponent={
            <>
              <LowStockHeader onBack={() => navigation.goBack()} />
              <LowStockSummaryHero
                totalSkus={items.length}
                lowCount={counts.low}
                outCount={counts.out}
                threshold={threshold}
                deficitUnits={allDeficit}
              />
              {items.length > 0 ? (
                <LowStockFilterBar active={filter} onChange={setFilter} counts={counts} />
              ) : null}
            </>
          }
          ListEmptyComponent={!loading ? <LowStockEmpty filter={filter} /> : null}
          renderItem={({ item }) => (
            <LowStockItemCard item={item} threshold={threshold} onPress={() => goRequest([item])} />
          )}
        />
        <LowStockFooter
          lineCount={filter === 'all' ? items.length : filtered.length}
          deficitUnits={filter === 'all' ? allDeficit : filteredDeficit}
          filterLabel={filterLabel}
          onRequest={() => goRequest(filter === 'all' ? items : filtered)}
        />
      </View>
    </TradeDeskSafeScreen>
  );
}
