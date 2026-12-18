/**
 * PosScreen.tsx: step 1, the full-screen item picker.
 * Grid/list toggle, search, category chips, tap to add, tile bounce, cart bar that springs up and counts the total.
 */
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { useFocusEffect, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import { Alert, FlatList, InteractionManager, Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, {
  FadeInDown, LinearTransition, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming, Easing,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { BranchTabParamList } from '../../navigation/types';
import { InlineBarcodeScanner } from '../../components/sales/inline-barcode-scanner';
import { normalizeBarcodeScan, resolveVariantForScan } from './pos-barcode-resolve';
import { usePosBridge } from './pos-bridge';
import { LayoutGrid, List, Scan, Search, X } from './pos-icons';
import { Press, T, inr } from '../../ui/pos-primitives';
import { PosCartBar } from '../../components/sales/pos-cart-bar';
import { Art, Stepper } from './Art';
import { Item, WALKIN, usePos } from './store';
import { posCategories } from './pos-catalog';
import { CustomerSheet } from './CustomerSheet';
import { BulkEditModal } from '../../components/sales-ui';
import { PosLotPickerSheet } from '../../components/sales/pos-lot-picker';
import type { OutletLotOption } from '../../screens/manufacturing/sales/sale-types';
import {
  cartLinesForVariant,
  cartQtyForVariant,
  catalogProductForVariant,
  enrichLotsWithPosItems,
  findPosLineForBatch,
  lotsForVariantSelection,
  type PosPickerLot,
  resolvePosItemForLot,
  shelfItems,
  variantBatchCount,
} from './pos-batch-utils';
import { splitPosCatalogDisplayName } from '../../lib/stock-display';
import { posFeedback } from './pos-feedback';
import { playPosScanBeep, playPosScanErrorBeep } from './pos-scan-beep';
import { usePosStepFeedback } from './use-pos-step-feedback';

export type PosStackParamList = {
  PosHome: { changeCustomer?: boolean } | undefined;
  Review: undefined;
  UpiCollect: undefined;
  Print: undefined;
  Bills: undefined;
};

function Tile({
  it,
  i,
  q,
  batchCount,
  onAdd,
  onSet,
  onBulk,
}: {
  it: Item;
  i: number;
  q: number;
  batchCount: number;
  onAdd: () => void;
  onSet: (n: number) => void;
  onBulk: () => void;
}) {
  const out = it.q === 0, low = it.q > 0 && it.q <= 5;
  const sc = useSharedValue(1);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: sc.value }] }));
  const bump = () => { sc.value = withSequence(withTiming(1.06, { duration: 90 }), withSpring(1, { damping: 8 })); };
  return (
    <Animated.View entering={FadeInDown.delay(Math.min(i, 8) * 35).springify().damping(16)} style={{ width: '48.5%' }}>
      <Animated.View style={[s.tile, q > 0 && s.tileOn, out && { opacity: 0.55 }, a]}>
        <Pressable
          disabled={out}
          accessibilityLabel={`${it.n} ${it.z}`}
          onPress={() => {
            if (q === 0) onAdd();
            else onSet(q + 1);
            bump();
          }}
          onLongPress={() => {
            if (!out) onBulk();
          }}
          delayLongPress={320}
        >
          <Art h={it.h} tile imageUri={it.imageUrl} />
          {batchCount > 1 ? (
            <View style={s.batchTag}>
              <Text style={s.batchTx}>{batchCount} batches</Text>
            </View>
          ) : null}
          {(out || low) && <View style={[s.tg, out && { backgroundColor: T.ink }]}><Text style={s.tgTx}>{out ? 'OUT' : `${it.q} LEFT`}</Text></View>}
          {q > 0 && <Animated.View entering={FadeInDown.springify()} style={s.qb}><Text style={s.qbTx}>{q}</Text></Animated.View>}
          <View style={{ padding: 12, paddingTop: 10 }}>
            <Text style={s.nm} numberOfLines={2}>{it.n}</Text>
            <Text style={s.mu} numberOfLines={1}>{it.packLabel ?? ''}</Text>
            <View style={s.trow}>
              <Text style={s.price}>{inr(it.p)}</Text>
              {q > 0 ? <Stepper q={q} onInc={() => onSet(q + 1)} onDec={() => onSet(q - 1)} /> : <View style={s.addb}><Text style={{ color: T.surface, fontSize: 20, fontWeight: '700' }}>+</Text></View>}
            </View>
          </View>
        </Pressable>
      </Animated.View>
    </Animated.View>
  );
}

