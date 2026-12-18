import React, { useMemo, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BigHeader, Chips, Icon, Pill, Press, SearchBox, Switch, T } from '../components/ui';
import { ProductArt } from '../components/ProductArt';
import { EmptyState, Thumb } from '../components/blocks';
import { useTheme } from '../theme/ThemeProvider';
import { useApp } from '../store/AppStore';
import { formatINR } from '../lib/orders';
import type { Product } from '../data/sample';

export default function ProductsScreen() {
  const { c, fonts } = useTheme();
  const { products, toggleProduct, showToast, refresh } = useApp();
  const nav = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const { width: screenW } = useWindowDimensions();
  const gridPad = 18;
  const gridGap = 10;
  /** numColumns + flex:1 on cells stretches rows to full viewport — use fixed width (same as POS grid). */
  const gridColW = Math.floor((screenW - gridPad * 2 - gridGap) / 2);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('All');
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [pulling, setPulling] = useState(false);
  const onPull = async () => {
    setPulling(true);
    try {
      await refresh();
    } finally {
      setPulling(false);
    }
  };
  const cats = ['All', ...new Set(products.map((p) => p.category))];
  const list = useMemo(() => products.filter((p) => (cat === 'All' || p.category === cat) && p.name.toLowerCase().includes(q.trim().toLowerCase())), [products, cat, q]);
  const toggle = (p: Product) => { toggleProduct(p.id); showToast(p.active ? 'Hidden from store' : 'Now live on store'); };

  const header = (
    <View>
      <BigHeader title="Products" subtitle={`${products.length} products · ${products.filter((p) => p.active).length} live`}
        right={
          <View style={[styles.vt, { backgroundColor: c.surface2 }]}>
            {(['grid', 'list'] as const).map((k) => (
              <Press key={k} onPress={() => setView(k)} label={`${k} view`} style={[styles.vtb, view === k ? { backgroundColor: c.surface } : null]}>
                <Icon name={k === 'grid' ? 'grid' : 'list'} size={17} color={view === k ? c.text : c.muted} />
              </Press>
            ))}
          </View>
        } />
      <SearchBox value={q} onChange={setQ} placeholder="Search products" />
      <Chips items={cats.map((k) => ({ key: k, label: k, count: k === 'All' ? products.length : products.filter((p) => p.category === k).length }))} value={cat} onChange={setCat} />
      <View style={{ height: 8 }} />
    </View>
  );

  const stock = (p: Product) => (p.stock === 0 ? <Pill tone="bad" label="Out of stock" /> : p.stock <= 5 ? <Pill tone="warn" label={`${p.stock} left`} /> : null);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <FlatList
        key={view}
        data={list}
        numColumns={view === 'grid' ? 2 : 1}
        columnWrapperStyle={view === 'grid' ? [styles.gridRow, { gap: gridGap, alignItems: 'flex-start' }] : undefined}
        contentContainerStyle={{ paddingTop: insets.top + 6, paddingHorizontal: 18, paddingBottom: 140 + insets.bottom }}
        keyExtractor={(p) => p.id}
        ListHeaderComponent={header}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <EmptyState
            icon="box"
            title={products.length === 0 ? 'Loading store catalog…' : 'No products found'}
            body={
              products.length === 0
                ? 'Pull down to refresh. If empty, run pnpm dev:api and check Wi‑Fi / adb reverse to your Mac.'
                : 'Try another name or category.'
            }
          />
        }
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={() => void onPull()} />}
        renderItem={({ item: p }) => (
          <View style={view === 'grid' ? [styles.gridCell, { width: gridColW, marginBottom: gridGap }] : styles.listCell}>
            {view === 'grid' ? (
              <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.line }]}>
                <Press
                  onPress={() => nav.navigate('ProductEditor', { id: p.id })}
                  label={`Edit ${p.name}`}
                  haptic={false}
                  style={{ width: '100%' }}
                >
                  <ProductArt p={p} />
                  <View style={{ position: 'absolute', left: 8, top: 8 }}>{stock(p)}</View>
                </Press>
                <View style={{ padding: 12, gap: 6 }}>
                  <T v="bodyStrong" numberOfLines={2} style={{ fontSize: 13, minHeight: 34 }}>{p.name}</T>
                  <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
                    <T v="money" style={{ fontSize: 16 }}>{formatINR(p.price)}</T>
                    {p.compareAt ? <Text style={{ fontFamily: fonts.body, fontSize: 12, color: c.muted, textDecorationLine: 'line-through' }}>{formatINR(p.compareAt)}</Text> : null}
                  </View>
                  <View style={styles.prow}><T v="small">{p.active ? 'Live' : 'Hidden'} · {p.stock}</T><Switch value={p.active} onChange={() => toggle(p)} label="Show on store" /></View>
                </View>
              </View>
            ) : (
              <View style={[styles.row, { backgroundColor: c.surface, borderColor: c.line }]}>
                <Press onPress={() => nav.navigate('ProductEditor', { id: p.id })} label={`Edit ${p.name}`}><Thumb p={p} size={52} /></Press>
                <View style={{ flex: 1 }}><T v="bodyStrong" numberOfLines={1}>{p.name}</T><T v="small">{formatINR(p.price)} · stock {p.stock} · {p.category}</T></View>
                <Switch value={p.active} onChange={() => toggle(p)} label="Show on store" />
              </View>
            )}
          </View>
        )}
      />
      <Animated.View entering={ZoomIn.delay(200).springify()} style={[styles.fab, { bottom: insets.bottom + 96 }]}>
        <Press onPress={() => nav.navigate('ProductEditor', {})} label="Add product" style={[styles.fabIn, { backgroundColor: c.primary, shadowColor: c.primary }]}>
          <Icon name="plus" size={26} color={c.onPrimary} />
        </Press>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  vt: { flexDirection: 'row', padding: 3, borderRadius: 12 },
  vtb: { width: 34, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  gridRow: { marginBottom: 10 },
  gridCell: { marginBottom: 0 },
  listCell: { marginBottom: 10, width: '100%' },
  card: { borderWidth: 1, borderRadius: 20, overflow: 'hidden', width: '100%' },
  prow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 18, borderWidth: 1 },
  thumb: { width: 52, height: 52, borderRadius: 13, overflow: 'hidden' },
  fab: { position: 'absolute', right: 20 },
  fabIn: { width: 58, height: 58, borderRadius: 20, alignItems: 'center', justifyContent: 'center', shadowOpacity: 0.4, shadowRadius: 16, shadowOffset: { width: 0, height: 10 }, elevation: 6 },
});
