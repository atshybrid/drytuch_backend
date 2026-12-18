import React from 'react';
import { View, type ViewStyle } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import {
  Chip,
  Divider,
  Icon,
  Surface,
  Text,
  TouchableRipple,
  useTheme,
  type MD3Theme,
} from 'react-native-paper';
import { radius, spacing, typography } from '../../theme/design-tokens';
import { CafePageHeader } from './CafeDesignSystem';

export function CafeScreenScaffold({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
}) {
  const theme = useTheme();
  return (
    <View style={[{ flex: 1, backgroundColor: theme.colors.background }, style]}>{children}</View>
  );
}

export function CafeScreenHeader({
  title,
  subtitle,
  eyebrow,
  trailing,
  showBack,
}: {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  trailing?: React.ReactNode;
  /** When true (default), show back if stack can go back */
  showBack?: boolean;
}) {
  return (
    <View style={{ marginBottom: spacing.lg, marginHorizontal: -spacing.sm }}>
      <CafePageHeader
        title={title}
        subtitle={subtitle}
        eyebrow={eyebrow ? eyebrow.toUpperCase() : undefined}
        trailing={trailing}
        showBack={showBack}
        large
      />
    </View>
  );
}

export function CafeRolePill({
  label,
  hint,
}: {
  label: string;
  hint?: string;
}) {
  const theme = useTheme();
  return (
    <Surface
      style={{
        borderRadius: radius.lg,
        padding: spacing.lg,
        marginBottom: spacing.lg,
        backgroundColor: theme.colors.surface,
      }}
      elevation={1}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Surface
          style={{
            width: 48,
            height: 48,
            borderRadius: radius.md,
            backgroundColor: theme.colors.primaryContainer,
            alignItems: 'center',
            justifyContent: 'center',
          }}
          elevation={0}
        >
          <Icon source="account-circle" size={28} color={theme.colors.primary} />
        </Surface>
        <View style={{ flex: 1 }}>
          <Chip
            compact
            style={{ alignSelf: 'flex-start', backgroundColor: theme.colors.primaryContainer }}
            textStyle={{ color: theme.colors.primary, fontWeight: '800', fontSize: 12 }}
          >
            {label}
          </Chip>
          {hint ? (
            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant, marginTop: 6 }}>
              {hint}
            </Text>
          ) : null}
        </View>
      </View>
    </Surface>
  );
}

export function CafeSection({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const theme = useTheme();
  return (
    <View style={{ marginBottom: spacing.xxl }}>
      <Text style={{ ...typography.sectionTitle, color: theme.colors.onSurface }}>{title}</Text>
      {subtitle ? (
        <Text
          variant="bodySmall"
          style={{ color: theme.colors.onSurfaceVariant, marginTop: 4, marginBottom: spacing.md }}
        >
          {subtitle}
        </Text>
      ) : (
        <View style={{ height: spacing.md }} />
      )}
      {children}
    </View>
  );
}

export function CafeNavCard({ children }: { children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <Surface
      style={{
        borderRadius: radius.lg,
        overflow: 'hidden',
        backgroundColor: theme.colors.surface,
      }}
      elevation={1}
    >
      {children}
    </Surface>
  );
}

export function CafeNavRow({
  icon,
  title,
  subtitle,
  onPress,
  disabled,
  badge,
  audience,
  isLast,
}: {
  icon: string;
  title: string;
  subtitle?: string;
  onPress?: () => void;
  disabled?: boolean;
  badge?: string;
  audience?: 'Owner' | 'Manager' | 'Staff' | null;
  isLast?: boolean;
}) {
  const theme = useTheme();
  const audienceColor = audienceColorFor(theme, audience);

  return (
    <>
      <TouchableRipple
        onPress={disabled ? undefined : onPress}
        disabled={disabled || !onPress}
        borderless
        style={{ opacity: disabled ? 0.5 : 1 }}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            paddingVertical: spacing.md + 2,
            paddingHorizontal: spacing.lg,
            minHeight: 72,
          }}
        >
          <Surface
            style={{
              width: 46,
              height: 46,
              borderRadius: radius.sm,
              backgroundColor: theme.colors.primaryContainer,
              alignItems: 'center',
              justifyContent: 'center',
              marginRight: spacing.md,
            }}
            elevation={0}
          >
            <Icon source={icon} size={22} color={theme.colors.primary} />
          </Surface>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
              <Text variant="titleSmall" style={{ fontWeight: '700', flexShrink: 1 }} numberOfLines={1}>
                {title}
              </Text>
              {audience ? (
                <Chip
                  compact
                  style={{ height: 22, backgroundColor: `${audienceColor}18` }}
                  textStyle={{ fontSize: 10, fontWeight: '800', color: audienceColor, marginVertical: 0 }}
                >
                  {audience}
                </Chip>
              ) : null}
            </View>
            {subtitle ? (
              <Text
                variant="bodySmall"
                style={{ color: theme.colors.onSurfaceVariant, marginTop: 3 }}
                numberOfLines={2}
              >
                {subtitle}
              </Text>
            ) : null}
          </View>
          {badge ? (
            <Chip compact style={{ marginRight: 4 }}>{badge}</Chip>
          ) : (
            <Icon source="chevron-right" size={22} color={theme.colors.outline} />
          )}
        </View>
      </TouchableRipple>
      {!isLast ? <Divider horizontalInset /> : null}
    </>
  );
}

