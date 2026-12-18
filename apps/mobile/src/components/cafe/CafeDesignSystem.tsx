/**
 * Gumasta Cafe — single design system for all cafe screens.
 * Reference: warm terracotta primary, white cards, 12px radius, subtle borders.
 */
import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import {
  Button,
  Icon,
  IconButton,
  Searchbar,
  Surface,
  Text,
  TouchableRipple,
  useTheme,
} from 'react-native-paper';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { radius, spacing, typography, touchTarget } from '../../theme/design-tokens';
import { cafeSemantic, cafeStatusColors, type CafeStatusTone } from '../../theme/cafe-semantic';

export { cafeSemantic, cafeStatusColors, type CafeStatusTone };

/** Full-screen shell with optional top safe area (stack screens without native header). */
export function CafeScreenShell({
  children,
  style,
  safeTop = true,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
  safeTop?: boolean;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        {
          flex: 1,
          backgroundColor: theme.colors.background,
          paddingTop: safeTop ? Math.max(insets.top, 8) + 4 : 0,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/** Standard header: ← title + subtitle + trailing actions */
export function CafePageHeader({
  title,
  subtitle,
  eyebrow,
  onBack,
  showBack = true,
  trailing,
  right,
  large,
}: {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  onBack?: () => void;
  showBack?: boolean;
  trailing?: React.ReactNode;
  /** Alias for trailing (finance screens) */
  right?: React.ReactNode;
  /** Hub screens (Staff & HR, Reports) */
  large?: boolean;
}) {
  const theme = useTheme();
  const navigation = useNavigation();
  const goBack = onBack ?? (() => navigation.goBack());
  const canBack = showBack && navigation.canGoBack();
  const actions = trailing ?? right;

  return (
    <View style={{ paddingHorizontal: spacing.sm, paddingBottom: spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', minHeight: touchTarget }}>
        {canBack ? (
          <Pressable onPress={goBack} hitSlop={10} style={{ padding: spacing.sm, marginRight: 2 }}>
            <Icon source="arrow-left" size={24} color={theme.colors.onSurface} />
          </Pressable>
        ) : (
          <View style={{ width: spacing.xs }} />
        )}
        <View style={{ flex: 1, paddingTop: 2, minWidth: 0 }}>
          {eyebrow ? (
            <Text style={{ ...typography.eyebrow, color: theme.colors.onSurfaceVariant, marginBottom: 4 }}>
              {eyebrow}
            </Text>
          ) : null}
          <Text
            style={{
              ...(large ? typography.screenTitle : typography.pageTitle),
              color: theme.colors.onSurface,
            }}
            numberOfLines={2}
          >
            {title}
          </Text>
          {subtitle ? (
            <Text
              style={{
                fontSize: 13,
                lineHeight: 18,
                color: theme.colors.onSurfaceVariant,
                marginTop: spacing.xs,
              }}
              numberOfLines={3}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>
        {actions ? <View style={{ flexDirection: 'row', alignItems: 'center' }}>{actions}</View> : null}
      </View>
    </View>
  );
}

export function CafeSectionHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  const theme = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        marginBottom: spacing.md,
        gap: spacing.sm,
      }}
    >
      <View style={{ flex: 1 }}>
        <Text style={{ ...typography.sectionTitle, color: theme.colors.onSurface }}>{title}</Text>
        {subtitle ? (
          <Text style={{ fontSize: 12, color: theme.colors.onSurfaceVariant, marginTop: 4 }}>{subtitle}</Text>
        ) : null}
      </View>
      {action}
    </View>
  );
}

export function CafeSurfaceCard({
  children,
  style,
  onPress,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
}) {
  const theme = useTheme();
  const shell = (
    <Surface
      style={[
        {
          borderRadius: radius.lg,
          backgroundColor: theme.colors.surface,
          borderWidth: 1,
          borderColor: theme.colors.outlineVariant,
          padding: spacing.lg,
          marginBottom: spacing.md,
        },
        style,
      ]}
      elevation={0}
    >
      {children}
    </Surface>
  );
  if (!onPress) return shell;
  return (
    <TouchableRipple onPress={onPress} borderless style={{ borderRadius: radius.lg }}>
      {shell}
    </TouchableRipple>
  );
}

export type CafeMetricCell = {
  label: string;
  value: number | string;
  tone?: CafeStatusTone;
  icon?: string;
};

export function CafeMetricGrid({
  items,
  horizontal,
}: {
  items: CafeMetricCell[];
  horizontal?: boolean;
}) {
  if (horizontal) {
    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: spacing.xs, gap: spacing.sm }}
        style={{ marginBottom: spacing.lg }}
      >
        {items.map((c) => (
          <CafeMetricCard key={c.label} {...c} compact />
        ))}
      </ScrollView>
    );
  }
  return (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: spacing.sm,
        marginBottom: spacing.lg,
      }}
    >
      {items.map((c) => (
        <View key={c.label} style={{ width: '48%', flexGrow: 1 }}>
          <CafeMetricCard {...c} />
        </View>
      ))}
    </View>
  );
}

