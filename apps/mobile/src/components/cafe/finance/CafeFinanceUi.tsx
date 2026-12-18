import React from 'react';
import { Pressable, View } from 'react-native';
import { Icon, Text, useTheme } from 'react-native-paper';
import { formatInr } from '../../../lib/format';
import { CafePageHeader, cafeStatusColors } from '../CafeDesignSystem';
import { radius, spacing } from '../../../theme/design-tokens';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export function CafeFinanceCompactHeader({
  title,
  subtitle,
  onBack,
  right,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  right?: React.ReactNode;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={{
        paddingTop: insets.top,
        paddingBottom: spacing.xs,
        paddingHorizontal: spacing.sm,
        backgroundColor: theme.colors.background,
        borderBottomWidth: 1,
        borderBottomColor: theme.colors.outlineVariant,
      }}
    >
      <CafePageHeader title={title} subtitle={subtitle} onBack={onBack} right={right} showBack />
    </View>
  );
}

export function CafeFinanceStatusBadge({ status }: { status: string }) {
  const s = status.toUpperCase();
  let tone: 'warning' | 'success' | 'error' | 'neutral' = 'neutral';
  let label = status;
  if (s === 'SUBMITTED' || s === 'PENDING') {
    tone = 'warning';
    label = 'Pending';
  } else if (s === 'APPROVED' || s === 'VERIFIED') {
    tone = 'success';
    label = s === 'VERIFIED' ? 'Verified' : 'Approved';
  } else if (s === 'REJECTED') {
    tone = 'error';
    label = 'Rejected';
  }
  const colors = cafeStatusColors(tone);
  return (
    <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, backgroundColor: colors.bg }}>
      <Text style={{ fontSize: 11, fontWeight: '700', color: colors.fg }}>{label}</Text>
    </View>
  );
}

export function CafeFinanceFilterChip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={{
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.sm,
        borderRadius: 20,
        backgroundColor: selected ? theme.colors.primary : theme.colors.surface,
        borderWidth: selected ? 0 : 1,
        borderColor: theme.colors.outlineVariant,
      }}
    >
      <Text
        style={{
          fontSize: 13,
          fontWeight: '700',
          color: selected ? theme.colors.onPrimary : theme.colors.onSurfaceVariant,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function CafeFinanceMoneyHero({
  label,
  amount,
  rows,
}: {
  label: string;
  amount: number;
  rows?: Array<{ label: string; value: string }>;
}) {
  const theme = useTheme();
  return (
    <View
      style={{
        marginHorizontal: 16,
        marginTop: 12,
        padding: 16,
        borderRadius: 12,
        backgroundColor: theme.colors.surface,
        borderWidth: 1,
        borderColor: theme.colors.outlineVariant,
      }}
    >
      <Text style={{ fontSize: 12, fontWeight: '600', color: theme.colors.onSurfaceVariant, letterSpacing: 0.3 }}>
        {label.toUpperCase()}
      </Text>
      <Text style={{ fontSize: 32, fontWeight: '800', letterSpacing: -1, marginTop: 4, color: theme.colors.onSurface }}>
        {formatInr(amount)}
      </Text>
      {rows?.map((r) => (
        <View
          key={r.label}
          style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 }}
        >
          <Text style={{ fontSize: 13, color: theme.colors.onSurfaceVariant }}>{r.label}</Text>
          <Text style={{ fontSize: 13, fontWeight: '700', color: theme.colors.onSurface }}>{r.value}</Text>
        </View>
      ))}
    </View>
  );
}

export function CafeFinanceQuickAction({
  icon,
  label,
  tint,
  onPress,
}: {
  icon: string;
  label: string;
  tint: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={{
        flex: 1,
        alignItems: 'center',
        paddingVertical: 10,
        paddingHorizontal: 4,
        borderRadius: 10,
        backgroundColor: theme.colors.surface,
        borderWidth: 1,
        borderColor: theme.colors.outlineVariant,
        minWidth: 0,
      }}
    >
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: 10,
          backgroundColor: tint,
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: 6,
        }}
      >
        <Icon source={icon} size={20} color="#0f172a" />
      </View>
      <Text numberOfLines={2} style={{ fontSize: 11, fontWeight: '700', textAlign: 'center', color: theme.colors.onSurface }}>
        {label}
      </Text>
    </Pressable>
  );
}

