import React from 'react';
import { Pressable, View } from 'react-native';
import { Icon, Searchbar, Text, useTheme } from 'react-native-paper';
import type { CafeMaterialRow } from '../../../screens/cafe/manager/cafe-inventory-types';
import { cafeDashboardAccent } from '../../../lib/cafe-dashboard-theme';

const BRAND = '#78350f';

export type RawUsageFilter = 'all' | 'used' | 'unused';

export function formatRawUsageDate(isoDate: string): string {
  const d = new Date(`${isoDate}T12:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function KitchenRawDateAnchor({
  businessDate,
  onPress,
}: {
  businessDate: string;
  onPress: () => void;
}) {
  const accent = cafeDashboardAccent('kitchen');
  return (
    <Pressable
      onPress={onPress}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingHorizontal: 16,
        paddingTop: 4,
        paddingBottom: 12,
      }}
    >
      <Text style={{ fontSize: 15, fontWeight: '800', flex: 1 }}>{formatRawUsageDate(businessDate)}</Text>
      <Icon source="calendar" size={22} color={accent.primary} />
    </Pressable>
  );
}

export function KitchenRawStatsStrip({
  materialsUsed,
  totalQty,
  unitLabel,
}: {
  materialsUsed: number;
  totalQty: number;
  unitLabel: string;
}) {
  return (
    <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 16, marginBottom: 14 }}>
      <StatCard label="Materials used" value={String(materialsUsed)} />
      <StatCard
        label="Total quantity"
        value={totalQty > 0 ? `${totalQty} ${unitLabel}` : '0'}
      />
    </View>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <View
      style={{
        flex: 1,
        paddingVertical: 14,
        paddingHorizontal: 12,
        borderRadius: 14,
        backgroundColor: '#dcfce7',
        borderWidth: 1,
        borderColor: '#86efac',
      }}
    >
      <Text style={{ fontSize: 11, fontWeight: '700', color: '#166534' }}>{label}</Text>
      <Text style={{ fontSize: 22, fontWeight: '900', color: '#14532d', marginTop: 4 }} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

export function KitchenRawFilterTabs({
  value,
  onChange,
}: {
  value: RawUsageFilter;
  onChange: (v: RawUsageFilter) => void;
}) {
  const theme = useTheme();
  const accent = cafeDashboardAccent('kitchen');
  const tabs: { key: RawUsageFilter; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'used', label: 'Used' },
    { key: 'unused', label: 'Not used' },
  ];
  return (
    <View
      style={{
        flexDirection: 'row',
        marginHorizontal: 16,
        marginBottom: 12,
        padding: 4,
        borderRadius: 12,
        backgroundColor: accent.soft,
      }}
    >
      {tabs.map((t) => {
        const on = value === t.key;
        return (
          <Pressable
            key={t.key}
            onPress={() => onChange(t.key)}
            style={{
              flex: 1,
              paddingVertical: 8,
              borderRadius: 9,
              backgroundColor: on ? theme.colors.surface : 'transparent',
            }}
          >
            <Text
              style={{
                textAlign: 'center',
                fontWeight: on ? '800' : '600',
                fontSize: 12,
                color: on ? accent.primary : theme.colors.onSurfaceVariant,
              }}
            >
              {t.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function KitchenRawSearch({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <Searchbar
      placeholder="Search material…"
      value={value}
      onChangeText={onChange}
      style={{ marginHorizontal: 16, marginBottom: 10, height: 44 }}
      inputStyle={{ minHeight: 0 }}
    />
  );
}

export function KitchenRawMaterialRow({
  material,
  usedTodayQty,
  onLog,
}: {
  material: CafeMaterialRow;
  usedTodayQty: number;
  onLog: () => void;
}) {
  const theme = useTheme();
  const initial = (material.name.trim()[0] ?? '?').toUpperCase();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 12,
        paddingHorizontal: 16,
        gap: 12,
        borderBottomWidth: 1,
        borderBottomColor: theme.colors.outlineVariant,
      }}
    >
      <View
        style={{
          width: 48,
          height: 48,
          borderRadius: 10,
          backgroundColor: '#f5f5f4',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text style={{ fontSize: 18, fontWeight: '900', color: '#78716c' }}>{initial}</Text>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: '800' }}>{material.name}</Text>
        <Text style={{ fontSize: 12, color: theme.colors.onSurfaceVariant, marginTop: 2 }}>
          Current: {material.stock} {material.unit}
          {usedTodayQty > 0 ? ` · Used today ${usedTodayQty} ${material.unit}` : ''}
        </Text>
      </View>
      <Pressable
        onPress={onLog}
        style={{
          paddingVertical: 8,
          paddingHorizontal: 12,
          borderRadius: 10,
          backgroundColor: BRAND,
        }}
      >
        <Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>Log usage</Text>
      </Pressable>
    </View>
  );
}

export function KitchenRawEmptyMaterials() {
  const theme = useTheme();
  return (
    <View style={{ padding: 32, alignItems: 'center' }}>
      <Icon source="basket-outline" size={48} color={theme.colors.onSurfaceVariant} />
      <Text style={{ fontSize: 16, fontWeight: '800', marginTop: 12, textAlign: 'center' }}>No materials yet</Text>
      <Text style={{ fontSize: 13, color: theme.colors.onSurfaceVariant, marginTop: 8, textAlign: 'center' }}>
        Ask your manager to add raw materials in inventory. Then you can log kitchen usage here.
      </Text>
    </View>
  );
}
