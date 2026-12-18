import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Icon, Menu, Snackbar, Text, useTheme } from 'react-native-paper';
import { RouteProp, useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cafeApi } from '../../../lib/api';
import { unwrapData } from '../../../lib/unwrap';
import { formatInr } from '../../../lib/format';
import { passDaysBetween } from '../../../lib/pass-card-format';
import { CafeStackParamList } from '../../../navigation/types';
import { LoadingState } from '../../../components/ui';
import { RefreshControl } from '../../../components/ui/AppScreen';
import { CafePassDigitalCard, type CafePassCardModel } from '../../../components/cafe/CafePassDigitalCard';
import { PassActionsRow } from '../../../components/cafe/passes/PassActions';
import { PassShareSheet } from '../../../components/cafe/passes/PassShareSheet';
import { PassUsageTimeline } from '../../../components/cafe/passes/PassUsageTimeline';
import { derivePassUiStatus } from '../../../lib/cafe-pass-types';
import { canDeactivatePass, canExtendPass } from '../../../lib/cafe-pass-access';
import { useAuth } from '../../../lib/auth-context';
import { usePassShareActions } from '../../../lib/use-pass-share-actions';

type Route = RouteProp<CafeStackParamList, 'CafePassDetail'>;
type Tab = 'overview' | 'usage' | 'history';

