import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useNavigation, useRoute } from '@react-navigation/native';
import { ActionBar, AiBtn, Btn, Card, CardHeader, Field, Icon, NavHeader, Press, Rise, Screen, T, ToggleRow } from '../components/ui';
import { ProductArt } from '../components/ProductArt';
import { useTheme } from '../theme/ThemeProvider';
import { useApp } from '../store/AppStore';

/** In live mode replace these with POST /api/admin/products/:id/generate-copy | generate-seo | generate-dimensions (Gemini). */
function copyFor(storeKey: string, name: string) {
  if (storeKey === 'home-decor') return `Hand-shaped from soft pipe cleaners, the ${name} keeps its colour for years with no water and no wilting. Every stem is twisted by hand in our Hyderabad studio, so no two pieces are exactly alike. Ships gift-ready in a kraft box.`;
  if (storeKey === 'farm-mill') return `${name}, sourced straight from partner farms in Andhra Pradesh and Telangana. Processed in small batches with no added colour or preservatives, then sealed the same week for freshness.`;
  return `${name} from HexBee's own apiaries and partner farms. Unheated, lightly strained, and lab-tested for purity before every batch is jarred.`;
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function ProductEditorScreen() {
  const { c, store } = useTheme();
  const { products, showToast } = useApp();
  const nav = useNavigation();
  const id: string | undefined = useRoute<any>().params?.id;
  const p = products.find((x) => x.id === id);
  const [f, setF] = useState({
    name: p?.name ?? '', price: String(p?.price ?? ''), compareAt: String(p?.compareAt ?? ''), stock: String(p?.stock ?? ''),
    category: p?.category ?? products[0]?.category ?? '', desc: p ? copyFor(store.key, p.name) : '', seoTitle: '', seoDesc: '',
    active: p?.active ?? true, custom: store.key === 'home-decor',
  });
  const [kw, setKw] = useState<string[]>([]);
  const [dims, setDims] = useState<string[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (v: any) => setF((s) => ({ ...s, [k]: v }));
  const cats = [...new Set(products.map((x) => x.category))];

  const gen = async (k: 'copy' | 'seo' | 'dims') => {
    setBusy(k); await wait(900);
    const name = f.name || 'this piece';
    if (k === 'copy') set('desc')(copyFor(store.key, name));
    if (k === 'seo') { setF((s) => ({ ...s, seoTitle: `${name} | ${store.name}`, seoDesc: `Buy ${name.toLowerCase()} online from ${store.name}. ${store.tagline}, shipped across India with COD available.` })); setKw([name.split(' ').slice(-2).join(' ').toLowerCase(), store.tagline.split(',')[0].toLowerCase(), 'buy online india', 'cod available']); }
    if (k === 'dims') setDims(['0.6 kg', '30', '20', '15']);
    setBusy(null);
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Screen bottomPad={110}>
        <NavHeader title={p ? 'Edit product' : 'New product'} subtitle={p ? p.category : 'Draft · not on store'} />
        <Rise>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -18 }} contentContainerStyle={{ paddingHorizontal: 18, gap: 8 }}>
            {p && [0, 30, 330].map((d, i) => (
              <View key={d} style={styles.img}><ProductArt p={{ ...p, hue: (p.hue + d) % 360 }} />{i === 0 && <View style={[styles.cover, { backgroundColor: c.text }]}><T v="small" color={c.bg} style={{ fontSize: 10 }}>Cover</T></View>}</View>
            ))}
            <Press onPress={() => showToast('Photo picker opens here')} label="Add photo" style={[styles.img, styles.add, { borderColor: c.line, backgroundColor: c.surface }]}><Icon name="plus" size={22} color={c.muted} /></Press>
          </ScrollView>
          <T v="small" style={{ marginTop: 8 }}>{p ? 3 : 0} of 8 photos · drag to reorder · add one video</T>
        </Rise>
        <Card i={1}>
          <Field label="Product name" value={f.name} onChangeText={set('name')} placeholder="e.g. Pastel Mini Flower Pot" />
          <View style={styles.two}><Field label="Price (₹)" value={f.price} onChangeText={set('price')} keyboardType="numeric" /><Field label="Compare-at (₹)" value={f.compareAt} onChangeText={set('compareAt')} keyboardType="numeric" placeholder="Optional" /></View>
          <Field label="Stock" value={f.stock} onChangeText={set('stock')} keyboardType="numeric" />
          <T v="small" style={{ marginTop: 12, marginBottom: 6 }}>Category</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {cats.map((k) => (
              <Press key={k} onPress={() => set('category')(k)} style={[styles.opt, { borderColor: f.category === k ? c.primary : c.line, backgroundColor: f.category === k ? c.primarySoft : c.surface2 }]}>
                <T v="bodyStrong" style={{ fontSize: 12.5 }} color={f.category === k ? c.primaryInk : c.text}>{k}</T>
              </Press>
            ))}
          </View>
          <Field label="Description" value={f.desc} onChangeText={set('desc')} multiline shimmer={busy === 'copy'} right={<AiBtn title={f.desc ? 'Rewrite' : 'Write for me'} loading={busy === 'copy'} onPress={() => gen('copy')} />} />
        </Card>
        <Card i={2}>
          <CardHeader title="Search & Google Shopping" right={<AiBtn title="Generate SEO" loading={busy === 'seo'} onPress={() => gen('seo')} />} />
          <Field label="Meta title" value={f.seoTitle} onChangeText={set('seoTitle')} placeholder="Shown in Google results" shimmer={busy === 'seo'} />
          <Field label="Meta description" value={f.seoDesc} onChangeText={set('seoDesc')} multiline placeholder="Around 150 characters" shimmer={busy === 'seo'} />
          {kw.length > 0 && (
            <Animated.View entering={FadeIn} style={styles.kw}>
              {kw.map((k) => <View key={k} style={[styles.kwI, { backgroundColor: c.surface2 }]}><T v="small" color={c.text}>{k}</T></View>)}
            </Animated.View>
          )}
        </Card>
        <Card i={3}>
          <CardHeader title="Packaging for Delhivery" right={<AiBtn title="Estimate" loading={busy === 'dims'} onPress={() => gen('dims')} />} />
          <View style={styles.dims}>
            {['Weight', 'L cm', 'W cm', 'H cm'].map((k, i) => (
              <View key={k} style={[styles.dim, { backgroundColor: c.surface2 }]}><T v="label" style={{ fontSize: 10 }}>{k}</T><T v="bodyStrong">{dims ? dims[i] : '—'}</T></View>
            ))}
          </View>
        </Card>
        <Card i={4}>
          <ToggleRow first title="Visible on store" body="Hidden products stay in admin but disappear from the shop and feeds." value={f.active} onChange={set('active')} />
          <ToggleRow title="Accept custom orders" body="Customers can upload a reference photo on the product page." value={f.custom} onChange={set('custom')} />
        </Card>
      </Screen>
      <ActionBar><Btn title="Save product" icon="check" style={{ flex: 1 }} onPress={() => { showToast('Product saved'); nav.goBack(); }} /></ActionBar>
    </View>
  );
}

const styles = StyleSheet.create({
  img: { width: 92, height: 92, borderRadius: 18, overflow: 'hidden' },
  add: { borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  cover: { position: 'absolute', left: 6, bottom: 6, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 },
  two: { flexDirection: 'row', gap: 10 },
  opt: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, borderWidth: 1 },
  kw: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  kwI: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  dims: { flexDirection: 'row', gap: 8 },
  dim: { flex: 1, padding: 9, borderRadius: 12, gap: 2 },
});
