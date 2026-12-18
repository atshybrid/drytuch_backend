// OWNER · "Store" tab — profile, module grid, preferences, MPIN & app lock.
import React, { useState } from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { BigHeader, Btn, Card, IconName, Press, Rise, Screen, T, ToggleRow } from '../components/ui';
import { ActionRow, Grid, HALF, IconTile, ProfileCard } from '../components/blocks';
import { useTheme } from '../theme/ThemeProvider';
import { useApp } from '../store/AppStore';
import { PRESETS } from '../theme/presets';
import { formatMobile } from '../lib/roles';

export default function MoreScreen() {
  const { c, store, dark, setMode, setStoreKey } = useTheme();
  const { products, signOut, account, role, team, lock } = useApp();
  const nav = useNavigation<any>();
  const [alerts, setAlerts] = useState(true);
  const mods: [route: string, label: string, icon: IconName, sub: string][] = [
    ['Categories', 'Categories', 'layers', `${new Set(products.map((p) => p.category)).size} active`],
    ['Coupons', 'Coupons', 'tag', '3 running'],
    ['Banners', 'Banners', 'image', '2 live'],
    ['Suppliers', 'Suppliers', 'home', '2 dropship'],
    ['Shipping', 'Shipping', 'truck', 'Delhivery live'],
    ['Gst', 'GST · GSTR-1', 'file-text', 'Nov ready'],
    ['Team', 'Team & roles', 'users', `${team.length - 1} members`],
    ['Settings', 'Settings', 'settings', 'Brand, pay, ads'],
  ];
  return (
    <Screen>
      <BigHeader title="Store" />
      <ProfileCard name={account.name} lines={[formatMobile(account.mobile), store.domain]} role={role} extra={store.name} />
      <Grid style={{ marginTop: 14 }}>
        {mods.map(([route, label, icon, sub], i) => (
          <Rise key={route} i={i + 1} style={HALF}>
            <Press onPress={() => nav.navigate(route)} label={label} style={{ padding: 14, borderRadius: 20, borderWidth: 1, gap: 12, backgroundColor: c.surface, borderColor: c.line }}>
              <IconTile name={icon} tone="primary" size={38} />
              <View><T v="bodyStrong">{label}</T><T v="small" style={{ fontSize: 11.5 }}>{sub}</T></View>
            </Press>
          </Rise>
        ))}
      </Grid>
      <Card i={9}>
        <ToggleRow first title="Dark mode" body="Brand color adapts automatically." value={dark} onChange={(v) => setMode(v ? 'dark' : 'light')} />
        <ToggleRow title="New order alerts" body="Push notification with sound for every paid order." value={alerts} onChange={setAlerts} />
        <ActionRow title="MPIN & app lock" body="Change your MPIN or lock the app now.">
          <Btn title="Change" kind="secondary" small onPress={() => nav.navigate('ChangeMpin')} />
          <Btn title="Lock" icon="lock" kind="secondary" small onPress={lock} />
        </ActionRow>
      </Card>
      {__DEV__ && (
        <Card i={10}>
          <T v="label" style={{ marginBottom: 8 }}>Demo · switch store theme</T>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {Object.values(PRESETS).map((p) => (
              <Press key={p.key} onPress={() => setStoreKey(p.key)} style={{ flex: 1, padding: 8, borderRadius: 12, borderWidth: 1, gap: 6, borderColor: store.key === p.key ? c.text : c.line }}>
                <View style={{ height: 22, borderRadius: 7, backgroundColor: p.primary }} /><T v="small" color={c.text} numberOfLines={1}>{p.name}</T>
              </Press>
            ))}
          </View>
        </Card>
      )}
      <Btn title="Log out" icon="log-out" kind="ghost" style={{ marginTop: 14 }} onPress={signOut} />
      <T v="small" style={{ textAlign: 'center', marginTop: 18 }}>Gumasta Store · v2.3</T>
    </Screen>
  );
}