function Row({
  it,
  i,
  q,
  batchCount,
  onAdd,
  onSet,
  onBulk,
}: {
  it: Item;
  i: number;
  q: number;
  batchCount: number;
  onAdd: () => void;
  onSet: (n: number) => void;
  onBulk: () => void;
}) {
  const out = it.q === 0, low = it.q > 0 && it.q <= 5;
  return (
    <Animated.View entering={FadeInDown.delay(Math.min(i, 8) * 30).springify()} layout={LinearTransition.springify()} style={[s.irow, q > 0 && s.tileOn, out && { opacity: 0.55 }]}>
      <Art h={it.h} height={54} width={54} radius={15} jar={30} imageUri={it.imageUrl} />
      <Pressable
        disabled={out}
        style={{ flex: 1 }}
        onPress={() => (q === 0 ? onAdd() : onSet(q + 1))}
        onLongPress={() => {
          if (!out) onBulk();
        }}
        delayLongPress={320}
      >
        <Text style={s.nm}>{it.n}</Text>
        <Text style={s.mu}>
          {batchCount > 1 ? `${batchCount} batches · ` : ''}
          {it.packLabel ? `${it.packLabel} · ` : ''}
          {out ? 'Out of stock' : low ? `${it.q} left` : `${it.q} in stock`}
        </Text>
      </Pressable>
      <Text style={s.rp}>{inr(it.p)}</Text>
      {q > 0 ? <Stepper q={q} onInc={() => onSet(q + 1)} onDec={() => onSet(q - 1)} /> : (
        <Pressable disabled={out} style={s.addb} onPress={onAdd}><Text style={{ color: T.surface, fontSize: 20, fontWeight: '700' }}>+</Text></Pressable>
      )}
    </Animated.View>
  );
}

/** @deprecated import PosCartBar from components/sales/pos-cart-bar */
export const CartBar = PosCartBar;

function itemMatchesQuery(it: Item, raw: string) {
  const code = normalizeBarcodeScan(raw);
  if (!code) return true;
  const q = code.toLowerCase();
  const barcode = it.barcode?.trim() ?? '';
  const bLower = barcode.toLowerCase();
  const sku = (it.searchSku ?? it.z).trim().toLowerCase();
  if (barcode && (barcode === code || bLower === q || bLower.includes(q))) return true;
  if (sku && (sku === q || sku.includes(q))) return true;
  return it.n.toLowerCase().includes(q);
}

