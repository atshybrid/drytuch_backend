import React from 'react';
import { Image, Pressable, View } from 'react-native';
import { Card, Chip, Icon, SegmentedButtons, Text, useTheme } from 'react-native-paper';
import { spacing } from '../../theme/design-tokens';
import { MFG_DASH } from './branch-manager-dashboard';
import { imageSourceUri } from '../../lib/media-url';

export function StockDeskOverview({
  totalUnits,
  skuCount,
  lowCount,
  pendingRequests,
  inTransit,
}: {
  totalUnits: number;
  skuCount: number;
  lowCount: number;
  pendingRequests: number;
  inTransit: number;
}) {
  const theme = useTheme();
  const tiles = [
    { label: 'Units on hand', value: totalUnits.toLocaleString('en-IN'), sub: `${skuCount} SKUs`, bg: MFG_DASH.kpiBg.sales, color: MFG_DASH.sales },
    { label: 'Low stock', value: String(lowCount), sub: 'Need attention', bg: '#FFEBEE', color: MFG_DASH.alert },
    { label: 'Pending req.', value: String(pendingRequests), sub: 'To plant', bg: MFG_DASH.kpiBg.cash, color: MFG_DASH.cash },
    { label: 'In transit', value: String(inTransit), sub: 'Inbound', bg: MFG_DASH.kpiBg.stock, color: MFG_DASH.stock },
  ];

  return (
    <View style={{ marginBottom: spacing.lg }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {tiles.map((t) => (
          <View key={t.label} style={{ width: '48%', flexGrow: 1, minWidth: '46%' }}>
            <Card style={{ backgroundColor: t.bg }} mode="contained">
              <Card.Content style={{ paddingVertical: spacing.md }}>
                <Text variant="labelSmall" style={{ color: theme.colors.onSurfaceVariant }}>{t.label}</Text>
                <Text variant="headlineSmall" style={{ fontWeight: '800', color: t.color, marginTop: 2 }}>{t.value}</Text>
                <Text variant="labelSmall" style={{ color: theme.colors.onSurfaceVariant, marginTop: 2 }}>{t.sub}</Text>
              </Card.Content>
            </Card>
          </View>
        ))}
      </View>
    </View>
  );
}

export function StockDeskLowAlert({
  count,
  threshold,
  onPress,
}: {
  count: number;
  threshold: number;
  onPress: () => void;
}) {
  if (count <= 0) return null;
  return (
    <Card mode="elevated" onPress={onPress} style={{ marginBottom: spacing.md, backgroundColor: '#FFEBEE' }}>
      <Card.Content style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Icon source="alert-circle-outline" size={28} color={MFG_DASH.alert} />
        <View style={{ flex: 1 }}>
          <Text variant="titleSmall" style={{ fontWeight: '700' }}>{count} low stock item{count === 1 ? '' : 's'}</Text>
          <Text variant="bodySmall">Below {threshold} units — review & request</Text>
        </View>
        <Icon source="chevron-right" size={22} color={MFG_DASH.alert} />
      </Card.Content>
    </Card>
  );
}

export function StockDeskTabs<T extends string>({
  tabs,
  active,
  onChange,
}: {
  tabs: Array<{ value: T; label: string }>;
  active: T;
  onChange: (v: T) => void;
}) {
  return (
    <SegmentedButtons
      value={active}
      onValueChange={(v) => onChange(v as T)}
      buttons={tabs.map((t) => ({ value: t.value, label: t.label }))}
      style={{ marginBottom: spacing.md }}
    />
  );
}

export function StockDeskProductTile({
  name,
  variantName,
  quantity,
  threshold,
  imageUrl,
  lowStock,
  onPress,
}: {
  name: string;
  variantName?: string;
  quantity: number;
  threshold: number;
  imageUrl?: string;
  lowStock?: boolean;
  onPress?: () => void;
}) {
  const theme = useTheme();
  const out = quantity <= 0;
  const low = lowStock || quantity < threshold;

  return (
    <Pressable onPress={onPress} style={{ width: '48%', marginBottom: spacing.sm }}>
      <Card mode="elevated" style={low ? { borderWidth: 1, borderColor: '#FECACA' } : undefined}>
        <Card.Content style={{ padding: spacing.sm }}>
          <View
            style={{
              aspectRatio: 1,
              borderRadius: 10,
              backgroundColor: theme.colors.surfaceVariant,
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
              marginBottom: spacing.sm,
            }}
          >
            {imageSourceUri(imageUrl) ? (
              <Image source={{ uri: imageSourceUri(imageUrl)! }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
            ) : (
              <Icon source="package-variant" size={32} color={theme.colors.onSurfaceVariant} />
            )}
            {low ? (
              <Chip compact style={{ position: 'absolute', top: 6, right: 6, backgroundColor: MFG_DASH.alert }}>
                {out ? 'OUT' : 'LOW'}
              </Chip>
            ) : null}
          </View>
          <Text variant="labelLarge" numberOfLines={2} style={{ fontWeight: '600', minHeight: 36 }}>
            {name}
          </Text>
          {variantName ? (
            <Text variant="labelSmall" numberOfLines={1} style={{ color: theme.colors.onSurfaceVariant }}>
              {variantName}
            </Text>
          ) : null}
          <Text variant="headlineSmall" style={{ fontWeight: '800', color: low ? MFG_DASH.alert : theme.colors.primary, marginTop: 4 }}>
            {quantity}
          </Text>
          <Text variant="labelSmall" style={{ color: theme.colors.onSurfaceVariant }}>units · min {threshold}</Text>
        </Card.Content>
      </Card>
    </Pressable>
  );
}

const STATUS_COLORS: Record<string, string> = {
  PENDING: '#F57F17',
  APPROVED: '#1565C0',
  REJECTED: '#C62828',
  DISPATCHED: '#7B1FA2',
  RECEIVED: '#2E7D32',
};

export function StockDeskRequestRow({
  requestNo,
  status,
  lineCount,
  createdAt,
  notes,
  onPress,
  actionLabel,
}: {
  requestNo: string;
  status: string;
  lineCount: number;
  createdAt: string;
  notes?: string | null;
  onPress?: () => void;
  actionLabel?: string;
}) {
  const theme = useTheme();
  return (
    <Card mode="outlined" onPress={onPress} style={{ marginBottom: spacing.sm }}>
      <Card.Content>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <Text variant="titleSmall" style={{ fontWeight: '700' }}>{requestNo}</Text>
            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
              {createdAt.slice(0, 10)} · {lineCount} lines
            </Text>
          </View>
          <Chip compact textStyle={{ fontSize: 10 }} style={{ backgroundColor: `${STATUS_COLORS[status] ?? theme.colors.surfaceVariant}22` }}>
            {status}
          </Chip>
        </View>
        {notes ? (
          <Text variant="bodySmall" numberOfLines={2} style={{ marginTop: spacing.sm, color: theme.colors.onSurfaceVariant }}>
            {notes}
          </Text>
        ) : null}
        {actionLabel ? (
          <Text variant="labelLarge" style={{ marginTop: spacing.sm, color: theme.colors.primary, fontWeight: '700' }}>
            {actionLabel} →
          </Text>
        ) : null}
      </Card.Content>
    </Card>
  );
}
