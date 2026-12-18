import React from 'react';
import { Pressable, View, type ViewStyle } from 'react-native';
import { Icon, Text, useTheme } from 'react-native-paper';
import type { CafeMaterialRow, CafeMovementRow, StockFilter } from '../../../screens/cafe/manager/cafe-inventory-types';
import { formatMovementWhen, stockStatus } from '../../../screens/cafe/manager/cafe-inventory-types';
import {
  CafeFilterChips,
  CafeHeaderIconAction,
  CafeMetricGrid,
  CafePageHeader,
  CafePrimaryButton,
  CafeScreenShell,
  cafeSemantic,
} from '../CafeDesignSystem';
import { radius, spacing } from '../../../theme/design-tokens';

export const INVENTORY_BRAND = cafeSemantic.brand;
export const INVENTORY_BRAND_SOFT = cafeSemantic.brandSoft;

const STATUS = {
  ok: { label: 'Healthy', short: 'Healthy', color: '#15803d', bg: '#dcfce7', card: '#f0fdf4' },
  low: { label: 'Low stock', short: 'Low', color: '#c2410c', bg: '#ffedd5', card: '#fff7ed' },
  out: { label: 'Out of stock', short: 'Out', color: '#b91c1c', bg: '#fee2e2', card: '#fef2f2' },
} as const;

/** Top safe area — keeps title below status bar (signal/Wi‑Fi). */
export function InventoryScreenShell({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
}) {
  return <CafeScreenShell style={style}>{children}</CafeScreenShell>;
}

export function MaterialStatusBadge({ material, compact }: { material: CafeMaterialRow; compact?: boolean }) {
  const s = stockStatus(material);
  const meta = STATUS[s];
  return (
    <View
      style={{
        alignSelf: 'flex-start',
        marginTop: compact ? 4 : 6,
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
        backgroundColor: meta.bg,
      }}
    >
      <Text style={{ fontSize: 11, fontWeight: '800', color: meta.color }}>{meta.short}</Text>
    </View>
  );
}

export function InventoryStatCards({
  total,
  low,
  out,
  healthy,
}: {
  total: number;
  low: number;
  out: number;
  healthy: number;
}) {
  return (
    <View style={{ paddingHorizontal: spacing.lg }}>
      <CafeMetricGrid
        items={[
          { label: 'Total', value: total, tone: 'neutral' },
          { label: 'Low Stock', value: low, tone: 'warning' },
          { label: 'Out of Stock', value: out, tone: 'error' },
          { label: 'Healthy', value: healthy, tone: 'success' },
        ]}
      />
    </View>
  );
}

export function InventorySummaryGrid({
  total,
  low,
  out,
  usedToday,
}: {
  total: number;
  low: number;
  out: number;
  usedToday?: number;
}) {
  const healthy = Math.max(0, total - low - out);
  return <InventoryStatCards total={total} low={low} out={out} healthy={healthy} />;
}

export function StockHealthCard({ healthy, low, out }: { healthy: number; low: number; out: number }) {
  return <InventoryStatCards total={healthy + low + out} low={low} out={out} healthy={healthy} />;
}

export function InventoryQuickAction({
  icon,
  label,
  onPress,
}: {
  icon: string;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={{
        width: '48%',
        flexGrow: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        padding: 12,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#e7e5e4',
        backgroundColor: '#fff',
      }}
    >
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: 10,
          backgroundColor: INVENTORY_BRAND_SOFT,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon source={icon} size={20} color={INVENTORY_BRAND} />
      </View>
      <Text style={{ fontSize: 12, fontWeight: '800', flex: 1, color: '#292524' }}>{label}</Text>
    </Pressable>
  );
}

function materialThumbColors(name: string): { bg: string; fg: string } {
  const palette = [
    { bg: '#ffedd5', fg: '#c2410c' },
    { bg: '#dbeafe', fg: '#1d4ed8' },
    { bg: '#dcfce7', fg: '#15803d' },
    { bg: '#f3e8ff', fg: '#7c3aed' },
  ];
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h + name.charCodeAt(i)) % palette.length;
  return palette[h];
}

export function MaterialCardRow({
  material,
  onPress,
}: {
  material: CafeMaterialRow;
  onPress?: () => void;
}) {
  const s = stockStatus(material);
  const meta = STATUS[s];
  const thumb = materialThumbColors(material.name);
  const initial = (material.name.trim()[0] ?? '?').toUpperCase();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={{
        marginHorizontal: 16,
        marginBottom: 10,
        padding: 12,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#e7e5e4',
        backgroundColor: '#fff',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
      }}
    >
      <View
        style={{
          width: 52,
          height: 52,
          borderRadius: 26,
          backgroundColor: thumb.bg,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text style={{ fontWeight: '900', fontSize: 18, color: thumb.fg }}>{initial}</Text>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: '800', color: '#1c1917' }}>{material.name}</Text>
        <Text numberOfLines={1} style={{ fontSize: 12, color: '#78716c', marginTop: 2 }}>Raw material</Text>
        <MaterialStatusBadge material={material} compact />
      </View>
      <View style={{ alignItems: 'flex-end', maxWidth: 100 }}>
        <Text style={{ fontSize: 17, fontWeight: '900', color: meta.color }}>{material.stock} {material.unit}</Text>
        <Text style={{ fontSize: 10, fontWeight: '600', color: '#a8a29e', marginTop: 2 }}>
          Reorder {material.reorder} {material.unit}
        </Text>
      </View>
      {onPress ? <Icon source="chevron-right" size={22} color="#a8a29e" /> : null}
    </Pressable>
  );
}

