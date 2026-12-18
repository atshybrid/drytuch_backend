import React, { useCallback, useMemo, useState } from 'react';
import { RefreshControl, StyleSheet, TextInput, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import Animated from 'react-native-reanimated';
import { manufacturingApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import {
  DepotDeskHero,
  DepotEmptyCard,
  DepotStockLineCard,
} from '../../components/manufacturing/depot-desk-ui';
import { MfgIcon } from '../../components/mfg-icons';
import { LoadingState } from '../../components/ui';
import { useDockScroll } from '../../features/manager-pulse/hive-dock';
import { BOTTOM_NAV_SCROLL_PAD } from '../../features/nav/bottom-nav-tokens';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { spacing } from '../../theme/design-tokens';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import type { DepotStackParamList } from '../../navigation/types';

type Row = {
  variantId: string;
  productName: string;
  variantName?: string;
  sku?: string;
  quantity: number;
  outletQuantity?: number;
  lowStock?: boolean;
};

export function DepotOutletStockScreen() {
  const navigation = useNavigation();
  const route = useRoute<RouteProp<DepotStackParamList, 'DepotOutletStock'>>();
  const { branchId, branchName, branchCode } = route.params;
  const insets = useSafeAreaInsets();
  const onScroll = useDockScroll();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [items, setItems] = useState<Row[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await manufacturingApi.tradeDepotDeskOutletStock(branchId);
      const data = unwrapData<{ items?: Row[] }>(res.data);
      setItems(data.items ?? []);
    } catch (e) {
      setItems([]);
      setError(e instanceof Error ? e.message : 'Could not load outlet stock');
    } finally {
      setLoading(false);
    }
  }, [branchId]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter((i) => {
      const hay = [i.productName, i.variantName, i.sku].filter(Boolean).join(' ').toLowerCase();
      return hay.includes(q);
    });
  }, [items, search]);

  const totalQty = Math.round(items.reduce((s, i) => s + (i.outletQuantity ?? i.quantity), 0));
  const lowCount = items.filter((i) => i.lowStock).length;

  if (loading && !items.length) return <LoadingState message="Loading outlet stock…" />;

  return (
    <Animated.ScrollView
      onScroll={onScroll}
      scrollEventThrottle={16}
      style={{ flex: 1, backgroundColor: TRADE_DESK.bg }}
      contentContainerStyle={{ paddingBottom: insets.bottom + BOTTOM_NAV_SCROLL_PAD }}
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
    >
      <DepotDeskHero
        eyebrow="Outlet stock"
        title={branchName}
        subtitle="Sellable on-hand at this outlet godown"
        chip={branchCode}
        onBack={() => navigation.goBack()}
        stats={[
          { label: 'SKUs', value: String(items.length) },
          { label: 'Units', value: String(totalQty) },
          { label: 'Low', value: String(lowCount), alert: lowCount > 0 },
        ]}
      />

      <View style={styles.searchWrap}>
        <MfgIcon name="search" size={18} color={TRADE_DESK.muted} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search product or SKU"
          placeholderTextColor={TRADE_DESK.meta}
          style={styles.searchInput}
          returnKeyType="search"
        />
      </View>

      {filtered.length === 0 ? (
        <DepotEmptyCard
          title={error ? 'Could not load' : search ? 'No matching SKU' : 'No stock at this outlet'}
          hint={error ?? (search ? undefined : 'Stock arrives via approved requests (depot or factory dispatch).')}
        />
      ) : (
        filtered.map((item) => (
          <DepotStockLineCard
            key={item.variantId}
            productName={item.productName}
            variantName={item.variantName}
            sku={item.sku}
            quantity={item.outletQuantity ?? item.quantity}
            lowStock={item.lowStock}
          />
        ))
      )}
    </Animated.ScrollView>
  );
}

const styles = StyleSheet.create({
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: TRADE_DESK.surface,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
  },
  searchInput: { flex: 1, paddingVertical: 11, fontSize: 15, color: TRADE_DESK.text },
});
