import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { manufacturingApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import {
  catalogLabel,
  fetchDepotBrandCatalog,
  type DepotCatalogItem,
} from '../../lib/depot-brand-catalog';
import { StockRequestProductCard, type StockRequestProductRow } from '../branch-stock-request-ui';
import { MfgIcon } from '../mfg-icons';
import { MaterialIcon } from '../material-icon';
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
    lowStock: item.lowStock ?? item.onHand <= 0,
    category: 'All',
  };
}

export function DepotFactoryPoSheet({
  visible,
  onClose,
  legalEntityId,
  depotCode,
  onSent,
}: {
  visible: boolean;
  onClose: () => void;
  legalEntityId?: string;
  depotCode?: string;
  onSent?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [catalog, setCatalog] = useState<DepotCatalogItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    if (!legalEntityId) return;
    setLoading(true);
    try {
      const rows = await fetchDepotBrandCatalog(legalEntityId);
      setCatalog(rows);
    } catch {
      setCatalog([]);
    } finally {
      setLoading(false);
    }
  }, [legalEntityId]);

  useEffect(() => {
    if (visible) {
      setCart([]);
      setSearch('');
      void load();
    }
  }, [visible, load]);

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
    if (submitting) return;
    if (!cart.length) {
      Alert.alert('Add items', 'Tap + on products to request from factory.');
      return;
    }
    setSubmitting(true);
    try {
      const raw = await manufacturingApi.tradeDepotDeskCreateInterCompanyPo({
        lines: cart.map((c) => ({ variantId: c.variantId, productName: c.label, quantity: c.qty })),
        notes: 'Mobile — factory PO from stock',
      });
      const data = unwrapData(raw) as { duplicate?: boolean; message?: string };
      Alert.alert(
        data.duplicate ? 'Already sent' : 'PO sent',
        data.duplicate
          ? (data.message ?? 'Same factory order already exists — not duplicated.')
          : 'Factory will dispatch when the plant fulfils this inter-company order.',
      );
      onSent?.();
      onClose();
    } catch (e) {
      Alert.alert('Failed', e instanceof Error ? e.message : 'Could not create PO');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={{ flex: 1, backgroundColor: TRADE_DESK.bg }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[styles.sheetHead, { paddingTop: insets.top + spacing.sm }]}>
          <View style={styles.sheetHeadRow}>
            <Pressable onPress={onClose} hitSlop={12} style={styles.closeBtn}>
              <MaterialIcon name="close" size={22} color={TRADE_DESK.text} />
            </Pressable>
            <View style={{ flex: 1 }}>
              <Text style={styles.sheetTitle}>Factory PO</Text>
              <Text style={styles.sheetSub}>Deliver to {depotCode ?? 'depot'} · your brand SKUs only</Text>
            </View>
          </View>
          <View style={styles.searchWrap}>
            <MfgIcon name="search" size={18} color={TRADE_DESK.muted} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search items"
              placeholderTextColor={TRADE_DESK.meta}
              style={styles.searchInput}
            />
          </View>
        </View>

        <FlatList
          data={filtered}
          keyExtractor={(item) => item.variantId}
          numColumns={2}
          columnWrapperStyle={styles.catalogRow}
          contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: insets.bottom + (cart.length ? 100 : 24) }}
          ListEmptyComponent={
            <Text style={styles.empty}>
              {loading ? 'Loading brand catalog…' : 'No brand products — link FG to this company on web.'}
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

        {cart.length > 0 ? (
          <View style={[styles.bar, { paddingBottom: insets.bottom + spacing.md }]}>
            <Text style={styles.barMeta}>{cart.length} SKU · {totalUnits} units</Text>
            <Pressable onPress={() => void submit()} disabled={submitting} style={styles.barBtn}>
              <Text style={styles.barBtnText}>{submitting ? 'Sending…' : 'Send to factory'}</Text>
            </Pressable>
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheetHead: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: TRADE_DESK.border,
    backgroundColor: TRADE_DESK.surface,
  },
  sheetHeadRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: spacing.sm },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: TRADE_DESK.heroBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetTitle: { fontSize: 18, fontWeight: '800', color: TRADE_DESK.text },
  sheetSub: { fontSize: 12, color: TRADE_DESK.muted, marginTop: 2 },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: TRADE_DESK.bg,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
  },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 15, color: TRADE_DESK.text },
  catalogRow: { gap: spacing.sm, marginBottom: spacing.sm },
  catalogCell: { flex: 1, maxWidth: '50%' },
  empty: { textAlign: 'center', color: TRADE_DESK.muted, padding: 32 },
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
  barMeta: { flex: 1, color: '#fff', fontWeight: '700', fontSize: 14 },
  barBtn: {
    backgroundColor: TRADE_DESK.primary,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
  },
  barBtnText: { color: TRADE_DESK.primaryDark, fontWeight: '800' },
});
