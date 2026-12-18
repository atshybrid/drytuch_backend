// OWNER · Store-menu modules: Coupons, Categories, Banners, Suppliers, Shipping, Team & roles.
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { AiBtn, Btn, Card, CardHeader, Field, IconBtn, NavHeader, Note, Pill, Press, Rise, Screen, Switch, T } from '../components/ui';
import { ActionRow, Avatar, IconTile, ListRow, RoleBadge, Thumb } from '../components/blocks';
import { useTheme } from '../theme/ThemeProvider';
import { useApp } from '../store/AppStore';
import { COUPONS, PICKUPS } from '../data/sample';
import { formatMobile, Role, ROLES } from '../lib/roles';
import { api, USE_SAMPLE } from '../api/client';
import { withAlpha } from '../theme/color';

/** Animated usage bar. */
function Meter({ pct }: { pct: number }) {
  const { c } = useTheme();
  const w = useSharedValue(0);
  useEffect(() => { w.value = withDelay(200, withTiming(pct, { duration: 900 })); }, [pct]);
  const a = useAnimatedStyle(() => ({ width: `${w.value * 100}%` }));
  return <View style={{ height: 6, borderRadius: 9, backgroundColor: c.surface2, overflow: 'hidden' }}><Animated.View style={[{ height: '100%', borderRadius: 9, backgroundColor: c.primary }, a]} /></View>;
}

/* ---------- Coupons: ticket cards with usage meter + active switch ---------- */
export function CouponsScreen() {
  const { c, fonts } = useTheme();
  const { showToast } = useApp();
  const [on, setOn] = useState(COUPONS.map((x) => x.active));
  return (
    <Screen>
      <NavHeader title="Coupons" subtitle="Validated at checkout" right={<IconBtn name="plus" label="New coupon" onPress={() => showToast('New coupon form')} />} />
      {COUPONS.map((cp, i) => (
        <Rise key={cp.code} i={i} style={StyleSheet.flatten([styles.ticket, { backgroundColor: c.surface, borderColor: c.line, opacity: on[i] ? 1 : 0.55 }])}>
          <View style={[styles.ticketL, { backgroundColor: c.primarySoft, borderRightColor: c.line }]}>
            <Text style={{ color: c.primaryInk, fontFamily: fonts.display, fontSize: 22 }}>{cp.value}</Text>
            <T v="label" color={c.primaryInk} style={{ fontSize: 10 }}>{cp.unit}</T>
          </View>
          <View style={{ flex: 1, padding: 12, gap: 6 }}>
            <View style={styles.between}><T v="mono" style={{ fontSize: 15 }}>{cp.code}</T><Switch value={on[i]} label={`Coupon ${cp.code}`} onChange={(v) => setOn(on.map((x, j) => (j === i ? v : x)))} /></View>
            <T v="small">{cp.detail}</T>
            <Meter pct={cp.limit ? cp.used / cp.limit : 0.35} />
            <T v="small">{cp.used} used{cp.limit ? ` of ${cp.limit}` : ''}</T>
          </View>
        </Rise>
      ))}
    </Screen>
  );
}

