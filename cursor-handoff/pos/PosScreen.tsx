/**
 * PosScreen.tsx: step 1, the full-screen item picker.
 * Grid/list toggle, search, category chips, tap to add, tile bounce, cart bar that springs up and counts the total.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, {
  FadeInDown, LinearTransition, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming, Easing,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { ArrowRight, LayoutGrid, List, Search, ShoppingBasket, User, X } from 'lucide-react-native';
import { Press, Seg, T, CountUp, inr } from '../ui';
import { Art, Stepper } from './Art';
import { CATS, Item, usePos } from './store';
import { CustomerSheet } from './CustomerSheet';

function Tile({ it, i, q, onAdd, onSet }: { it: Item; i: number; q: number; onAdd: () => void; onSet: (n: number) => void }) {
  const out = it.q === 0, low = it.q > 0 && it.q <= 5;
  const sc = useSharedValue(1);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: sc.value }] }));
  const bump = () => { sc.value = withSequence(withTiming(1.06, { duration: 90 }), withSpring(1, { damping: 8 })); };
  return (
    <Animated.View entering={FadeInDown.delay(Math.min(i, 8) * 35).springify().damping(16)} style={{ width: '48.5%' }}>
      <Animated.View style={[s.tile, q > 0 && s.tileOn, out && { opacity: 0.55 }, a]}>
        <Pressable
          disabled={out} accessibilityLabel={`${it.n} ${it.z}`}
          onPress={() => { Haptics.selectionAsync(); if (q === 0) { onAdd(); } else { onSet(q + 1); } bump(); }}
        >
          <Art h={it.h} height={84} />
          {(out || low) && <View style={[s.tg, out && { backgroundColor: T.ink }]}><Text style={s.tgTx}>{out ? 'OUT' : `${it.q} LEFT`}</Text></View>}
          {q > 0 && <Animated.View entering={FadeInDown.springify()} style={s.qb}><Text style={s.qbTx}>{q}</Text></Animated.View>}
          <View style={{ padding: 12, paddingTop: 10 }}>
            <Text style={s.nm} numberOfLines={2}>{it.n}</Text>
            <Text style={s.mu}>{it.z}</Text>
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

function Row({ it, i, q, onSet }: { it: Item; i: number; q: number; onSet: (n: number) => void }) {
  const out = it.q === 0, low = it.q > 0 && it.q <= 5;
  return (
    <Animated.View entering={FadeInDown.delay(Math.min(i, 8) * 30).springify()} layout={LinearTransition.springify()} style={[s.irow, q > 0 && s.tileOn, out && { opacity: 0.55 }]}>
      <Art h={it.h} height={54} width={54} radius={15} jar={30} />
      <Pressable disabled={out} style={{ flex: 1 }} onPress={() => onSet(q + 1)}>
        <Text style={s.nm}>{it.n}</Text>
        <Text style={s.mu}>{it.z} · {out ? 'Out of stock' : low ? `${it.q} left` : `${it.q} in stock`}</Text>
      </Pressable>
      <Text style={s.rp}>{inr(it.p)}</Text>
      {q > 0 ? <Stepper q={q} onInc={() => onSet(q + 1)} onDec={() => onSet(q - 1)} /> : (
        <Pressable disabled={out} style={s.addb} onPress={() => onSet(1)}><Text style={{ color: T.surface, fontSize: 20, fontWeight: '700' }}>+</Text></Pressable>
      )}
    </Animated.View>
  );
}

export function CartBar({ onNext }: { onNext: () => void }) {
  const { c } = usePos();
  const insets = useSafeAreaInsets();
  const y = useSharedValue(160);
  const pop = useSharedValue(1);
  useEffect(() => { y.value = withSpring(c.count > 0 ? 0 : 160, { damping: 14, stiffness: 120 }); }, [c.count > 0]);
  useEffect(() => { if (c.count) pop.value = withSequence(withTiming(1.2, { duration: 100 }), withSpring(1, { damping: 7 })); }, [c.count]);
  const bar = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  const bk = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  return (
    <Animated.View style={[s.cart, { bottom: insets.bottom + 14 }, bar]} pointerEvents={c.count ? 'auto' : 'none'}>
      <Animated.View style={[s.basket, bk]}>
        <ShoppingBasket size={24} color="#EAF3EB" />
        <View style={s.cc}><Text style={s.ccTx}>{c.count}</Text></View>
      </Animated.View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: '#EAF3EB', opacity: 0.7, fontSize: 12 }}>{c.count} {c.count === 1 ? 'item' : 'items'}</Text>
        <CountUp to={c.sub} ms={450} style={{ color: '#fff', fontSize: 20, fontWeight: '800' }} />
      </View>
      <Press onPress={onNext} style={s.go}><Text style={s.goTx}>Continue</Text><ArrowRight size={18} color={T.honeyInk} strokeWidth={2.6} /></Press>
    </Animated.View>
  );
}

export function PosScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();
  const { s: st, d, c } = usePos();
  const [mode, setMode] = useState('grid');
  const [cat, setCat] = useState('All');
  const [q, setQ] = useState('');
  const [sheet, setSheet] = useState<null | 'next' | 'pick'>(null);
  const list = useMemo(() => st.items.filter((i) =>
    (cat === 'All' || i.c === cat) && (!q || `${i.n} ${i.z}`.toLowerCase().includes(q.toLowerCase()))), [st.items, cat, q]);
  const set = (id: number, n: number) => d({ t: 'qty', id, q: n });
  const w = st.cust.walkin;

  return (
    <View style={{ flex: 1, backgroundColor: T.bg, paddingTop: insets.top }}>
      <View style={s.hd}>
        <Press onPress={() => navigation.goBack()} style={s.ib}><X size={22} color={T.ink} strokeWidth={2.2} /></Press>
        <View style={{ flex: 1 }}><Text style={s.h1}>New sale</Text><Text style={s.mu}>Vedic Hivery · 20111</Text></View>
        <Press onPress={() => setSheet('pick')} style={s.cchip}>
          <View style={s.cav}>{w ? <User size={16} color={T.leaf} /> : <Text style={s.cavTx}>{st.cust.n[0]}</Text>}</View>
          <Text style={s.cnm} numberOfLines={1}>{w ? 'Walk-in' : st.cust.n}</Text>
        </Press>
      </View>
      <View style={{ paddingHorizontal: 16, paddingBottom: 10 }}>
        <Seg full options={[['sell', 'Sell'], ['bills', 'Bills']]} value="sell" onChange={(v) => v === 'bills' && navigation.navigate('Bills')} />
      </View>
      <View style={s.tools}>
        <View style={s.search}><Search size={20} color={T.muted} /><TextInput value={q} onChangeText={setQ} placeholder="Search items" placeholderTextColor={T.muted} style={s.searchIn} /></View>
        <Pressable style={s.vt} onPress={() => setMode(mode === 'grid' ? 'list' : 'grid')} accessibilityLabel="Toggle grid or list">
          {mode === 'grid' ? <LayoutGrid size={20} color={T.honeyInk} /> : <List size={20} color={T.honeyInk} />}
        </Pressable>
      </View>
      <View style={{ height: 52 }}>
        <FlatList horizontal showsHorizontalScrollIndicator={false} data={CATS} keyExtractor={(x) => x}
          contentContainerStyle={{ paddingHorizontal: 16, gap: 8, paddingBottom: 10 }}
          renderItem={({ item: k }) => (
            <Press onPress={() => setCat(k)} style={[s.chip, cat === k && s.chipOn]}><Text style={[s.chipTx, cat === k && { color: T.surface }]}>{k}</Text></Press>
          )} />
      </View>
      {mode === 'grid' ? (
        <FlatList key="g" numColumns={2} data={list} keyExtractor={(i) => String(i.id)} columnWrapperStyle={{ justifyContent: 'space-between' }}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 140, gap: 10 }} showsVerticalScrollIndicator={false}
          renderItem={({ item, index }) => <Tile it={item} i={index} q={st.cart[item.id] || 0} onAdd={() => set(item.id, 1)} onSet={(n) => set(item.id, n)} />} />
      ) : (
        <FlatList key="l" data={list} keyExtractor={(i) => String(i.id)}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 140, gap: 8 }} showsVerticalScrollIndicator={false}
          renderItem={({ item, index }) => <Row it={item} i={index} q={st.cart[item.id] || 0} onSet={(n) => set(item.id, n)} />} />
      )}
      <CartBar onNext={() => setSheet('next')} />
      <CustomerSheet
        visible={!!sheet} next={sheet === 'next'} onClose={() => setSheet(null)}
        onDone={() => { const n = sheet === 'next'; setSheet(null); if (n) setTimeout(() => navigation.navigate('Review'), 200); }}
      />
    </View>
  );
}

const s = StyleSheet.create({
  hd: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
  h1: { fontSize: 24, fontWeight: '800', color: T.ink, letterSpacing: -0.5 },
  mu: { fontSize: 12, color: T.muted },
  ib: { width: 44, height: 44, borderRadius: 16, borderWidth: 1, borderColor: T.line, backgroundColor: T.surface, alignItems: 'center', justifyContent: 'center' },
  cchip: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: T.line, backgroundColor: T.surface, borderRadius: 16, padding: 5, paddingRight: 12, maxWidth: 150 },
  cav: { width: 32, height: 32, borderRadius: 11, backgroundColor: T.leafSoft, alignItems: 'center', justifyContent: 'center' },
  cavTx: { color: T.leaf, fontWeight: '800' },
  cnm: { fontSize: 13, fontWeight: '700', color: T.ink, flexShrink: 1 },
  tools: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 8 },
  search: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: T.surface, borderWidth: 1, borderColor: T.line, borderRadius: 16, paddingHorizontal: 14, height: 46 },
  searchIn: { flex: 1, color: T.ink, fontSize: 15 },
  vt: { width: 46, height: 46, borderRadius: 16, backgroundColor: T.honey, alignItems: 'center', justifyContent: 'center' },
  chip: { borderWidth: 1, borderColor: T.line, backgroundColor: T.surface, borderRadius: 14, paddingVertical: 8, paddingHorizontal: 14 },
  chipOn: { backgroundColor: T.ink, borderColor: T.ink },
  chipTx: { fontSize: 13, fontWeight: '700', color: T.muted },
  tile: { backgroundColor: T.surface, borderWidth: 1.5, borderColor: T.line, borderRadius: 22, overflow: 'hidden' },
  tileOn: { borderColor: T.honey },
  tg: { position: 'absolute', top: 8, left: 8, backgroundColor: T.bad, borderRadius: 8, paddingVertical: 3, paddingHorizontal: 7 },
  tgTx: { color: '#fff', fontSize: 10, fontWeight: '800', letterSpacing: 0.4 },
  qb: { position: 'absolute', top: 8, right: 8, minWidth: 26, height: 26, borderRadius: 13, backgroundColor: T.honey, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 7 },
  qbTx: { color: T.honeyInk, fontWeight: '800', fontSize: 13 },
  nm: { fontSize: 14, fontWeight: '700', color: T.ink },
  trow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8, minHeight: 36 },
  price: { fontSize: 17, fontWeight: '800', color: T.ink },
  addb: { width: 36, height: 36, borderRadius: 13, backgroundColor: T.ink, alignItems: 'center', justifyContent: 'center' },
  irow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: T.surface, borderWidth: 1.5, borderColor: T.line, borderRadius: 20, padding: 8, paddingRight: 10 },
  rp: { fontSize: 15, fontWeight: '800', color: T.ink },
  cart: { position: 'absolute', left: 12, right: 12, height: 68, borderRadius: 999, backgroundColor: T.dock, flexDirection: 'row', alignItems: 'center', paddingLeft: 12, paddingRight: 8, gap: 12, shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 12 },
  basket: { width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(255,255,255,.1)', alignItems: 'center', justifyContent: 'center' },
  cc: { position: 'absolute', top: -4, right: -4, minWidth: 20, height: 20, borderRadius: 10, backgroundColor: T.honey, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  ccTx: { color: T.honeyInk, fontSize: 11, fontWeight: '800' },
  go: { height: 52, borderRadius: 999, backgroundColor: T.honey, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 6 },
  goTx: { color: T.honeyInk, fontSize: 15, fontWeight: '800' },
});