export function CafeMetricCard({
  label,
  value,
  tone = 'neutral',
  icon,
  compact,
}: CafeMetricCell & { compact?: boolean }) {
  const colors = cafeStatusColors(tone);
  return (
    <View
      style={{
        flex: compact ? 0 : 1,
        minWidth: compact ? 120 : undefined,
        backgroundColor: colors.bg,
        borderRadius: radius.md,
        padding: compact ? spacing.md : spacing.lg,
        marginRight: compact ? spacing.sm : 0,
      }}
    >
      {icon ? <Icon source={icon} size={20} color={colors.fg} /> : null}
      <Text
        style={{
          fontSize: compact ? 22 : 24,
          fontWeight: '900',
          color: colors.fg,
          marginTop: icon ? 6 : 0,
        }}
      >
        {value}
      </Text>
      <Text style={{ fontSize: 11, fontWeight: '700', color: colors.fg, opacity: 0.9, marginTop: 2 }}>
        {label}
      </Text>
    </View>
  );
}

export function CafeFilterChips<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: Array<{ key: T; label: string }>;
  onChange: (key: T) => void;
}) {
  const theme = useTheme();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ marginBottom: spacing.md }}
      contentContainerStyle={{ gap: spacing.sm }}
    >
      {options.map((c) => {
        const selected = value === c.key;
        return (
          <Pressable key={c.key} onPress={() => onChange(c.key)}>
            <View
              style={{
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.sm,
                borderRadius: 20,
                backgroundColor: selected ? theme.colors.primary : theme.colors.surfaceVariant,
                borderWidth: selected ? 0 : 1,
                borderColor: theme.colors.outlineVariant,
              }}
            >
              <Text
                style={{
                  fontWeight: '700',
                  fontSize: 13,
                  color: selected ? theme.colors.onPrimary : theme.colors.onSurfaceVariant,
                }}
              >
                {c.label}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function CafeSearchField({
  value,
  onChangeText,
  placeholder = 'Search…',
  trailing,
}: {
  value: string;
  onChangeText: (t: string) => void;
  placeholder?: string;
  trailing?: React.ReactNode;
}) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.lg }}>
      <Searchbar
        placeholder={placeholder}
        value={value}
        onChangeText={onChangeText}
        style={{
          flex: 1,
          backgroundColor: theme.colors.surface,
          borderWidth: 1,
          borderColor: theme.colors.outlineVariant,
          elevation: 0,
        }}
        inputStyle={{ fontSize: 14, minHeight: 0 }}
      />
      {trailing}
    </View>
  );
}