/* ---------- Categories: API list + product-derived fallback ---------- */
export function CategoriesScreen() {
  const { products, showToast } = useApp();
  const [apiCats, setApiCats] = useState<Array<{ id: string; name: string; productCount?: number }>>([]);
  const [loading, setLoading] = useState(!USE_SAMPLE);

  useEffect(() => {
    if (USE_SAMPLE) return;
    let cancelled = false;
    void (async () => {
      try {
        const res = await api.categories();
        const rows = (res.categories ?? []) as Array<Record<string, unknown>>;
        if (!cancelled) {
          setApiCats(
            rows.map((c) => ({
              id: String(c.id ?? c.slug ?? c.name),
              name: String(c.name ?? 'Category'),
              productCount: Number(
                c.productCount ?? (c._count as { products?: number } | undefined)?.products ?? 0,
              ),
            })),
          );
        }
      } catch (e) {
        if (!cancelled) {
          showToast(e instanceof Error ? e.message.slice(0, 100) : 'Could not load categories');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [showToast]);

  const fromProducts = [...new Set(products.map((p) => p.category))].filter(Boolean);
  const displayCats =
    apiCats.length > 0
      ? apiCats.map((c) => ({ key: c.id, name: c.name, count: c.productCount ?? products.filter((p) => p.category === c.name).length }))
      : fromProducts.map((k) => ({ key: k, name: k, count: products.filter((p) => p.category === k).length }));

  const [seo, setSeo] = useState<Record<string, boolean>>({});
  useEffect(() => {
    setSeo(Object.fromEntries(displayCats.map((k, i) => [k.key, i % 3 !== 1])));
  }, [displayCats.length]);

  return (
    <Screen>
      <NavHeader
        title="Categories"
        subtitle={loading ? 'Loading…' : `${displayCats.length} categories`}
        right={<IconBtn name="plus" label="New category" onPress={() => showToast('New category form')} />}
      />
      <Card>
        {displayCats.length === 0 ? (
          <T v="small" style={{ padding: 12 }}>{loading ? 'Loading categories…' : 'No categories yet — add products on web or here.'}</T>
        ) : (
          displayCats.map((k, i) => {
            const sample = products.find((p) => p.category === k.name);
            return (
              <ListRow
                key={k.key}
                first={i === 0}
                left={sample ? <Thumb p={sample} /> : <IconTile name="layers" tone="primary" />}
                title={k.name}
                subtitle={`${k.count} product${k.count === 1 ? '' : 's'}`}
                right={
                  seo[k.key] ? (
                    <Pill tone="ok" label="SEO ready" />
                  ) : (
                    <AiBtn
                      title="SEO"
                      onPress={() => {
                        setSeo({ ...seo, [k.key]: true });
                        showToast(`SEO generated for ${k.name}`);
                      }}
                    />
                  )
                }
              />
            );
          })
        )}
      </Card>
    </Screen>
  );
}

/* ---------- Banners: live preview in brand colors + schedule + switch ---------- */
export function BannersScreen() {
  const { c, fonts } = useTheme();
  const { showToast } = useApp();
  const data = [
    { t: 'Festive gifting is here', s: 'Free shipping above ₹1,000', place: 'Home hero', when: '1 Nov – 20 Nov', on: true },
    { t: 'New arrivals this week', s: 'Fresh from the studio', place: 'Shop top strip', when: 'Always on', on: true },
    { t: 'Diwali sale', s: 'Up to 20% off', place: 'Home hero', when: 'Ended 25 Oct', on: false },
  ];
  const [on, setOn] = useState(data.map((d) => d.on));
  return (
    <Screen>
      <NavHeader title="Banners" subtitle="Homepage promo slots" right={<IconBtn name="plus" label="New banner" onPress={() => showToast('Banner editor')} />} />
      {data.map((b, i) => (
        <Rise key={b.t} i={i} style={StyleSheet.flatten([styles.bnr, { backgroundColor: c.surface, borderColor: c.line, opacity: on[i] ? 1 : 0.6 }])}>
          <LinearGradient colors={[c.primary, c.primaryDeep]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.art}>
            <View style={[styles.glow, { backgroundColor: withAlpha(c.accent, 0.5) }]} />
            <Text style={{ color: c.onPrimary, fontFamily: fonts.display, fontSize: 20 }}>{b.t}</Text>
            <Text style={{ color: c.onPrimary, opacity: 0.85, fontFamily: fonts.body, fontSize: 12 }}>{b.s}</Text>
          </LinearGradient>
          <View style={{ paddingHorizontal: 14 }}>
            <ActionRow first title={b.place} body={b.when}><Switch value={on[i]} label="Banner active" onChange={(v) => setOn(on.map((x, j) => (j === i ? v : x)))} /></ActionRow>
          </View>
        </Rise>
      ))}
    </Screen>
  );
}

/* ---------- Suppliers: dropship vendors with portal status ---------- */
export function SuppliersScreen() {
  const { showToast } = useApp();
  const data = [['Sri Lakshmi Crafts', 'Ameerpet, Hyderabad · 500016', '4 products · 3 paid orders to pack'], ['Kala Handworks', 'Vijayawada · 520010', '2 products · nothing pending']];
  return (
    <Screen>
      <NavHeader title="Suppliers" subtitle="Dropship vendors & pickups" right={<IconBtn name="plus" label="Add supplier" onPress={() => showToast('Add supplier form')} />} />
      {data.map(([n, a, s], i) => (
        <Card key={n} i={i}>
          <ListRow first left={<Avatar name={n} />} title={n} subtitle={a} />
          <ActionRow title={s} body="Signs in at /supplier with mobile + PIN and only sees paid orders to pack."><Pill tone="ok" label="Portal on" /></ActionRow>
        </Card>
      ))}
    </Screen>
  );
}

/* ---------- Shipping (owner): Delhivery status, pickups, pincode check ---------- */
export function ShippingScreen() {
  const { showToast } = useApp();
  const [pin, setPin] = useState('500032');
  const [res, setRes] = useState('Prepaid and COD available · 2–3 days from Gachibowli.');
  return (
    <Screen>
      <NavHeader title="Shipping" subtitle="Delhivery B2C" />
      <Card>
        <ListRow first left={<IconTile name="truck" tone="dark" size={36} />} title="Delhivery" subtitle="Live mode · token verified today" right={<Pill tone="ok" icon="check" label="OK" />} />
        <View style={styles.btns}>
          <Btn title="Verify token" kind="secondary" small style={{ flex: 1 }} onPress={() => showToast('Token verified')} />
          <Btn title="Sync pickups" kind="secondary" small style={{ flex: 1 }} onPress={() => showToast('Pickup locations synced')} />
        </View>
      </Card>
      <Card i={1}>
        <CardHeader title="Pickup locations" />
        {PICKUPS.map((p, i) => <ListRow key={p.key} first={i === 0} left={<IconTile name="map-pin" />} title={p.name} subtitle={p.sub} right={i === 0 ? <Pill tone="primary" label="Default" /> : null} />)}
      </Card>
      <Card i={2}>
        <CardHeader title="Check a pincode" />
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
          <Field label="Pincode" value={pin} onChangeText={(v) => setPin(v.replace(/\D/g, '').slice(0, 6))} keyboardType="numeric" />
          <Btn title="Check" small onPress={() => setRes(/^\d{6}$/.test(pin) ? `${pin}: Prepaid and COD available · ${pin.startsWith('5') ? '2–3' : '4–6'} days` : 'Enter a 6-digit pincode.')} />
        </View>
        <T v="small" style={{ marginTop: 8 }}>{res}</T>
      </Card>
    </Screen>
  );
}

/* ---------- Team & roles: list members, invite by mobile with a role ---------- */
export function TeamScreen() {
  const { c } = useTheme();
  const { showToast, team, addMember } = useApp();
  const [f, setF] = useState({ name: '', mobile: '' });
  const [role, setRole] = useState<Role>('ops');
  const invite = async () => {
    const m = f.mobile.replace(/\D/g, '');
    if (!f.name.trim()) return showToast('Add their name first');
    if (m.length !== 10) return showToast('Enter a 10-digit mobile number');
    if (team.some((t) => t.mobile === m)) return showToast('That number is already on the team');
    try {
      if (!USE_SAMPLE) {
        if (role === 'ca') {
          await api.inviteAccountant({ name: f.name.trim(), mobile: m });
        } else {
          showToast(
            'Order manager & packer roles: run manual_store_mobile_roles.sql on the DB, then assign STORE_OPERATIONS or FULFILLMENT on the web team screen.',
          );
          return;
        }
      }
      addMember({ name: f.name.trim(), mobile: m, role, mpin: null, hasMpin: false });
      setF({ name: '', mobile: '' });
      showToast(`Invite sent to ${formatMobile(m)} as ${ROLES[role].label}`);
    } catch { showToast('Could not send the invite. Try again.'); }
  };
  return (
    <Screen>
      <NavHeader title="Team & roles" subtitle="Who can sign in to this store" />
      <Card>
        {team.map((a, i) => <ListRow key={a.mobile} first={i === 0} left={<Avatar name={a.name} size="sm" />} title={a.name} subtitle={formatMobile(a.mobile)} right={<RoleBadge role={a.role} />} />)}
      </Card>
      <Card i={1}>
        <CardHeader title="Add a team member" />
        <Field label="Name" value={f.name} onChangeText={(v) => setF({ ...f, name: v })} placeholder="Full name" />
        <Field label="Mobile number" value={f.mobile} onChangeText={(v) => setF({ ...f, mobile: v.replace(/\D/g, '').slice(0, 10) })} keyboardType="phone-pad" placeholder="10 digits · used to sign in" />
        <T v="label" style={{ marginTop: 14, marginBottom: 8 }}>Role</T>
        <View style={{ gap: 8 }}>
          {(['ops', 'packer', 'ca'] as Role[]).map((k) => {
            const on = role === k;
            return (
              <Press key={k} onPress={() => setRole(k)} label={ROLES[k].label} style={[styles.rolec, { borderColor: on ? c.primary : c.line, backgroundColor: on ? c.primarySoft : c.surface }]}>
                <T v="bodyStrong" color={on ? c.primaryInk : c.text}>{ROLES[k].label}</T>
                <T v="small">{ROLES[k].desc}</T>
              </Press>
            );
          })}
        </View>
        <Btn title="Send invite by SMS" style={{ marginTop: 14 }} onPress={invite} />
        <Note tone="info" icon="shield" title="First sign-in" body="They sign in with this number and an OTP, then create their own MPIN." />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  ticket: { flexDirection: 'row', borderRadius: 20, borderWidth: 1, overflow: 'hidden', marginTop: 10 },
  ticketL: { width: 92, alignItems: 'center', justifyContent: 'center', borderRightWidth: 2, borderStyle: 'dashed', paddingVertical: 12 },
  bnr: { borderRadius: 20, borderWidth: 1, overflow: 'hidden', marginTop: 10 },
  art: { height: 110, padding: 16, justifyContent: 'flex-end', overflow: 'hidden' },
  glow: { position: 'absolute', right: -40, top: -50, width: 160, height: 160, borderRadius: 80 },
  btns: { flexDirection: 'row', gap: 8, marginTop: 14 },
  rolec: { padding: 12, borderRadius: 14, borderWidth: 1.5, gap: 3 },
});
