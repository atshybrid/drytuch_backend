import React from 'react';
import { Pressable, View } from 'react-native';
import { Icon, Text, useTheme } from 'react-native-paper';
import type { PassFilterTab } from '../../../lib/cafe-pass-types';
import { CafeHeaderIconAction, CafeMetricGrid, CafePageHeader, cafeSemantic } from '../CafeDesignSystem';
import { spacing } from '../../../theme/design-tokens';

export const PASS_BRAND = cafeSemantic.brand;

export function PassesScreenHeader({
  title,
  subtitle,
  onSearch,
  onMore,
}: {
  title: string;
  subtitle?: string;
  onSearch?: () => void;
  onMore?: () => void;
}) {
  const trailing = (
    <>
      {onSearch ? <CafeHeaderIconAction icon="magnify" onPress={onSearch} /> : null}
      {onMore ? <CafeHeaderIconAction icon="dots-vertical" onPress={onMore} /> : null}
    </>
  );
  return (
    <View style={{ paddingHorizontal: spacing.sm }}>
      <CafePageHeader title={title} subtitle={subtitle} trailing={trailing} />
    </View>
  );
}

export function PassSummaryStrip({
  active,
  expiring,
  expired,
}: {
  active: number;
  expiring: number;
  expired: number;
}) {
  return (
    <View style={{ paddingHorizontal: spacing.lg, marginBottom: spacing.md }}>
      <CafeMetricGrid
        horizontal
        items={[
          { label: 'Active', value: active, tone: 'success' },
          { label: 'Expiring', value: expiring, tone: 'warning' },
          { label: 'Expired', value: expired, tone: 'error' },
        ]}
      />
    </View>
  );
}

export function PassFilterSegments({
  value,
  onChange,
}: {
  value: PassFilterTab;
  onChange: (v: PassFilterTab) => void;
}) {
  const theme = useTheme();
  const tabs: { key: PassFilterTab; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'active', label: 'Active' },
    { key: 'expiring', label: 'Expiring' },
    { key: 'expired', label: 'Expired' },
  ];
  return (
    <View
      style={{
        flexDirection: 'row',
        marginHorizontal: 16,
        marginBottom: 10,
        padding: 3,
        borderRadius: 10,
        backgroundColor: theme.colors.surfaceVariant,
      }}
    >
      {tabs.map((t) => {
        const selected = value === t.key;
        return (
          <Pressable
            key={t.key}
            onPress={() => onChange(t.key)}
            style={{
              flex: 1,
              paddingVertical: 8,
              borderRadius: 8,
              backgroundColor: selected ? theme.colors.surface : 'transparent',
            }}
          >
            <Text
              style={{
                textAlign: 'center',
                fontSize: 12,
                fontWeight: selected ? '800' : '600',
                color: selected ? theme.colors.onSurface : theme.colors.onSurfaceVariant,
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

export function PassPrimaryButton({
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
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={{
        marginHorizontal: 16,
        marginBottom: 12,
        backgroundColor: disabled ? '#d6d3d1' : PASS_BRAND,
        borderRadius: 12,
        paddingVertical: 14,
        alignItems: 'center',
        opacity: loading ? 0.85 : 1,
      }}
    >
      <Text style={{ color: '#fff', fontWeight: '800', fontSize: 15 }}>{loading ? 'Please wait…' : label}</Text>
    </Pressable>
  );
}

export function PassEmptyState({
  title,
  message,
  actionLabel,
  onAction,
}: {
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const theme = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingHorizontal: 32, paddingVertical: 48 }}>
      <View
        style={{
          width: 56,
          height: 56,
          borderRadius: 28,
          backgroundColor: theme.colors.surfaceVariant,
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: 16,
        }}
      >
        <Icon source="ticket-account" size={28} color={theme.colors.onSurfaceVariant} />
      </View>
      <Text style={{ fontSize: 17, fontWeight: '800', textAlign: 'center', color: theme.colors.onSurface }}>{title}</Text>
      <Text
        style={{
          fontSize: 14,
          textAlign: 'center',
          marginTop: 8,
          lineHeight: 20,
          color: theme.colors.onSurfaceVariant,
        }}
      >
        {message}
      </Text>
      {actionLabel && onAction ? (
        <Pressable
          onPress={onAction}
          style={{
            marginTop: 20,
            paddingVertical: 12,
            paddingHorizontal: 20,
            borderRadius: 12,
            backgroundColor: PASS_BRAND,
          }}
        >
          <Text style={{ color: '#fff', fontWeight: '800' }}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