export function PosScreen({ navigation }: any) {
  const route = useRoute<RouteProp<PosStackParamList, 'PosHome'>>();
  const insets = useSafeAreaInsets();
  const bridge = usePosBridge();
  const tabNav = useNavigation<BottomTabNavigationProp<BranchTabParamList>>();
  const leavePos = () => {
    const parent = navigation.getParent();
    if (parent?.canGoBack()) {
      parent.goBack();
      return;
    }
    tabNav.navigate('BranchHome');
  };
  const { s: st, d, c } = usePos();
  const CATS = useMemo(() => posCategories(st.items), [st.items]);
  const [mode, setMode] = useState('grid');
  const [cat, setCat] = useState('All');
  const [q, setQ] = useState('');
  const [scanOpen, setScanOpen] = useState(false);
  const [sheet, setSheet] = useState<null | 'next' | 'pick'>(null);
  const [bulk, setBulk] = useState<{ id: number; title: string; qty: string; stockCap: number } | null>(null);
  const [lotPick, setLotPick] = useState<{
    productName: string;
    lots: PosPickerLot[];
    mode: 'add' | 'bulk';
    variantId: string;
    highlightBatchId?: string;
  } | null>(null);
  const [lotSheetVisible, setLotSheetVisible] = useState(false);

  const lotPresentTokenRef = useRef(0);
  const pendingCustomerAfterLotRef = useRef(false);

  const closeLotPicker = useCallback(() => {
    lotPresentTokenRef.current += 1;
    setLotSheetVisible(false);
  }, []);

  const goToReview = useCallback(() => {
    if (c.count <= 0) {
      Alert.alert('Cart empty', 'Add at least one item to continue.');
      return;
    }
    setSheet(null);
    navigation.navigate('Review');
    void posFeedback('tap');
  }, [c.count, navigation]);

  const openCustomerStep = useCallback(() => {
    void posFeedback('step');
    setSheet('next');
  }, []);

  const clearPosOverlays = useCallback(() => {
    lotPresentTokenRef.current += 1;
    pendingCustomerAfterLotRef.current = false;
    setSheet(null);
    setLotSheetVisible(false);
    setLotPick(null);
    setBulk(null);
    setScanOpen(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (route.params?.changeCustomer) {
        navigation.setParams({ changeCustomer: undefined });
        d({ t: 'cust', c: WALKIN });
        setSheet('next');
      }
      return () => {
        Keyboard.dismiss();
        clearPosOverlays();
      };
    }, [route.params?.changeCustomer, navigation, clearPosOverlays, d]),
  );

  const presentLotPicker = useCallback(
    (pick: {
      productName: string;
      lots: OutletLotOption[];
      mode: 'add' | 'bulk';
      variantId: string;
      highlightBatchId?: string;
    }) => {
      lotPresentTokenRef.current += 1;
      const lots = enrichLotsWithPosItems(st.items, pick.variantId, pick.lots);
      setLotPick({ ...pick, lots });
      setLotSheetVisible(true);
    },
    [st.items],
  );

  const handleLotPickerDismissed = useCallback(() => {
    setLotPick(null);
    if (pendingCustomerAfterLotRef.current) {
      pendingCustomerAfterLotRef.current = false;
      openCustomerStep();
    }
  }, [openCustomerStep]);

  usePosStepFeedback();

  const list = useMemo(
    () =>
      shelfItems(st.items).filter((i) => (cat === 'All' || i.c === cat) && itemMatchesQuery(i, q)),
    [st.items, cat, q],
  );
  const setQty = useCallback(
    (id: number, n: number) => {
      d({ t: 'qty', id, q: n });
    },
    [d],
  );

  const addItemId = useCallback(
    (id: number, delta = 1, opts?: { quiet?: boolean }) => {
      const it = st.items.find((i) => i.id === id);
      if (!it || it.q <= 0) return false;
      const cur = st.cart[id] ?? 0;
      const next = Math.min(it.q, cur + delta);
      if (next === cur) return false;
      setQty(id, next);
      if (!opts?.quiet) void posFeedback('tap');
      return true;
    },
    [st.cart, st.items, setQty],
  );

  const openBulkForItem = useCallback(
    (it: Item) => {
      const product = catalogProductForVariant(bridge.catalog, it.variantId);
      const lots = lotsForVariantSelection(it.variantId, st.items, bridge.catalog);
      if (openLotPicker(it.variantId, splitPosCatalogDisplayName(product?.name ?? it.n).title, 'bulk')) {
        return;
      }
      setBulk({
        id: it.id,
        title: it.batchLabel ? `${it.n} · Batch ${it.batchLabel}` : it.n,
        qty: String(st.cart[it.id] ?? 1),
        stockCap: it.q,
      });
    },
    [bridge.catalog, st.cart, st.items],
  );

  const setVariantCartQty = useCallback(
    (variantId: string, target: number) => {
      const cur = cartQtyForVariant(st.items, st.cart, variantId);
      if (target === cur) return;
      if (target < cur) {
        let drop = cur - target;
        const lines = cartLinesForVariant(st.items, st.cart, variantId);
        for (const line of [...lines].reverse()) {
          if (drop <= 0) break;
          const take = Math.min(drop, line.q);
          setQty(line.item.id, line.q - take);
          drop -= take;
        }
        return;
      }
      const shelf = st.items.find((i) => i.variantId === variantId && !i.catalogHidden);
      if (!shelf) return;
      const lots = lotsForVariantSelection(variantId, st.items, bridge.catalog);
      if (lots.length > 1) {
        const lines = cartLinesForVariant(st.items, st.cart, variantId);
        const add = target - cur;
        if (lines.length === 1 && add > 0) {
          const line = lines[0];
          setQty(line.item.id, Math.min(line.item.q, line.q + add));
          void posFeedback('tap');
          return;
        }
        if (lines.length > 1 && add > 0) {
          const product = catalogProductForVariant(bridge.catalog, variantId);
          const { title } = splitPosCatalogDisplayName(product?.name ?? shelf.n);
          presentLotPicker({
            productName: title,
            lots,
            mode: 'bulk',
            variantId,
          });
          return;
        }
        if (cur === 0) {
          const product = catalogProductForVariant(bridge.catalog, variantId);
          const { title } = splitPosCatalogDisplayName(product?.name ?? shelf.n);
          presentLotPicker({
            productName: title,
            lots,
            mode: 'add',
            variantId,
          });
        }
        return;
      }
      const line =
        (lots[0]
          ? findPosLineForBatch(st.items, variantId, lots[0].productionBatchId)
          : undefined) ??
        st.items.find((i) => i.variantId === variantId && !i.catalogHidden);
      if (!line) return;
      const add = target - cur;
      const next = Math.min(line.q, (st.cart[line.id] ?? 0) + add);
      setQty(line.id, next);
      void posFeedback('tap');
    },
    [bridge.catalog, presentLotPicker, setQty, st.cart, st.items],
  );

  const tryAddItem = useCallback(
    (it: Item) => {
      const product = catalogProductForVariant(bridge.catalog, it.variantId);
      const { title } = splitPosCatalogDisplayName(product?.name ?? it.n);
      if (openLotPicker(it.variantId, title, 'add')) return;
      const lots = lotsForVariantSelection(it.variantId, st.items, bridge.catalog);
      const line =
        (lots[0]
          ? findPosLineForBatch(st.items, it.variantId, lots[0].productionBatchId)
          : undefined) ?? it;
      addItemId(line.id);
    },
    [addItemId, bridge.catalog, openLotPicker, st.items],
  );

  const setLotCartQty = useCallback(
    (variantId: string, lot: PosPickerLot, qty: number) => {
      const item = resolvePosItemForLot(st.items, variantId, lot);
      if (!item) {
        Alert.alert('Batch not found', 'Refresh stock and try again.');
        return;
      }
      const cap = Math.max(0, Math.floor(item.q));
      const next = Math.min(cap, Math.max(0, Math.floor(qty)));
      setQty(item.id, next);
      void posFeedback('tap');
    },
    [setQty, st.items],
  );

  const openLotPicker = useCallback(
    (
      variantId: string,
      productName: string,
      mode: 'add' | 'bulk',
      highlightBatchId?: string,
    ) => {
      const lots = lotsForVariantSelection(variantId, st.items, bridge.catalog);
      if (lots.length <= 1) return false;
      presentLotPicker({ productName, lots, mode, variantId, highlightBatchId });
      return true;
    },
    [bridge.catalog, presentLotPicker, st.items],
  );

  const addVariantToCart = useCallback(
    (variantId: string, preferredBatchId?: string) => {
      const lots = lotsForVariantSelection(variantId, st.items, bridge.catalog);
      const product = catalogProductForVariant(bridge.catalog, variantId);
      const shelf = st.items.find((i) => i.variantId === variantId && !i.catalogHidden);
      const { title } = splitPosCatalogDisplayName(product?.name ?? shelf?.n ?? 'Product');

      if (lots.length > 1) {
        presentLotPicker({
          productName: title,
          lots,
          mode: 'add',
          variantId,
          highlightBatchId: preferredBatchId,
        });
        return true;
      }

      if (preferredBatchId) {
        const item = findPosLineForBatch(st.items, variantId, preferredBatchId);
        if (item && item.q > 0) {
          addItemId(item.id);
          return true;
        }
      }

      const line =
        (lots[0]
          ? findPosLineForBatch(st.items, variantId, lots[0].productionBatchId)
          : undefined) ??
        st.items.find((i) => i.variantId === variantId && !i.catalogHidden);
      if (!line || line.q <= 0) return false;
      addItemId(line.id);
      return true;
    },
    [addItemId, bridge.catalog, presentLotPicker, st.items],
  );

  const saveBulk = () => {
    if (!bulk) return;
    const n = Math.min(bulk.stockCap, Math.max(0, parseInt(bulk.qty, 10) || 0));
    setQty(bulk.id, n);
    setBulk(null);
    void posFeedback('success');
  };

  const lastScanKey = useRef('');
  const lastScanAt = useRef(0);

  const onBarcodeScanned = useCallback(
    (value: string) => {
      const code = normalizeBarcodeScan(value);
      if (!code) return;

      const now = Date.now();
      const scanKey = code.toLowerCase();
      if (scanKey === lastScanKey.current && now - lastScanAt.current < 1400) {
        return;
      }
      lastScanKey.current = scanKey;
      lastScanAt.current = now;

      const resolved = resolveVariantForScan(bridge.catalog, st.items, code);
      if (!resolved) {
        setQ(code);
        const filtered = shelfItems(st.items).filter((i) => itemMatchesQuery(i, code));
        if (filtered.length === 1 && filtered[0].q > 0) {
          tryAddItem(filtered[0]);
          setQ('');
          void playPosScanBeep();
          return;
        }
        Alert.alert('Not found', 'No product matches this barcode or label.');
        void playPosScanErrorBeep();
        return;
      }

      const product = catalogProductForVariant(bridge.catalog, resolved.variantId);
      const shelf = st.items.find((i) => i.variantId === resolved.variantId && !i.catalogHidden);
      const outOfStock = !(shelf && shelf.q > 0) && !st.items.some(
        (i) => i.variantId === resolved.variantId && i.q > 0,
      );
      if (outOfStock) {
        Alert.alert('Out of stock', splitPosCatalogDisplayName(product?.name ?? shelf?.n ?? 'Item').title);
        void playPosScanErrorBeep();
        return;
      }

      const { title } = splitPosCatalogDisplayName(
        product?.name ?? resolved.shelfItem?.n ?? shelf?.n ?? 'Product',
      );
      const lots = lotsForVariantSelection(resolved.variantId, st.items, bridge.catalog);
      if (lots.length > 1) {
        setScanOpen(false);
        presentLotPicker({
          productName: title,
          lots,
          mode: 'add',
          variantId: resolved.variantId,
          highlightBatchId: resolved.preferredBatchId,
        });
        setQ('');
        void playPosScanBeep();
        return;
      }

      const ok = addVariantToCart(resolved.variantId, resolved.preferredBatchId);
      if (ok) {
        setQ('');
        void playPosScanBeep();
      } else {
        Alert.alert('Out of stock', title);
        void playPosScanErrorBeep();
      }
    },
    [
      addVariantToCart,
      bridge.catalog,
      presentLotPicker,
      st.items,
      tryAddItem,
    ],
  );

  return (
    <View style={{ flex: 1, backgroundColor: T.bg, paddingTop: insets.top }}>
      <View style={s.hd}>
        <Press onPress={leavePos} style={s.ib}><X size={22} color={T.ink} strokeWidth={2.2} /></Press>
        <View style={s.search}>
          <Search size={18} color={T.muted} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Name, SKU or barcode"
            placeholderTextColor={T.muted}
            style={s.searchIn}
            returnKeyType="search"
            clearButtonMode="while-editing"
          />
          <Pressable
            onPress={() => setScanOpen((o) => !o)}
            hitSlop={8}
            accessibilityLabel="Scan barcode"
            style={[s.scanBtn, scanOpen && s.scanBtnOn]}
          >
            <Scan size={22} color={scanOpen ? T.honeyInk : T.leaf} />
          </Pressable>
        </View>
        <Pressable style={s.vt} onPress={() => setMode(mode === 'grid' ? 'list' : 'grid')} accessibilityLabel="Toggle grid or list">
          {mode === 'grid' ? <LayoutGrid size={20} color={T.honeyInk} /> : <List size={20} color={T.honeyInk} />}
        </Pressable>
      </View>
      <InlineBarcodeScanner
        active={scanOpen}
        onScanned={onBarcodeScanned}
        onClose={() => setScanOpen(false)}
        hint="One beep = one item — wait before scanning same code again"
        sameCodeCooldownMs={1400}
        minGapMs={550}
      />
      <View style={{ height: 52 }}>
        <FlatList horizontal showsHorizontalScrollIndicator={false} data={CATS} keyExtractor={(x) => x}
          contentContainerStyle={{ paddingHorizontal: 16, gap: 8, paddingBottom: 10 }}
          renderItem={({ item: k }) => (
            <Press onPress={() => setCat(k)} style={[s.chip, cat === k && s.chipOn]}><Text style={[s.chipTx, cat === k && { color: T.surface }]}>{k}</Text></Press>
          )} />
      </View>
      {mode === 'grid' ? (
        <FlatList key="g" numColumns={2} data={list} keyExtractor={(i) => String(i.id)} columnWrapperStyle={{ justifyContent: 'space-between' }}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 100, gap: 10 }} showsVerticalScrollIndicator={false}
          renderItem={({ item, index }) => (
            <Tile
              it={item}
              i={index}
              q={cartQtyForVariant(st.items, st.cart, item.variantId)}
              batchCount={variantBatchCount(bridge.catalog, item.variantId, st.items)}
              onAdd={() => tryAddItem(item)}
              onSet={(n) => setVariantCartQty(item.variantId, n)}
              onBulk={() => openBulkForItem(item)}
            />
          )} />
      ) : (
        <FlatList key="l" data={list} keyExtractor={(i) => String(i.id)}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 100, gap: 8 }} showsVerticalScrollIndicator={false}
          renderItem={({ item, index }) => (
            <Row
              it={item}
              i={index}
              q={cartQtyForVariant(st.items, st.cart, item.variantId)}
              batchCount={variantBatchCount(bridge.catalog, item.variantId, st.items)}
              onAdd={() => tryAddItem(item)}
              onSet={(n) => setVariantCartQty(item.variantId, n)}
              onBulk={() => openBulkForItem(item)}
            />
          )} />
      )}
      <PosCartBar
        hidden={lotSheetVisible || sheet != null}
        onNext={() => {
          if (c.count <= 0) {
            Alert.alert('Cart empty', 'Add at least one item to continue.');
            return;
          }
          if (lotSheetVisible || lotPick) {
            pendingCustomerAfterLotRef.current = true;
            closeLotPicker();
            return;
          }
          openCustomerStep();
        }}
      />
      <CustomerSheet
        visible={sheet != null}
        next={sheet === 'next'}
        onClose={() => setSheet(null)}
        onAdvanceToReview={sheet === 'next' ? goToReview : undefined}
        onDone={() => setSheet(null)}
      />
      <BulkEditModal
        visible={Boolean(bulk)}
        title={bulk?.title ?? ''}
        qty={bulk?.qty ?? '1'}
        rate={String(st.items.find((i) => i.id === bulk?.id)?.p ?? 0)}
        onQty={(v) => bulk && setBulk({ ...bulk, qty: v })}
        onRate={() => {}}
        showRate={false}
        onClose={() => setBulk(null)}
        onSave={saveBulk}
      />
      {lotPick ? (
        <PosLotPickerSheet
          visible={lotSheetVisible}
          variantId={lotPick.variantId}
          items={st.items}
          cart={st.cart}
          productName={lotPick.productName}
          lots={lotPick.lots}
          title={lotPick.mode === 'bulk' ? 'Update batch qty' : 'Select batch number'}
          highlightBatchId={lotPick.highlightBatchId}
          onQtyChange={(lot, qty) => {
            setLotCartQty(lotPick.variantId, lot, qty);
          }}
          onClose={closeLotPicker}
          onDismissed={handleLotPickerDismissed}
          onDone={() => void posFeedback('success')}
        />
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  hd: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 8,
  },
  mu: { fontSize: 12, color: T.muted },
  ib: { width: 44, height: 44, borderRadius: 16, borderWidth: 1, borderColor: T.line, backgroundColor: T.surface, alignItems: 'center', justifyContent: 'center' },
  search: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 16,
    paddingHorizontal: 12,
    height: 44,
    minWidth: 0,
  },
  searchIn: { flex: 1, color: T.ink, fontSize: 15, paddingVertical: 0, minWidth: 0 },
  scanBtn: { padding: 6, borderRadius: 10 },
  scanBtnOn: { backgroundColor: T.leaf },
  vt: { width: 44, height: 44, borderRadius: 16, backgroundColor: T.honey, alignItems: 'center', justifyContent: 'center' },
  chip: { borderWidth: 1, borderColor: T.line, backgroundColor: T.surface, borderRadius: 14, paddingVertical: 8, paddingHorizontal: 14 },
  chipOn: { backgroundColor: T.ink, borderColor: T.ink },
  chipTx: { fontSize: 13, fontWeight: '700', color: T.muted },
  tile: { backgroundColor: T.surface, borderWidth: 1.5, borderColor: T.line, borderRadius: 22, overflow: 'hidden' },
  tileOn: { borderColor: T.honey },
  batchTag: {
    position: 'absolute',
    top: 8,
    left: 8,
    maxWidth: '72%',
    backgroundColor: T.leafSoft,
    borderRadius: 8,
    paddingVertical: 3,
    paddingHorizontal: 7,
    borderWidth: 1,
    borderColor: T.leaf,
  },
  batchTx: { color: T.leaf, fontSize: 10, fontWeight: '800' },
  tg: { position: 'absolute', top: 8, right: 8, backgroundColor: T.bad, borderRadius: 8, paddingVertical: 3, paddingHorizontal: 7 },
  tgTx: { color: '#fff', fontSize: 10, fontWeight: '800', letterSpacing: 0.4 },
  qb: { position: 'absolute', top: 8, right: 8, minWidth: 26, height: 26, borderRadius: 13, backgroundColor: T.honey, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 7 },
  qbTx: { color: T.honeyInk, fontWeight: '800', fontSize: 13 },
  nm: { fontSize: 14, fontWeight: '700', color: T.ink },
  trow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8, minHeight: 36 },
  price: { fontSize: 17, fontWeight: '800', color: T.ink },
  addb: { width: 36, height: 36, borderRadius: 13, backgroundColor: T.ink, alignItems: 'center', justifyContent: 'center' },
  irow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: T.surface, borderWidth: 1.5, borderColor: T.line, borderRadius: 20, padding: 8, paddingRight: 10 },
  rp: { fontSize: 15, fontWeight: '800', color: T.ink },
});