export function MaterialRow({
  material,
  onPress,
  trailing,
}: {
  material: CafeMaterialRow;
  onPress?: () => void;
  trailing?: React.ReactNode;
}) {
  return (
    <View>
      <MaterialCardRow material={material} onPress={onPress} />
      {trailing}
    </View>
  );
}

function movementMeta(movement: CafeMovementRow): {
  label: string;
  icon: string;
  tint: string;
  sign: string;
} {
  const notes = movement.notes?.toLowerCase() ?? '';
  if (notes.startsWith('wastage') || notes.includes('waste')) {
    return { label: 'Wastage', icon: 'delete-outline', tint: '#fee2e2', sign: '-' };
  }
  const type = movement.movementType;
  if (type === 'PURCHASE') return { label: 'Purchase', icon: 'cart-outline', tint: '#dcfce7', sign: '+' };
  if (type === 'CONSUMPTION') return { label: 'Consumption', icon: 'silverware-fork-knife', tint: '#ffedd5', sign: '-' };
  if (type === 'OPENING') return { label: 'Opening', icon: 'package-variant', tint: '#e0e7ff', sign: '+' };
  return { label: 'Adjustment', icon: 'tune', tint: '#f4f4f5', sign: '±' };
}

export function MovementRow({ movement }: { movement: CafeMovementRow }) {
  const meta = movementMeta(movement);
  const qtyColor = meta.sign === '+' ? '#15803d' : meta.sign === '-' ? '#b91c1c' : '#57534e';
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 12,
        paddingHorizontal: 16,
        gap: 12,
        borderBottomWidth: 1,
        borderBottomColor: '#f5f5f4',
      }}
    >
      <View
        style={{
          width: 44,
          height: 44,
          borderRadius: 12,
          backgroundColor: meta.tint,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon source={meta.icon} size={22} color={qtyColor} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontSize: 14, fontWeight: '800', color: '#1c1917' }}>{meta.label}</Text>
        <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: '600', marginTop: 2 }}>{movement.materialName}</Text>
        {movement.notes ? (
          <Text numberOfLines={1} style={{ fontSize: 11, color: '#78716c', marginTop: 2 }}>{movement.notes}</Text>
        ) : null}
        <Text style={{ fontSize: 11, color: '#a8a29e', marginTop: 4 }}>{formatMovementWhen(movement.movementDate)}</Text>
      </View>
      <Text style={{ fontSize: 16, fontWeight: '900', color: qtyColor }}>
        {meta.sign}{movement.quantity} {movement.unit}
      </Text>
    </View>
  );
}

export function MovementDateHeader({ label }: { label: string }) {
  return (
    <Text
      style={{
        fontSize: 12,
        fontWeight: '800',
        color: '#78716c',
        paddingHorizontal: 16,
        paddingTop: 14,
        paddingBottom: 6,
      }}
    >
      {label}
    </Text>
  );
}

export function InventoryFilterChips({
  value,
  onChange,
  counts,
}: {
  value: StockFilter;
  onChange: (f: StockFilter) => void;
  counts: { low: number; out: number };
}) {
  return (
    <View style={{ paddingHorizontal: spacing.lg }}>
      <CafeFilterChips
        value={value}
        onChange={onChange}
        options={[
          { key: 'all', label: 'All' },
          { key: 'low', label: `Low (${counts.low})` },
          { key: 'out', label: `Out (${counts.out})` },
        ]}
      />
    </View>
  );
}

export function InventoryScreenHeader({
  title,
  subtitle,
  onBack,
  onSearch,
  onFilter,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  onSearch?: () => void;
  onFilter?: () => void;
}) {
  const trailing = (
    <>
      {onSearch ? <CafeHeaderIconAction icon="magnify" onPress={onSearch} accessibilityLabel="Search" /> : null}
      {onFilter ? (
        <CafeHeaderIconAction icon="filter-variant" onPress={onFilter} accessibilityLabel="Filter" />
      ) : null}
    </>
  );
  return (
    <View style={{ paddingHorizontal: spacing.sm }}>
      <CafePageHeader title={title} subtitle={subtitle} onBack={onBack} trailing={trailing} />
    </View>
  );
}

export function InventoryPrimaryButton({
  label,
  onPress,
  loading,
  disabled,
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
}) {
  return (
    <CafePrimaryButton label={label} onPress={onPress} loading={loading} disabled={disabled} mode="contained" />
  );
}

export function InventoryUnitChips({
  options,
  value,
  onChange,
}: {
  options: string[];
  value: string;
  onChange: (u: string) => void;
}) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
      {options.map((u) => {
        const selected = value === u;
        return (
          <Pressable
            key={u}
            onPress={() => onChange(u)}
            style={{
              minWidth: 48,
              paddingVertical: 10,
              paddingHorizontal: 14,
              borderRadius: 24,
              borderWidth: 1.5,
              borderColor: selected ? INVENTORY_BRAND : '#e7e5e4',
              backgroundColor: selected ? INVENTORY_BRAND : '#fff',
            }}
          >
            <Text style={{ textAlign: 'center', fontWeight: '800', color: selected ? '#fff' : INVENTORY_BRAND }}>{u}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
