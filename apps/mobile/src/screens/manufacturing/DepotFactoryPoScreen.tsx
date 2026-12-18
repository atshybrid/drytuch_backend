import React, { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { manufacturingApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import { useTradeDepotDesk } from '../../lib/depot-context';
import {
  catalogLabel,
  fetchDepotBrandCatalog,
  type DepotCatalogItem,
} from '../../lib/depot-brand-catalog';
import {
  DepotDeskHero,
  DepotEmptyCard,
  DepotFlowSteps,
  DepotInfoBanner,
  DepotPoCard,
  DepotSegRow,
} from '../../components/manufacturing/depot-desk-ui';
import { StockRequestProductCard, type StockRequestProductRow } from '../../components/branch-stock-request-ui';
import { MfgIcon } from '../../components/mfg-icons';
import { LoadingState } from '../../components/ui';
import { BOTTOM_NAV_SCROLL_PAD } from '../../features/nav/bottom-nav-tokens';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { spacing } from '../../theme/design-tokens';
import { TRADE_DESK } from '../../theme/mfg-tokens';

type CartLine = { variantId: string; label: string; qty: number };
type PoRow = {
  id: string;
  poNo: string;
  status: string;
  orderDate?: string;
  totalAmount?: number;
  lines?: Array<{ productName: string; quantityOrdered: number; quantityReceived: number; rate: number }>;
};

type Tab = 'new' | 'orders';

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

export function DepotFactoryPoScreen() {
  const { desk, refresh } = useTradeDepotDesk();
  const legalEntityId = desk?.legalEntity?.id ?? desk?.employee.legalEntityId ?? undefined;
  const insets = useSafeAreaInsets();
  const tabBarPad = insets.bottom + BOTTOM_NAV_SCROLL_PAD;

  const [tab, setTab] = useState<Tab>('new');
  const [loading, setLoading] = useState(true);
  const [catalog, setCatalog] = useState<DepotCatalogItem[]>([]);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [orders, setOrders] = useState<PoRow[]>([]);
  const [openCount, setOpenCount] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    const [payRes, cat] = await Promise.allSettled([
      manufacturingApi.tradeDepotDeskPurchasePayables(),
      legalEntityId ? fetchDepotBrandCatalog(legalEntityId) : Promise.reject(new Error('no entity')),
    ]);
    if (payRes.status === 'fulfilled') {
      const pay = unwrapData<{ openPurchaseOrders?: number; orders?: PoRow[] }>(payRes.value.data);
      setOrders((pay.orders ?? []) as PoRow[]);
      setOpenCount(Number(pay.openPurchaseOrders ?? 0));
    } else {
      setOrders([]);
    }
    if (cat.status === 'fulfilled') setCatalog(cat.value);
    else setCatalog([]);
    setLoading(false);
  }, [legalEntityId]);

  React.useEffect(() => {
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

  const confirmAndSubmit = () => {
    if (!cart.length) {
      Alert.alert('Add items', 'Tap + on the products you need from the main factory.');
      return;
    }
    const preview = cart.map((c) => `· ${c.label} × ${c.qty}`).join('\n');
    Alert.alert(
      'Send to main factory?',
      `${cart.length} SKU · ${totalUnits} units\n\n${preview}\n\nPlant will internal-sale & transfer stock to your depot.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Send order', onPress: () => void submit() },
      ],
    );
  };

  const submit = async () => {
    setSubmitting(true);
    try {
      const res = await manufacturingApi.tradeDepotDeskCreateInterCompanyPo({
        lines: cart.map((c) => ({ variantId: c.variantId, productName: c.label, quantity: c.qty })),
        notes: 'Mobile — factory order',
      });
      const po = unwrapData<{ purchaseOrder?: { poNo?: string } }>(res.data).purchaseOrder;
      setCart([]);
      setTab('orders');
      await refresh();
      await load();
      Alert.alert(
        'Order sent',
        po?.poNo
          ? `${po.poNo} is with the main factory. Track progress under My orders.`
          : 'Main factory will process internal sale & transfer to your depot.',
      );
    } catch (e) {
      Alert.alert('Could not send', e instanceof Error ? e.message : 'Try again');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && !catalog.length && !orders.length) {
    return <LoadingState message="Loading factory orders…" />;
  }

  const listPad = { paddingHorizontal: spacing.lg, paddingBottom: tabBarPad + (tab === 'new' && cart.length ? 88 : 16) };

  return (
    <View style={{ flex: 1, backgroundColor: TRADE_DESK.bg }}>
      <DepotDeskHero
        eyebrow="Child company"
        title="Factory order"
        subtitle="Simple PO to main plant · they bill & transfer FG to your depot"
        chip={desk?.warehouse.code}
        stats={[
          { label: 'Brand SKUs', value: String(catalog.length) },
          { label: 'Open orders', value: String(openCount), alert: openCount > 0 },
        ]}
      />
      <DepotSegRow
        value={tab}
        onChange={setTab}
        options={[
          { id: 'new', label: 'New order' },
          { id: 'orders', label: `My orders (${orders.length})` },
        ]}
      />

      {tab === 'new' ? (
        <>
          <View style={styles.flowWrap}>
            <DepotFlowSteps
              steps={[
                { label: 'You pick SKUs', state: 'active' },
                { label: 'Plant sale + transfer', state: 'todo' },
                { label: 'Depot stock', state: 'todo' },
              ]}
            />
          </View>
          <View style={styles.bannerWrap}>
            <DepotInfoBanner>
              Not a farmer PO — you request FG; main plant bills (internal sale) and transfers to{' '}
              {desk?.warehouse.name ?? 'your depot'}.
            </DepotInfoBanner>
          </View>
          <View style={styles.searchWrap}>
            <MfgIcon name="search" size={18} color={TRADE_DESK.muted} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search brand items"
              placeholderTextColor={TRADE_DESK.meta}
              style={styles.searchInput}
            />
          </View>
          <FlatList
            key="depot-factory-po-grid"
            data={filtered}
            keyExtractor={(item) => item.variantId}
            numColumns={2}
            columnWrapperStyle={styles.catalogRow}
            contentContainerStyle={listPad}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => {
                  setRefreshing(true);
                  void load().finally(() => setRefreshing(false));
                }}
              />
            }
            ListEmptyComponent={
              <DepotEmptyCard title="No brand items" hint="Link FG catalog to this child company on web setup." />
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
        </>
      ) : (
        <FlatList
          key="depot-factory-po-orders"
          data={orders}
          keyExtractor={(po) => po.id}
          contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: tabBarPad, paddingTop: spacing.sm }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void load().finally(() => setRefreshing(false));
              }}
            />
          }
          ListEmptyComponent={
            <DepotEmptyCard title="No orders yet" hint="New order tab — pick SKUs and send to main factory." />
          }
          renderItem={({ item: po }) => {
            const lines = po.lines ?? [];
            const receivedVal = lines.reduce((s, l) => s + l.quantityReceived * l.rate, 0);
            const orderedVal =
              lines.reduce((s, l) => s + l.quantityOrdered * l.rate, 0) || Number(po.totalAmount ?? 0);
            return (
              <View style={{ marginBottom: spacing.md }}>
                <DepotPoCard
                  poNo={po.poNo}
                  status={po.status}
                  orderDate={po.orderDate ? String(po.orderDate).slice(0, 10) : undefined}
                  orderedAmount={orderedVal}
                  receivedAmount={receivedVal}
                  lines={lines}
                />
              </View>
            );
          }}
        />
      )}

      {tab === 'new' && cart.length > 0 ? (
        <View style={[styles.bar, { paddingBottom: tabBarPad }]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.barMeta}>{cart.length} items · {totalUnits} units</Text>
            <Text style={styles.barSub} numberOfLines={1}>
              {cart.map((c) => c.label).join(', ')}
            </Text>
          </View>
          <Pressable onPress={confirmAndSubmit} disabled={submitting} style={styles.barBtn}>
            <Text style={styles.barBtnText}>{submitting ? 'Sending…' : 'Send'}</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flowWrap: { marginHorizontal: spacing.lg, marginTop: spacing.sm, marginBottom: spacing.xs },
  bannerWrap: { marginHorizontal: spacing.lg, marginBottom: spacing.sm },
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
  catalogRow: { gap: spacing.sm, marginBottom: spacing.sm },
  catalogCell: { flex: 1, maxWidth: '50%' },
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    backgroundColor: TRADE_DESK.forestDeep,
  },
  barMeta: { color: '#fff', fontWeight: '800', fontSize: 14 },
  barSub: { color: 'rgba(255,255,255,0.75)', fontSize: 11, marginTop: 2 },
  barBtn: {
    backgroundColor: TRADE_DESK.primary,
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 12,
  },
  barBtnText: { color: TRADE_DESK.primaryDark, fontWeight: '800' },
});