export function CafeStatusChip({
  label,
  tone = 'neutral',
  icon,
}: {
  label: string;
  tone?: CafeStatusTone;
  icon?: string;
}) {
  const colors = cafeStatusColors(tone);
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        backgroundColor: colors.bg,
        paddingHorizontal: spacing.sm,
        paddingVertical: 4,
        borderRadius: radius.sm,
        gap: 4,
      }}
    >
      {icon ? <Icon source={icon} size={14} color={colors.fg} /> : null}
      <Text style={{ fontSize: 10, fontWeight: '800', color: colors.fg }}>{label}</Text>
    </View>
  );
}

export function CafeInfoBanner({
  title,
  body,
  tone = 'warning',
  icon = 'information',
  actionLabel,
  onAction,
}: {
  title?: string;
  body: string;
  tone?: CafeStatusTone;
  icon?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const colors = cafeStatusColors(tone);
  return (
    <View
      style={{
        marginTop: spacing.lg,
        padding: spacing.lg,
        borderRadius: radius.lg,
        backgroundColor: colors.soft,
        borderWidth: 1,
        borderColor: colors.bg,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
        <Icon source={icon} size={22} color={colors.fg} />
        <View style={{ flex: 1, marginLeft: spacing.md }}>
          {title ? (
            <Text style={{ fontWeight: '800', fontSize: 14, color: colors.fg, marginBottom: 4 }}>{title}</Text>
          ) : null}
          <Text style={{ fontSize: 13, lineHeight: 20, color: colors.fg }}>{body}</Text>
        </View>
      </View>
      {actionLabel && onAction ? (
        <Button mode="outlined" onPress={onAction} style={{ marginTop: spacing.md, borderRadius: radius.sm }}>
          {actionLabel}
        </Button>
      ) : null}
    </View>
  );
}

export function CafePrimaryButton({
  label,
  onPress,
  loading,
  disabled,
  mode = 'contained',
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  mode?: 'contained' | 'outlined' | 'text';
}) {
  const theme = useTheme();
  return (
    <Button
      mode={mode}
      onPress={onPress}
      loading={loading}
      disabled={disabled || loading}
      style={{ borderRadius: radius.md }}
      buttonColor={mode === 'contained' ? theme.colors.primary : undefined}
    >
      {label}
    </Button>
  );
}

export function CafeLoadingState({ message = 'Loading…' }: { message?: string }) {
  const theme = useTheme();
  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        padding: spacing.xxl,
        backgroundColor: theme.colors.background,
      }}
    >
      <ActivityIndicator size="large" color={theme.colors.primary} />
      <Text style={{ marginTop: spacing.md, color: theme.colors.onSurfaceVariant, fontSize: 14 }}>{message}</Text>
    </View>
  );
}

export function CafeEmptyState({ message, icon = 'inbox' }: { message: string; icon?: string }) {
  const theme = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingVertical: spacing.xxxl, paddingHorizontal: spacing.lg }}>
      <Icon source={icon} size={40} color={theme.colors.outline} />
      <Text
        style={{
          marginTop: spacing.md,
          fontSize: 15,
          textAlign: 'center',
          color: theme.colors.onSurfaceVariant,
          lineHeight: 22,
        }}
      >
        {message}
      </Text>
    </View>
  );
}

export function CafeErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <View style={{ paddingVertical: spacing.xxl }}>
      <CafeEmptyState message={message} icon="alert-circle-outline" />
      {onRetry ? (
        <CafePrimaryButton label="Try again" onPress={onRetry} mode="outlined" />
      ) : null}
    </View>
  );
}

/** Header icon actions (search, filter, menu) */
export function CafeHeaderIconAction({
  icon,
  onPress,
  accessibilityLabel,
}: {
  icon: string;
  onPress: () => void;
  accessibilityLabel?: string;
}) {
  const theme = useTheme();
  return (
    <IconButton
      icon={icon}
      size={22}
      iconColor={theme.colors.onSurfaceVariant}
      onPress={onPress}
      accessibilityLabel={accessibilityLabel}
    />
  );
}