export function CafePassDetailScreen() {
  const route = useRoute<Route>();
  const passId = route.params.passId;
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();
  const { user } = useAuth();
  const mayDeactivate = canDeactivatePass(user);
  const mayExtend = canExtendPass(user);

  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>('overview');
  const [menuOpen, setMenuOpen] = useState(false);
  const [acting, setActing] = useState(false);
  const [detail, setDetail] = useState<{
    card: CafePassCardModel;
    priceMonthly: number | null;
    rules: string[];
    redemptions: Array<{ id: string; date: string; tokenNo?: string | null; itemsLabel?: string }>;
    redeemedToday: boolean;
    isActive: boolean;
    validTo: string;
    createdAt?: string;
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [passRes, shareRes] = await Promise.all([
        cafeApi.getPass(passId),
        cafeApi.passShareCard(passId),
      ]);
      const data = unwrapData<{
        found: boolean;
        customer?: { name: string; mobile: string };
        pass?: {
          id: string;
          validFrom?: string;
          validTo?: string;
          isActive?: boolean;
          createdAt?: string;
        };
        planName?: string;
        redeemedToday?: boolean;
        rulesSummary?: string[];
        recentRedemptions?: Array<{
          id: string;
          date: string;
          tokenNo?: string | null;
          itemsLabel?: string;
        }>;
      }>(passRes.data);
      const share = unwrapData<{
        cafeName: string;
        customerName: string;
        mobile: string;
        planName: string;
        validFrom: string;
        validTo: string;
        daysLeft: number;
        totalDays: number;
        rulesSummary: string[];
        priceMonthly?: number | null;
      }>(shareRes.data);

      if (!data.found || !data.customer || !data.pass) {
        setDetail(null);
        return;
      }

      const vf = String(data.pass.validFrom ?? share.validFrom).slice(0, 10);
      const vt = String(data.pass.validTo ?? share.validTo).slice(0, 10);
      const daysLeft = share.daysLeft ?? 0;
      const totalDays = share.totalDays ?? passDaysBetween(vf, vt);
      const status = derivePassUiStatus(
        vt < new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) ? 'EXPIRED' : 'ACTIVE',
        daysLeft,
        Boolean(data.pass.isActive),
      );

      setDetail({
        card: {
          cafeName: share.cafeName,
          planName: share.planName ?? data.planName ?? 'Pass',
          customerName: data.customer.name,
          mobile: data.customer.mobile,
          passId: data.pass.id,
          validFrom: vf,
          validTo: vt,
          daysLeft,
          totalDays,
          rulesSummary: share.rulesSummary ?? data.rulesSummary ?? [],
          priceMonthly: share.priceMonthly,
          statusLabel: status === 'EXPIRED' ? 'Expired' : status === 'EXPIRING' ? `Expiring in ${daysLeft} days` : undefined,
        },
        priceMonthly: share.priceMonthly ?? null,
        rules: data.rulesSummary ?? [],
        redemptions: data.recentRedemptions ?? [],
        redeemedToday: Boolean(data.redeemedToday),
        isActive: Boolean(data.pass.isActive),
        validTo: vt,
        createdAt: data.pass.createdAt,
      });
    } finally {
      setLoading(false);
    }
  }, [passId]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const share = usePassShareActions(passId, detail?.card ?? null);

  const historyEvents = useMemo(() => {
    if (!detail) return [];
    const events: Array<{ label: string; date: string }> = [];
    if (detail.createdAt) {
      events.push({ label: 'Created', date: detail.createdAt.slice(0, 10) });
    }
    if (!detail.isActive) {
      events.push({ label: 'Deactivated', date: detail.validTo });
    }
    return events;
  }, [detail]);

  async function deactivate() {
    setActing(true);
    try {
      await cafeApi.updatePass(passId, { isActive: false });
      await load();
    } finally {
      setActing(false);
      setMenuOpen(false);
    }
  }

  if (loading && !detail) return <LoadingState message="Loading pass…" />;
  if (!detail) {
    return (
      <View style={{ flex: 1, padding: 24, justifyContent: 'center' }}>
        <Text>Pass not found</Text>
      </View>
    );
  }

  const tabs: { key: Tab; label: string }[] = [
    { key: 'overview', label: 'Overview' },
    { key: 'usage', label: 'Usage' },
    { key: 'history', label: 'History' },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background, paddingTop: insets.top }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 8 }}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={12} style={{ padding: 4, marginRight: 8 }}>
          <Icon source="arrow-left" size={22} />
        </Pressable>
        <Text style={{ flex: 1, fontSize: 18, fontWeight: '800' }}>Pass details</Text>
        <Menu
          visible={menuOpen}
          onDismiss={() => setMenuOpen(false)}
          anchor={
            <Pressable onPress={() => setMenuOpen(true)} hitSlop={12} style={{ padding: 8 }}>
              <Icon source="dots-vertical" size={22} />
            </Pressable>
          }
        >
          <Menu.Item onPress={() => { setMenuOpen(false); navigation.navigate('CafePassQr', { passId }); }} title="Show QR" />
          {mayExtend && detail.isActive ? (
            <Menu.Item
              onPress={() => {
                setMenuOpen(false);
                void (async () => {
                  const d = new Date(`${detail.validTo}T00:00:00+05:30`);
                  d.setDate(d.getDate() + 30);
                  const next = d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
                  setActing(true);
                  try {
                    await cafeApi.updatePass(passId, { validTo: next });
                    await load();
                  } finally {
                    setActing(false);
                  }
                })();
              }}
              title="Extend 30 days"
            />
          ) : null}
          {mayDeactivate && detail.isActive ? (
            <Menu.Item onPress={() => void deactivate()} title="Deactivate pass" disabled={acting} />
          ) : null}
        </Menu>
      </View>

      <ScrollView
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} />}
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
      >
        <View style={{ paddingHorizontal: 16, marginBottom: 12 }}>
          <CafePassDigitalCard data={detail.card} qrRef={share.qrRef} />
        </View>

        <PassActionsRow
          actions={[
            { key: 'wa', label: 'WhatsApp', icon: 'whatsapp', onPress: () => void share.whatsApp() },
            { key: 'share', label: 'Share', icon: 'share-variant', onPress: () => share.setShareOpen(true) },
            { key: 'dl', label: 'Download', icon: 'download', onPress: () => share.shareQr() },
            { key: 'print', label: 'Print', icon: 'printer', onPress: () => share.printHint() },
          ]}
        />

        <View style={{ flexDirection: 'row', marginHorizontal: 16, marginTop: 8, marginBottom: 12, padding: 3, borderRadius: 10, backgroundColor: theme.colors.surfaceVariant }}>
          {tabs.map((t) => {
            const selected = tab === t.key;
            return (
              <Pressable
                key={t.key}
                onPress={() => setTab(t.key)}
                style={{ flex: 1, paddingVertical: 8, borderRadius: 8, backgroundColor: selected ? theme.colors.surface : 'transparent' }}
              >
                <Text style={{ textAlign: 'center', fontWeight: selected ? '800' : '600', fontSize: 12 }}>{t.label}</Text>
              </Pressable>
            );
          })}
        </View>

        {tab === 'overview' ? (
          <View style={{ paddingHorizontal: 16, gap: 10 }}>
            <OverviewRow label="Plan" value={detail.card.planName} />
            <OverviewRow label="Daily includes" value={detail.rules.join(' · ') || 'Per plan rules'} />
            <OverviewRow label="Start date" value={detail.card.validFrom} />
            <OverviewRow label="End date" value={detail.card.validTo} />
            <OverviewRow label="Days left" value={`${detail.card.daysLeft} of ${detail.card.totalDays}`} />
            {detail.priceMonthly != null && detail.priceMonthly > 0 ? (
              <OverviewRow label="Plan price" value={formatInr(detail.priceMonthly)} />
            ) : null}
            <OverviewRow label="Redeemed today" value={detail.redeemedToday ? 'Yes' : 'No'} />
          </View>
        ) : null}

        {tab === 'usage' ? <PassUsageTimeline rows={detail.redemptions} /> : null}

        {tab === 'history' ? (
          <View style={{ paddingHorizontal: 16 }}>
            {historyEvents.length === 0 ? (
              <Text style={{ color: theme.colors.onSurfaceVariant }}>No history events from server.</Text>
            ) : (
              historyEvents.map((e, i) => (
                <View key={i} style={{ paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: theme.colors.outlineVariant }}>
                  <Text style={{ fontWeight: '800' }}>{e.label}</Text>
                  <Text style={{ fontSize: 12, marginTop: 2, color: theme.colors.onSurfaceVariant }}>{e.date}</Text>
                </View>
              ))
            )}
          </View>
        ) : null}
      </ScrollView>

      <PassShareSheet
        visible={share.shareOpen}
        onClose={() => share.setShareOpen(false)}
        options={[
          { key: 'wa', label: 'WhatsApp', icon: 'whatsapp', onPress: () => void share.whatsApp() },
          { key: 'sh', label: 'Share', icon: 'share-variant', onPress: () => void share.systemShare() },
          { key: 'dl', label: 'Download QR', icon: 'download', onPress: () => share.shareQr() },
          { key: 'pr', label: 'Print', icon: 'printer', onPress: () => share.printHint() },
        ]}
      />
      <Snackbar visible={!!share.error} onDismiss={() => share.setError(null)}>{share.error}</Snackbar>
    </View>
  );
}

function OverviewRow({ label, value }: { label: string; value: string }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: theme.colors.outlineVariant }}>
      <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 13 }}>{label}</Text>
      <Text style={{ fontWeight: '700', fontSize: 13, flex: 1, textAlign: 'right' }}>{value}</Text>
    </View>
  );
}
