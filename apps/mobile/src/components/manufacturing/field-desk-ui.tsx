import React from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { Banner, Card, Icon, ProgressBar, Surface, Text, useTheme } from 'react-native-paper';
import { spacing } from '../../theme/design-tokens';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import type { FieldRouteStop, FieldRouteToday } from '../../lib/field-context';
import { formatInr } from '../../lib/format';
import { ManagerBottomSheet } from './branch-manager-dashboard';
import { manufacturingApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';

const HPAD = spacing.lg;

export function FieldBeatCard({
  routeToday,
  nextStop,
  onOpenVisits,
}: {
  routeToday: FieldRouteToday;
  nextStop: FieldRouteStop | null;
  onOpenVisits: () => void;
}) {
  const theme = useTheme();
  const { route, progress } = routeToday;
  if (!route || !progress) return null;

  const ratio = progress.total > 0 ? progress.visited / progress.total : 0;
  const complete = progress.total > 0 && progress.visited >= progress.total;

  return (
    <View style={{ paddingHorizontal: HPAD, marginBottom: spacing.md }}>
      <Card mode="elevated" style={{ borderRadius: 16, backgroundColor: theme.colors.surface }}>
        <Card.Content style={{ gap: spacing.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text variant="labelMedium" style={{ color: theme.colors.onSurfaceVariant, fontWeight: '700' }}>
              TODAY&apos;S BEAT · {route.code}
            </Text>
            <Icon source="map-marker-path" size={20} color={theme.colors.primary} />
          </View>
          <Text variant="titleMedium" style={{ fontWeight: '800' }}>{route.name}</Text>
          <ProgressBar progress={ratio} color={TRADE_DESK.forest} style={{ height: 8, borderRadius: 4 }} />
          <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
            {progress.visited}/{progress.total} shops visited
          </Text>
          {complete ? (
            <Text variant="labelLarge" style={{ color: TRADE_DESK.forest, fontWeight: '700' }}>
              Route complete for today
            </Text>
          ) : nextStop ? (
            <Pressable onPress={onOpenVisits} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Text variant="labelLarge" style={{ flex: 1, fontWeight: '700', color: theme.colors.primary }}>
                Next: {nextStop.name}
              </Text>
              <Icon source="chevron-right" size={22} color={theme.colors.onSurfaceVariant} />
            </Pressable>
          ) : null}
        </Card.Content>
      </Card>
    </View>
  );
}

export function FieldRouteHint({ message }: { message: string }) {
  const theme = useTheme();
  return (
    <View style={{ paddingHorizontal: HPAD, marginBottom: spacing.md }}>
      <Surface
        style={{
          padding: spacing.md,
          borderRadius: 12,
          backgroundColor: theme.colors.surfaceVariant,
          borderWidth: 1,
          borderColor: theme.colors.outlineVariant,
        }}
        elevation={0}
      >
        <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' }}>
          <Icon source="information-outline" size={22} color={theme.colors.primary} />
          <Text variant="bodyMedium" style={{ flex: 1, color: theme.colors.onSurfaceVariant, lineHeight: 22 }}>
            {message}
          </Text>
        </View>
      </Surface>
    </View>
  );
}

export function FieldDeskAlerts({
  pendingApprovals,
  cashHandover,
}: {
  pendingApprovals: number;
  cashHandover: { amountInr: number; status: string } | null;
}) {
  if (pendingApprovals <= 0 && !cashHandover) return null;
  return (
    <View style={{ paddingHorizontal: HPAD, marginBottom: spacing.sm, gap: spacing.sm }}>
      {pendingApprovals > 0 ? (
        <Banner visible icon="clock-outline" style={{ borderRadius: 12 }}>
          {pendingApprovals} collection(s) awaiting accounts approval
        </Banner>
      ) : null}
      {cashHandover ? (
        <Banner visible icon="cash-multiple" style={{ borderRadius: 12 }}>
          Cash handover {formatInr(cashHandover.amountInr)} — {cashHandover.status}
        </Banner>
      ) : null}
    </View>
  );
}

export type FieldSaleKind = 'B2B' | 'B2C';

export function FieldSaleActionGrid({
  onB2B,
  onB2C,
  onCollect,
  onVanStock,
  openBillCount,
}: {
  onB2B: () => void;
  onB2C: () => void;
  onCollect: () => void;
  onVanStock: () => void;
  openBillCount?: number;
}) {
  const theme = useTheme();
  const tiles = [
    {
      id: 'b2b',
      title: 'B2B sale',
      subtitle: 'Shop · credit bill',
      icon: 'store-outline' as const,
      tint: TRADE_DESK.forest,
      onPress: onB2B,
    },
    {
      id: 'b2c',
      title: 'B2C sale',
      subtitle: 'Retail · cash / UPI',
      icon: 'account-outline' as const,
      tint: '#1565C0',
      onPress: onB2C,
    },
    {
      id: 'collect',
      title: 'Collect',
      subtitle: openBillCount ? `${openBillCount} open` : 'Party dues',
      icon: 'wallet-outline' as const,
      tint: '#D97706',
      onPress: onCollect,
    },
    {
      id: 'van',
      title: 'Van stock',
      subtitle: 'Load · receive · return',
      icon: 'truck-outline' as const,
      tint: '#059669',
      onPress: onVanStock,
    },
  ];

  return (
    <View style={{ paddingHorizontal: HPAD, marginBottom: spacing.md }}>
      <Text variant="titleSmall" style={{ fontWeight: '800', marginBottom: spacing.sm, color: theme.colors.onSurface }}>
        Quick actions
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {tiles.map((t) => (
          <Pressable key={t.id} onPress={t.onPress} style={{ width: '48%', flexGrow: 1 }}>
            <Surface
              style={{
                padding: spacing.md,
                borderRadius: 14,
                backgroundColor: theme.colors.surface,
                borderWidth: 1,
                borderColor: theme.colors.outlineVariant,
                minHeight: 96,
              }}
              elevation={1}
            >
              <Icon source={t.icon} size={26} color={t.tint} />
              <Text variant="titleSmall" style={{ fontWeight: '800', marginTop: spacing.sm }}>{t.title}</Text>
              <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant, marginTop: 2 }}>{t.subtitle}</Text>
            </Surface>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function FieldVanStockBanner({
  warehouseName,
  warehouseCode,
  onPress,
}: {
  warehouseName: string;
  warehouseCode?: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <View style={{ paddingHorizontal: HPAD, marginBottom: spacing.md }}>
      <Pressable onPress={onPress}>
        <Card mode="elevated" style={{ borderRadius: 14, backgroundColor: TRADE_DESK.kpi.stock.bg }}>
          <Card.Content style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <Icon source="package-variant" size={32} color={TRADE_DESK.kpi.stock.icon} />
            <View style={{ flex: 1 }}>
              <Text variant="labelMedium" style={{ fontWeight: '700', color: theme.colors.onSurfaceVariant }}>
                VAN STOCK
              </Text>
              <Text variant="titleMedium" style={{ fontWeight: '800' }}>{warehouseName}</Text>
              {warehouseCode ? (
                <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>{warehouseCode}</Text>
              ) : null}
            </View>
            <Icon source="chevron-right" size={24} color={theme.colors.onSurfaceVariant} />
          </Card.Content>
        </Card>
      </Pressable>
    </View>
  );
}

export function FieldSaleKindChips({
  value,
  onChange,
}: {
  value: FieldSaleKind;
  onChange: (k: FieldSaleKind) => void;
}) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.sm }}>
      {(['B2B', 'B2C'] as const).map((k) => {
        const active = value === k;
        return (
          <Pressable
            key={k}
            onPress={() => onChange(k)}
            style={{
              flex: 1,
              paddingVertical: 10,
              borderRadius: 12,
              alignItems: 'center',
              backgroundColor: active ? theme.colors.primary : theme.colors.surfaceVariant,
              borderWidth: 1,
              borderColor: active ? theme.colors.primary : theme.colors.outlineVariant,
            }}
          >
            <Text style={{ fontWeight: '800', color: active ? theme.colors.onPrimary : theme.colors.onSurface }}>
              {k === 'B2B' ? 'B2B · Shop' : 'B2C · Retail'}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function FieldB2BPartnerSheet({
  visible,
  onClose,
  onSelect,
}: {
  visible: boolean;
  onClose: () => void;
  onSelect: (p: { id: string; name: string; mobile?: string; outstanding?: number }) => void;
}) {
  const theme = useTheme();
  const [query, setQuery] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [rows, setRows] = React.useState<
    Array<{ id: string; name: string; mobile?: string; outstanding?: number }>
  >([]);

  React.useEffect(() => {
    if (!visible) {
      setQuery('');
      setRows([]);
      return;
    }
  }, [visible]);

  const search = React.useCallback(async (q: string) => {
    if (q.trim().length < 2) {
      setRows([]);
      return;
    }
    setLoading(true);
    try {
      const res = await manufacturingApi.listCustomers(q.trim());
      const data = unwrapData<{ partners?: Array<Record<string, unknown>> }>(res.data);
      setRows(
        (data.partners ?? []).map((p) => ({
          id: String(p.id),
          name: String(p.displayName ?? 'Customer'),
          mobile: p.mobile != null ? String(p.mobile) : undefined,
          outstanding: p.currentOutstanding != null ? Number(p.currentOutstanding) : undefined,
        })),
      );
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    const t = setTimeout(() => void search(query), 350);
    return () => clearTimeout(t);
  }, [query, search]);

  return (
    <ManagerBottomSheet visible={visible} title="B2B customer" subtitle="Search shop / party" onClose={onClose}>
      <View style={{ paddingHorizontal: HPAD, paddingBottom: spacing.xl, gap: spacing.sm }}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Name or mobile"
          placeholderTextColor={theme.colors.onSurfaceVariant}
          style={{
            borderWidth: 1,
            borderColor: theme.colors.outlineVariant,
            borderRadius: 10,
            padding: 12,
            color: theme.colors.onSurface,
          }}
          autoCapitalize="words"
        />
        {loading ? <Text variant="bodySmall">Searching…</Text> : null}
        {rows.map((r) => (
          <Pressable
            key={r.id}
            onPress={() => {
              onSelect(r);
              onClose();
            }}
            style={{
              padding: spacing.md,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: theme.colors.outlineVariant,
              backgroundColor: theme.colors.surface,
            }}
          >
            <Text variant="titleSmall" style={{ fontWeight: '800' }}>{r.name}</Text>
            {r.mobile ? (
              <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>{r.mobile}</Text>
            ) : null}
            {r.outstanding != null && r.outstanding > 0 ? (
              <Text variant="labelMedium" style={{ marginTop: 4, color: TRADE_DESK.earth }}>
                Outstanding {formatInr(r.outstanding)}
              </Text>
            ) : null}
          </Pressable>
        ))}
      </View>
    </ManagerBottomSheet>
  );
}

export type FieldPayMode = 'CREDIT' | 'CASH' | 'UPI' | 'BANK';

export function FieldPaymentModeChips({
  modes,
  value,
  onChange,
}: {
  modes: readonly FieldPayMode[];
  value: FieldPayMode;
  onChange: (m: FieldPayMode) => void;
}) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {modes.map((m) => {
        const active = value === m;
        return (
          <Pressable
            key={m}
            onPress={() => onChange(m)}
            style={{
              paddingHorizontal: 14,
              paddingVertical: 8,
              borderRadius: 20,
              backgroundColor: active ? theme.colors.primary : theme.colors.surfaceVariant,
            }}
          >
            <Text style={{ fontWeight: '700', color: active ? theme.colors.onPrimary : theme.colors.onSurface }}>{m}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function FieldVehicleChip({
  registrationNo,
  odometerKm,
}: {
  registrationNo: string;
  odometerKm: number;
}) {
  const theme = useTheme();
  return (
    <View style={{ paddingHorizontal: HPAD, marginTop: spacing.md, alignItems: 'center' }}>
      <Surface
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.sm,
          borderRadius: 999,
          backgroundColor: theme.colors.primaryContainer,
        }}
        elevation={0}
      >
        <Icon source="car-outline" size={18} color={theme.colors.primary} />
        <Text variant="labelMedium" style={{ fontWeight: '600', color: theme.colors.onPrimaryContainer }}>
          {registrationNo} · {odometerKm.toLocaleString('en-IN')} km
        </Text>
      </Surface>
    </View>
  );
}
