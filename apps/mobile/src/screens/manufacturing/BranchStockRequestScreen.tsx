import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { RouteProp, useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { manufacturingApi } from '../../lib/api';
import { useBranch } from '../../lib/branch-context';
import { useFgCatalog } from '../../lib/use-fg-catalog';
import { unwrapData } from '../../lib/unwrap';
import {
  LowStockCarousel,
  StockRequestCatalogHeader,
  StockRequestCategoryChips,
  StockRequestProductCard,
  StockRequestQtySheet,
  StockRequestStickyAppBar,
  StockRequestReviewSheet,
  StockRequestStickyBar,
  type StockRequestProductRow,
  type StockRequestReviewLine,
} from '../../components/branch-stock-request-ui';
import { speakStockRequestReview, stopCafeSpeech } from '../../lib/cafe-speak';
import { TRADE_DESK } from '../../components/branch-trade-dashboard-ui';
import { TradeDeskSafeScreen } from '../../components/trade-desk-safe-screen';
import { spacing } from '../../theme/design-tokens';
import { BOTTOM_NAV_SCROLL_PAD, footerAboveTabBar } from '../../features/nav/bottom-nav-tokens';
import { LoadingState } from '../../components/ui';
import type { BranchStackParamList } from '../../navigation/types';
import type { StockItem } from './stock/stock-types';

type CartLine = { variantId: string; qty: number };

function categoryLabel(kind?: string, productName?: string): string {
  const k = kind?.trim();
  if (k === 'FINISHED_GOOD') return 'Finished goods';
  if (k) return k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  const first = (productName ?? '').split(/\s+/)[0];
  return first && first.length > 2 ? first : 'Other';
}

type StockRequestScreenProps = { embedded?: boolean };

export function BranchStockRequestScreen({ embedded = false }: StockRequestScreenProps) {
  const { branch } = useBranch();
  const navigation = useNavigation();
  const route = useRoute<RouteProp<BranchStackParamList, 'BranchStockRequest'>>();
  const insets = useSafeAreaInsets();
  const tabBarPad = embedded ? footerAboveTabBar(insets.bottom) : insets.bottom;
  const stickyBarHeight = 88;
  const { catalog, loading: catalogLoading } = useFgCatalog(branch?.id);
  const [stockItems, setStockItems] = useState<StockItem[]>([]);
  const [threshold, setThreshold] = useState(10);
  const [loadingStock, setLoadingStock] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [filter, setFilter] = useState('');
  const [category, setCategory] = useState('All');
  const [saving, setSaving] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const submitLock = React.useRef(false);
  const [sheet, setSheet] = useState<{ variantId: string; title: string; subtitle?: string } | null>(null);
  const [sheetQty, setSheetQty] = useState('');

  const loadStock = useCallback(async () => {
    if (!branch) return;
    setLoadingStock(true);
    try {
      const res = await manufacturingApi.branchStock(branch.id);
      const stock = unwrapData<{
        items?: StockItem[];
        lowStockThreshold?: number;
      }>(res.data);
      setStockItems(stock.items ?? []);
      setThreshold(Number(stock.lowStockThreshold ?? 10));
    } catch {
      setStockItems([]);
    } finally {
      setLoadingStock(false);
    }
  }, [branch]);

  useFocusEffect(
    useCallback(() => {
      void loadStock();
    }, [loadStock]),
  );

  useFocusEffect(
    useCallback(() => {
      const seed = route.params?.seedCart;
      if (seed?.length) {
        setCart(seed);
      }
    }, [route.params?.seedCart]),
  );

  const stockMap = useMemo(() => new Map(stockItems.map((s) => [s.variantId, s])), [stockItems]);
  const catalogMap = useMemo(() => new Map(catalog.map((c) => [c.variantId, c])), [catalog]);

  const products: StockRequestProductRow[] = useMemo(() => {
    const rows: StockRequestProductRow[] = [];
    const seen = new Set<string>();
    for (const c of catalog) {
      const st = stockMap.get(c.variantId);
      const stockQty = st?.quantity ?? 0;
      const lowStock = st?.lowStock ?? stockQty < threshold;
      rows.push({
        variantId: c.variantId,
        productName: c.productName,
        variantName: c.variantName || undefined,
        sku: c.sku,
        imageUrl: st?.imageUrl,
        stockQty,
        lowStock,
        category: categoryLabel(st?.productKind, c.productName),
      });
      seen.add(c.variantId);
    }
    for (const st of stockItems) {
      if (seen.has(st.variantId)) continue;
      rows.push({
        variantId: st.variantId,
        productName: st.productName,
        variantName: st.variantName,
        sku: null,
        imageUrl: st.imageUrl,
        stockQty: st.quantity,
        lowStock: Boolean(st.lowStock ?? st.quantity < threshold),
        category: categoryLabel(st.productKind, st.productName),
      });
    }
    return rows.sort((a, b) => a.productName.localeCompare(b.productName));
  }, [catalog, stockItems, stockMap, threshold]);

  const categories = useMemo(() => {
    const set = new Set(products.map((p) => p.category));
    return ['All', ...Array.from(set).sort()];
  }, [products]);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return products.filter((p) => {
      if (category !== 'All' && p.category !== category) return false;
      if (!q) return true;
      return (
        p.productName.toLowerCase().includes(q) ||
        (p.variantName?.toLowerCase().includes(q) ?? false) ||
        (p.sku?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [products, filter, category]);

  const lowItems = useMemo(() => products.filter((p) => p.lowStock), [products]);

  const cartQty = (variantId: string) => cart.find((l) => l.variantId === variantId)?.qty ?? 0;

  const addSuggestedToCart = (variantId: string, qty: number) => {
    const cur = cartQty(variantId);
    setQty(variantId, cur > 0 ? cur + qty : qty);
  };

  const bumpQty = (variantId: string, delta: number) => {
    setCart((rows) => {
      const i = rows.findIndex((r) => r.variantId === variantId);
      const cur = i >= 0 ? rows[i].qty : 0;
      const next = cur + delta;
      if (next <= 0) return rows.filter((r) => r.variantId !== variantId);
      if (i >= 0) return rows.map((r, idx) => (idx === i ? { ...r, qty: next } : r));
      return [...rows, { variantId, qty: next }];
    });
  };

  const setQty = (variantId: string, qty: number) => {
    if (qty <= 0) {
      setCart((rows) => rows.filter((r) => r.variantId !== variantId));
      return;
    }
    setCart((rows) => {
      const i = rows.findIndex((r) => r.variantId === variantId);
      if (i >= 0) return rows.map((r, idx) => (idx === i ? { ...r, qty } : r));
      return [...rows, { variantId, qty }];
    });
  };

  const openSheet = (p: StockRequestProductRow) => {
    setSheet({
      variantId: p.variantId,
      title: p.productName,
      subtitle: p.variantName,
    });
    setSheetQty(String(cartQty(p.variantId) || ''));
  };

  const totalUnits = cart.reduce((s, l) => s + l.qty, 0);

  const reviewLines: StockRequestReviewLine[] = useMemo(
    () =>
      cart.map((l) => {
        const item = catalogMap.get(l.variantId);
        const st = stockMap.get(l.variantId);
        return {
          variantId: l.variantId,
          productName: item?.productName ?? st?.productName ?? 'Product',
          variantName: item?.variantName ?? st?.variantName,
          quantity: l.qty,
        };
      }),
    [cart, catalogMap, stockMap],
  );

  const reviewSpokenKey = React.useRef<string | null>(null);

  const reviewCartKey = useMemo(
    () => cart.map((l) => `${l.variantId}:${l.qty}`).join('|'),
    [cart],
  );

  useEffect(() => {
    if (!reviewOpen || !reviewLines.length) return;
    if (reviewSpokenKey.current === reviewCartKey) return;
    reviewSpokenKey.current = reviewCartKey;
    void speakStockRequestReview(
      reviewLines.map((l) => ({ productName: l.productName, quantity: l.quantity })),
      totalUnits,
    );
  }, [reviewOpen, reviewCartKey, reviewLines, totalUnits]);

  const speakStockSummary = () => {
    void speakStockRequestReview(
      reviewLines.map((l) => ({ productName: l.productName, quantity: l.quantity })),
      totalUnits,
    );
  };

  const submit = async () => {
    if (!branch || !cart.length || submitLock.current || saving) return;
    stopCafeSpeech();
    submitLock.current = true;
    setSaving(true);
    try {
      const lines = reviewLines.map((l) => ({
        variantId: l.variantId,
        productName: l.productName,
        variantName: l.variantName || undefined,
        quantity: l.quantity,
      }));
      const res = await manufacturingApi.createBranchStockRequest(branch.id, { lines });
      const data = unwrapData(res) as { duplicate?: boolean; message?: string };
      reviewSpokenKey.current = null;
      setCart([]);
      setReviewOpen(false);
      Alert.alert(
        data.duplicate ? 'Already sent' : 'Request sent',
        data.duplicate
          ? (data.message ?? 'Same stock request was already submitted.')
          : 'Central warehouse will approve and dispatch your stock.',
        [{ text: 'OK', onPress: () => { if (!embedded) navigation.goBack(); } }],
      );
    } catch (e) {
      Alert.alert('Failed', e instanceof Error ? e.message : 'Could not send request');
    } finally {
      setSaving(false);
      submitLock.current = false;
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadStock();
    setRefreshing(false);
  };

  if ((catalogLoading && !catalog.length) || (loadingStock && !products.length)) {
    return <LoadingState message="Loading products…" />;
  }

  const listHeader = (
    <>
      <StockRequestCategoryChips categories={categories} active={category} onChange={setCategory} />
      {!filter.trim() ? (
        <LowStockCarousel
          items={lowItems}
          threshold={threshold}
          cartQty={cartQty}
          onAddSuggested={addSuggestedToCart}
          onOpenQty={(p) => openSheet(p)}
        />
      ) : null}
      <StockRequestCatalogHeader
        count={filtered.length}
        query={filter}
        subtitle="Only finished goods linked to this branch company's brand(s). Request sends to HQ / company depot."
      />
    </>
  );

  const Root = embedded ? View : TradeDeskSafeScreen;
  return (
    <Root style={{ flex: 1, backgroundColor: TRADE_DESK.bg }}>
      <StockRequestStickyAppBar
        branchName={branch?.name ?? 'Branch'}
        search={filter}
        onSearchChange={setFilter}
        onBack={embedded ? undefined : () => navigation.goBack()}
        title={embedded ? 'Request from HQ' : 'Request stock'}
      />
      <FlatList
        data={filtered}
        keyExtractor={(item) => item.variantId}
        numColumns={2}
        columnWrapperStyle={styles.catalogRow}
        contentContainerStyle={{
          paddingHorizontal: spacing.lg,
          paddingBottom: tabBarPad + (cart.length ? stickyBarHeight + 16 : BOTTOM_NAV_SCROLL_PAD),
          flexGrow: 1,
        }}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} tintColor={TRADE_DESK.forest} />
        }
        ListHeaderComponent={listHeader}
        ListEmptyComponent={
          <Text style={{ color: TRADE_DESK.muted, textAlign: 'center', padding: 24 }}>
            No products match your search.
          </Text>
        }
        renderItem={({ item }) => (
          <View style={styles.catalogCell}>
            <StockRequestProductCard
              item={item}
              threshold={threshold}
              requestQty={cartQty(item.variantId)}
              onIncrement={() => bumpQty(item.variantId, 1)}
              onDecrement={() => bumpQty(item.variantId, -1)}
              onLongPress={() => openSheet(item)}
            />
          </View>
        )}
      />

      <StockRequestStickyBar
        itemCount={cart.length}
        totalUnits={totalUnits}
        saving={saving}
        onSend={() => setReviewOpen(true)}
        bottomInset={tabBarPad}
      />

      <StockRequestReviewSheet
        visible={reviewOpen}
        lines={reviewLines}
        saving={saving}
        onClose={() => !saving && setReviewOpen(false)}
        onConfirm={submit}
        onSpeakSummary={speakStockSummary}
      />

      <StockRequestQtySheet
        visible={Boolean(sheet)}
        title={sheet?.title ?? ''}
        subtitle={sheet?.subtitle}
        qty={sheetQty}
        onQty={setSheetQty}
        onClose={() => setSheet(null)}
        onSave={() => {
          if (!sheet) return;
          const n = Math.max(0, Math.floor(Number(sheetQty) || 0));
          setQty(sheet.variantId, n);
          setSheet(null);
        }}
      />
    </Root>
  );
}

const styles = StyleSheet.create({
  catalogRow: { gap: spacing.sm },
  catalogCell: { flex: 1, maxWidth: '50%' },
});