export function CafeFinanceListRow({
  title,
  subtitle,
  amount,
  amountTone,
  meta,
  status,
  onPress,
  icon,
  iconTint,
}: {
  title: string;
  subtitle?: string;
  amount?: string;
  amountTone?: 'in' | 'out' | 'neutral';
  meta?: string;
  status?: string;
  onPress?: () => void;
  icon?: string;
  iconTint?: string;
}) {
  const theme = useTheme();
  const amtColor =
    amountTone === 'in' ? '#15803d' : amountTone === 'out' ? '#b91c1c' : theme.colors.onSurface;

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 12,
        paddingHorizontal: 16,
        gap: 12,
        backgroundColor: pressed && onPress ? theme.colors.surfaceVariant : theme.colors.background,
      })}
    >
      {icon ? (
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: 10,
            backgroundColor: iconTint ?? '#f1f5f9',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon source={icon} size={20} color="#334155" />
        </View>
      ) : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ fontSize: 15, fontWeight: '700', color: theme.colors.onSurface }}>
          {title}
        </Text>
        {subtitle ? (
          <Text numberOfLines={1} style={{ fontSize: 12, color: theme.colors.onSurfaceVariant, marginTop: 2 }}>
            {subtitle}
          </Text>
        ) : null}
        {meta ? (
          <Text numberOfLines={1} style={{ fontSize: 11, color: theme.colors.onSurfaceVariant, marginTop: 3 }}>
            {meta}
          </Text>
        ) : null}
      </View>
      <View style={{ alignItems: 'flex-end', gap: 4 }}>
        {amount ? (
          <Text style={{ fontSize: 15, fontWeight: '800', color: amtColor }}>{amount}</Text>
        ) : null}
        {status ? <CafeFinanceStatusBadge status={status} /> : null}
      </View>
    </Pressable>
  );
}

export function CafeFinanceStickyBar({
  label,
  onPress,
  loading,
  mode = 'contained',
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  mode?: 'contained' | 'outlined';
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const bg = mode === 'contained' ? theme.colors.primary : theme.colors.surface;
  const fg = mode === 'contained' ? theme.colors.onPrimary : theme.colors.primary;

  return (
    <View
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        paddingHorizontal: 16,
        paddingTop: 10,
        paddingBottom: insets.bottom + 10,
        backgroundColor: theme.colors.background,
        borderTopWidth: 1,
        borderTopColor: theme.colors.outlineVariant,
      }}
    >
      <Pressable
        onPress={onPress}
        disabled={loading}
        style={{
          height: 48,
          borderRadius: 10,
          backgroundColor: bg,
          borderWidth: mode === 'outlined' ? 1 : 0,
          borderColor: theme.colors.primary,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: loading ? 0.7 : 1,
        }}
      >
        <Text style={{ fontSize: 15, fontWeight: '800', color: fg }}>{label}</Text>
      </Pressable>
    </View>
  );
}

export function CafeFinanceSectionTitle({ children }: { children: string }) {
  const theme = useTheme();
  return (
    <Text
      style={{
        fontSize: 13,
        fontWeight: '800',
        color: theme.colors.onSurfaceVariant,
        marginHorizontal: 16,
        marginTop: 20,
        marginBottom: 8,
        letterSpacing: 0.2,
      }}
    >
      {children}
    </Text>
  );
}

export function CafeFinanceDivider({ inset = 16 }: { inset?: number }) {
  const theme = useTheme();
  return <View style={{ height: 1, backgroundColor: theme.colors.outlineVariant, marginLeft: inset }} />;
}

export function CafeReconRow({
  label,
  value,
  emphasis,
  tone,
}: {
  label: string;
  value: string;
  emphasis?: boolean;
  tone?: 'ok' | 'warn';
}) {
  const theme = useTheme();
  let color = theme.colors.onSurface;
  if (tone === 'ok') color = '#15803d';
  if (tone === 'warn') color = '#b91c1c';
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 }}>
      <Text style={{ fontSize: 14, color: theme.colors.onSurfaceVariant }}>{label}</Text>
      <Text style={{ fontSize: emphasis ? 17 : 14, fontWeight: emphasis ? '800' : '700', color }}>{value}</Text>
    </View>
  );
}
