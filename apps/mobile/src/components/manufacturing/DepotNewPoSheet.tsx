import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcon } from '../material-icon';
import { manufacturingApi } from '../../lib/api';
import {
  catalogLabel,
  fetchDepotBrandCatalog,
  mergeDepotOnHand,
  type DepotCatalogItem,
} from '../../lib/depot-brand-catalog';
import { unwrapData } from '../../lib/unwrap';
import { formatInr } from '../../lib/format';
import { spacing } from '../../theme/design-tokens';
import { TRADE_DESK } from '../../theme/mfg-tokens';

type CartLine = { variantId: string; label: string; qty: number; rate: number };

export function DepotNewPoSheet({
  visible,
  onClose,
  legalEntityId,
  buyerName,
  factoryName,
  prefillLow,
  initialCart,
  onSent,
}: {
  visible: boolean;
  onClose: () => void;
  legalEntityId?: string;
  buyerName?: string;
  factoryName?: string;
  /** When true, pre-fill qty for low / out SKUs (min gap heuristic). */
  prefillLow?: boolean;
  /** SKUs picked on Stock screen before opening this sheet. */
  initialCart?: Array<{ variantId: string; label: string; qty: number }>;
  onSent?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [catalog, setCatalog] = useState<DepotCatalogItem[]>([]);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!legalEntityId) return;
    setLoading(true);
    try {
      const [cat, stockRes] = await Promise.all([
        fetchDepotBrandCatalog(legalEntityId),
        manufacturingApi.tradeDepotDeskStock(),
      ]);
      const stock = unwrapData<{ items?: Array<{ variantId: string; quantity: number; lowStock?: boolean }> }>(
        stockRes.data,
      );
      const merged = mergeDepotOnHand(cat, stock.items ?? []);
      setCatalog(merged);
      if (initialCart?.length) {
        setCart(initialCart.map((c) => ({ ...c, rate: 0 })));
      } else if (prefillLow) {
        const lines: CartLine[] = [];
        for (const item of merged) {
          const min = 60;
          const gap = Math.max(0, min - item.onHand);
          if (gap > 0) {
            lines.push({ variantId: item.variantId, label: catalogLabel(item), qty: gap, rate: 0 });
          }
        }
        setCart(lines);
      } else {
        setCart([]);
      }
    } catch {
      setCatalog([]);
    } finally {
      setLoading(false);
    }
  }, [legalEntityId, prefillLow, initialCart]);

  useEffect(() => {
    if (visible) void load();
  }, [visible, load]);

  const cartQty = (id: string) => cart.find((c) => c.variantId === id)?.qty ?? 0;

  const bump = (item: DepotCatalogItem, delta: number) => {
    setCart((prev) => {
      const existing = prev.find((l) => l.variantId === item.variantId);
      if (!existing) {
        return delta > 0 ? [...prev, { variantId: item.variantId, label: catalogLabel(item), qty: delta, rate: 0 }] : prev;
      }
      const qty = existing.qty + delta;
      if (qty <= 0) return prev.filter((l) => l.variantId !== item.variantId);
      return prev.map((l) => (l.variantId === item.variantId ? { ...l, qty } : l));
    });
  };

  const skuCount = cart.length;
  const totalUnits = cart.reduce((s, c) => s + c.qty, 0);

  const submit = async () => {
    if (!cart.length) {
      Alert.alert('Add items', 'Use + to set quantities for the plant PO.');
      return;
    }
    setSaving(true);
    try {
      await manufacturingApi.tradeDepotDeskCreateInterCompanyPo({
        lines: cart.map((c) => ({ variantId: c.variantId, productName: c.label, quantity: c.qty })),
        notes: 'Mobile — new PO to plant',
      });
      setCart([]);
      Alert.alert('PO sent', 'Same PO tracks on Purchase — plant bills & transfers, then you record inward here.');
      onSent?.();
      onClose();
    } catch (e) {
      Alert.alert('Failed', e instanceof Error ? e.message : 'Could not create PO');
    } finally {
      setSaving(false);
    }
  };

  const subtitle = useMemo(() => {
    const a = buyerName ?? 'Your company';
    const b = factoryName ?? 'Main plant';
    return `${a} → ${b}`;
  }, [buyerName, factoryName]);

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[styles.sheet, { paddingTop: insets.top + spacing.sm, paddingBottom: insets.bottom + spacing.md }]}>
        <View style={styles.head}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>New PO to plant</Text>
            <Text style={styles.sub}>{subtitle}</Text>
          </View>
          <Pressable onPress={onClose} hitSlop={12}>
            <MaterialIcon name="close" size={24} color={TRADE_DESK.text} />
          </Pressable>
        </View>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: spacing.lg }}>
          {loading ? (
            <Text style={styles.muted}>Loading catalog…</Text>
          ) : (
            catalog.map((item) => {
              const q = cartQty(item.variantId);
              const meta = `${item.variantName ?? item.sku ?? 'SKU'} · depot ${item.onHand}`;
              return (
                <View key={item.variantId} style={styles.row}>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={styles.rowName}>{catalogLabel(item)}</Text>
                    <Text style={styles.rowMeta}>{meta}</Text>
                  </View>
                  <View style={styles.stepper}>
                    <Pressable onPress={() => bump(item, -1)} style={styles.stepBtn}>
                      <Text style={styles.stepBtnText}>−</Text>
                    </Pressable>
                    <Text style={styles.stepVal}>{q}</Text>
                    <Pressable onPress={() => bump(item, 1)} style={styles.stepBtn}>
                      <Text style={styles.stepBtnText}>+</Text>
                    </Pressable>
                  </View>
                </View>
              );
            })
          )}
        </ScrollView>
        <View style={styles.footer}>
          <View>
            <Text style={styles.footerMeta}>
              {skuCount} SKU{skuCount === 1 ? '' : 's'} · {totalUnits} units
            </Text>
            <Text style={styles.footerHint}>Rates set by plant on internal sale</Text>
          </View>
          <Text style={styles.footerTotal}>{formatInr(0)}</Text>
        </View>
        <Pressable
          onPress={() => void submit()}
          disabled={saving || !cart.length}
          style={[styles.sendBtn, (!cart.length || saving) && styles.sendBtnOff]}
        >
          <Text style={styles.sendBtnText}>{saving ? 'Sending…' : 'Send PO to plant'}</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: TRADE_DESK.bg },
  head: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.md,
  },
  title: { fontSize: 22, fontWeight: '800', color: TRADE_DESK.text },
  sub: { fontSize: 13, color: TRADE_DESK.muted, marginTop: 4 },
  muted: { color: TRADE_DESK.muted, paddingVertical: spacing.lg },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 14,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
  },
  rowName: { fontSize: 15, fontWeight: '700', color: TRADE_DESK.text },
  rowMeta: { fontSize: 12, color: TRADE_DESK.muted, marginTop: 4 },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    borderRadius: 10,
    overflow: 'hidden',
  },
  stepBtn: { paddingHorizontal: 12, paddingVertical: 8, backgroundColor: TRADE_DESK.surfaceMuted },
  stepBtnText: { fontSize: 18, fontWeight: '700', color: TRADE_DESK.text },
  stepVal: { minWidth: 36, textAlign: 'center', fontSize: 16, fontWeight: '800' },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  footerMeta: { fontSize: 13, fontWeight: '700', color: TRADE_DESK.text },
  footerHint: { fontSize: 11, color: TRADE_DESK.muted, marginTop: 2 },
  footerTotal: { fontSize: 22, fontWeight: '800', color: TRADE_DESK.text },
  sendBtn: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    backgroundColor: TRADE_DESK.primary,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
  },
  sendBtnOff: { opacity: 0.45 },
  sendBtnText: { fontSize: 16, fontWeight: '800', color: TRADE_DESK.primaryDark },
});
