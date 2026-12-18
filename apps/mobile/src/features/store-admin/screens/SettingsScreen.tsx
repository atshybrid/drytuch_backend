import React, { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition, useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { ActionBar, Btn, Field, Icon, IconName, KV, NavHeader, Pill, Press, Rise, Screen, T, ToggleRow } from '../components/ui';
import { useTheme } from '../theme/ThemeProvider';
import { useApp } from '../store/AppStore';
import { BRAND_SWATCHES } from '../theme/presets';
import { api, USE_SAMPLE } from '../api/client';

export default function SettingsScreen() {
  const { c, store, brandColor, setBrandColor } = useTheme();
  const { showToast } = useApp();
  const nav = useNavigation<any>();
  const [open, setOpen] = useState<string>('brand');
  const [t, setT] = useState({ live: true, cod: true, nudge: true });
  const [saving, setSaving] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (USE_SAMPLE) return;
      void (async () => {
        try {
          const res = await api.settings();
          const s = res.settings ?? {};
          setT({
            live: s.isLive !== false,
            cod: s.codEnabled !== false,
            nudge: true,
          });
          if (typeof s.primaryColor === 'string') setBrandColor(s.primaryColor);
        } catch {
          showToast('Could not load settings');
        }
      })();
    }, [setBrandColor, showToast]),
  );

  const save = async () => {
    if (USE_SAMPLE) {
      showToast('Settings saved (demo)');
      return;
    }
    setSaving(true);
    try {
      await api.saveSettings({
        isLive: t.live,
        codEnabled: t.cod,
        primaryColor: brandColor,
      });
      showToast('Settings saved');
    } catch {
      showToast('Save failed — check connection');
    } finally {
      setSaving(false);
    }
  };
  const sections: { key: string; title: string; sub: string; icon: IconName; body: React.ReactNode }[] = [
    { key: 'brand', title: 'Brand', sub: store.name, icon: 'feather', body: (
      <>
        <Field label="Store name" value={store.name} />
        <Field label="Custom domain" value={store.domain} />
        <T v="small" style={{ marginTop: 12, marginBottom: 8 }}>Brand color · the whole app and store re-theme from this</T>
        <View style={styles.swatches}>
          {BRAND_SWATCHES.map((hex) => {
            const on = hex.toLowerCase() === brandColor.toLowerCase();
            return <Press key={hex} label={`Brand color ${hex}`} onPress={() => { setBrandColor(hex); showToast('Brand color updated'); }}
              style={[styles.swatch, { backgroundColor: hex, borderColor: on ? c.text : 'transparent' }]}>{on ? <Icon name="check" size={16} color="#fff" /> : null}</Press>;
          })}
        </View>
      </>) },
    { key: 'live', title: 'Go live', sub: t.live ? 'Store is live' : 'Coming soon page', icon: 'globe', body: (
      <ToggleRow first title="Store is live" body="Turn off to show a “coming soon” page while you set up." value={t.live} onChange={(v) => setT({ ...t, live: v })} />) },
    { key: 'pay', title: 'Payments', sub: `Razorpay · COD ${t.cod ? 'on' : 'off'}`, icon: 'credit-card', body: (
      <>
        <KV k="Razorpay" v={<Pill tone="ok" icon="check" label="Connected" />} />
        <KV k="Key ID" v="rzp_live_••••7Qx2" />
        <ToggleRow title="Cash on delivery" body="Customer prepays the delivery fee (or 5% when shipping is free) online." value={t.cod} onChange={(v) => setT({ ...t, cod: v })} />
        <View style={styles.two}><Field label="COD handling (₹)" value="0" keyboardType="numeric" /><Field label="Prepaid discount (%)" value="5" keyboardType="numeric" /></View>
      </>) },
    { key: 'ship', title: 'Shipping', sub: 'Free above ₹1,000', icon: 'truck', body: (
      <>
        <View style={styles.two}>
          <View style={[styles.tier, { backgroundColor: c.surface2 }]}><T v="small">Below ₹1,000</T><T v="money">₹80 flat</T></View>
          <View style={[styles.tier, { backgroundColor: c.surface2 }]}><T v="small">₹1,000 and above</T><T v="money">Free</T></View>
        </View>
        <Btn title="Manage pickups & pincodes" kind="secondary" small style={{ marginTop: 12, alignSelf: 'flex-start' }} onPress={() => nav.navigate('Shipping')} />
      </>) },
    { key: 'gst', title: 'GST', sub: '36ABCDE1234F1Z5', icon: 'file-text', body: (
      <>
        <Field label="GSTIN" value="36ABCDE1234F1Z5" />
        <View style={styles.two}><Field label="Place of supply" value="Telangana (36)" /><Field label="Default GST %" value="12" keyboardType="numeric" /></View>
      </>) },
    { key: 'mkt', title: 'Marketing', sub: 'Google, Meta, WhatsApp', icon: 'speaker', body: (
      <>
        <KV k="Google Merchant feed" v={<Pill tone="ok" label="Syncing" />} />
        <KV k="Meta Pixel & catalog" v={<Pill tone="ok" label="Connected" />} />
        <KV k="WhatsApp Cloud API" v={<Pill tone="ok" label="2 templates" />} />
        <ToggleRow title="Abandoned-cart nudge" body="WhatsApp reminder 2 hours after checkout is left." value={t.nudge} onChange={(v) => setT({ ...t, nudge: v })} />
      </>) },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Screen bottomPad={100}>
        <NavHeader title="Settings" subtitle="Changes apply to the store when you save" />
        {sections.map((s, i) => {
          const isOpen = open === s.key;
          return (
            <Rise key={s.key} i={i}>
              <Animated.View layout={LinearTransition.springify().damping(18)} style={[styles.acc, { backgroundColor: c.surface, borderColor: c.line }]}>
                <Press haptic onPress={() => setOpen(isOpen ? '' : s.key)} label={s.title} style={styles.accH}>
                  <View style={[styles.mi, { backgroundColor: c.surface2 }]}><Icon name={s.icon} size={17} /></View>
                  <View style={{ flex: 1 }}><T v="bodyStrong" style={{ fontSize: 14.5 }}>{s.title}</T><T v="small">{s.sub}</T></View>
                  <Chevron open={isOpen} />
                </Press>
                {isOpen && <Animated.View entering={FadeIn.duration(220)} exiting={FadeOut.duration(120)} style={{ paddingHorizontal: 16, paddingBottom: 16 }}>{s.body}</Animated.View>}
              </Animated.View>
            </Rise>
          );
        })}
      </Screen>
      <ActionBar><Btn title={saving ? 'Saving…' : 'Save settings'} style={{ flex: 1 }} onPress={() => void save()} disabled={saving} /></ActionBar>
    </View>
  );
}

function Chevron({ open }: { open: boolean }) {
  const { c } = useTheme();
  const a = useAnimatedStyle(() => ({ transform: [{ rotate: withSpring(open ? '90deg' : '0deg', { damping: 16 }) }] }));
  return <Animated.View style={a}><Icon name="chevron-right" size={18} color={c.muted} /></Animated.View>;
}

const styles = StyleSheet.create({
  acc: { borderWidth: 1, borderRadius: 20, marginTop: 10, overflow: 'hidden' },
  accH: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  mi: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  swatch: { width: 38, height: 38, borderRadius: 12, borderWidth: 2.5, alignItems: 'center', justifyContent: 'center' },
  two: { flexDirection: 'row', gap: 10 },
  tier: { flex: 1, padding: 12, borderRadius: 14, gap: 2, marginTop: 8 },
});