export function CafeInfoBanner({
  title,
  body,
  icon = 'information',
}: {
  title: string;
  body: string;
  icon?: string;
}) {
  const theme = useTheme();
  return (
    <Surface
      style={{
        borderRadius: radius.lg,
        padding: spacing.lg,
        marginBottom: spacing.lg,
        backgroundColor: theme.colors.surface,
        borderWidth: 1,
        borderColor: theme.colors.outlineVariant,
      }}
      elevation={0}
    >
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <Icon source={icon} size={22} color={theme.colors.primary} />
        <View style={{ flex: 1 }}>
          <Text variant="titleSmall" style={{ fontWeight: '800', marginBottom: 4 }}>{title}</Text>
          <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant, lineHeight: 20 }}>
            {body}
          </Text>
        </View>
      </View>
    </Surface>
  );
}

function audienceColorFor(theme: MD3Theme, audience?: string | null) {
  if (audience === 'Owner') return theme.colors.onSurface;
  if (audience === 'Manager') return theme.colors.primary;
  if (audience === 'Staff') return '#0369a1';
  return theme.colors.onSurfaceVariant;
}

/** Card row for FlatList screens (customers, passes, etc.) */
export function CafeListCard({
  icon,
  title,
  subtitle,
  onPress,
  right,
}: {
  icon: string;
  title: string;
  subtitle?: string;
  onPress?: () => void;
  right?: React.ReactNode;
}) {
  const theme = useTheme();
  return (
    <Surface
      style={{
        borderRadius: radius.lg,
        marginBottom: spacing.sm,
        backgroundColor: theme.colors.surface,
        borderWidth: 1,
        borderColor: theme.colors.outlineVariant,
      }}
      elevation={0}
    >
      <TouchableRipple onPress={onPress} disabled={!onPress} borderless style={{ borderRadius: radius.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', padding: spacing.lg, minHeight: 72 }}>
          <Surface
            style={{
              width: 44,
              height: 44,
              borderRadius: radius.sm,
              backgroundColor: theme.colors.surfaceVariant,
              alignItems: 'center',
              justifyContent: 'center',
              marginRight: spacing.md,
            }}
            elevation={0}
          >
            <Icon source={icon} size={22} color={theme.colors.primary} />
          </Surface>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text variant="titleSmall" style={{ fontWeight: '700' }} numberOfLines={1}>{title}</Text>
            {subtitle ? (
              <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant, marginTop: 3 }} numberOfLines={2}>
                {subtitle}
              </Text>
            ) : null}
          </View>
          {right ?? <Icon source="chevron-right" size={22} color={theme.colors.outline} />}
        </View>
      </TouchableRipple>
    </Surface>
  );
}

export function audienceFromMore(a?: string): 'Owner' | 'Manager' | 'Staff' | null {
  if (a === 'owner') return 'Owner';
  if (a === 'manager') return 'Manager';
  if (a === 'staff') return 'Staff';
  return null;
}
