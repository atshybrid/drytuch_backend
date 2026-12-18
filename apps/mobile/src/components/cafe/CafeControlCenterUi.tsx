import React from 'react';
import { Pressable, View } from 'react-native';
import { Icon, Text, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { MoreHero } from '../../lib/cafe-more-control';
import type { CafeMoreEntry } from '../../lib/cafe-more-sections';
import { CafePageHeader, CafeHeaderIconAction } from './CafeDesignSystem';
import { spacing } from '../../theme/design-tokens';

export function ControlCenterHeader({
  onSearch,
  onProfile,
  showBack,
}: {
  onSearch: () => void;
  onProfile: () => void;
  showBack?: boolean;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={{
        paddingTop: insets.top + 4,
        backgroundColor: theme.colors.background,
        paddingHorizontal: spacing.sm,
      }}
    >
      <CafePageHeader
        title="More"
        showBack={showBack}
        trailing={
          <>
            <CafeHeaderIconAction icon="magnify" onPress={onSearch} accessibilityLabel="Search" />
            <Pressable
              onPress={onProfile}
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                backgroundColor: theme.colors.primaryContainer,
                alignItems: 'center',
                justifyContent: 'center',
                marginRight: 4,
              }}
            >
              <Text style={{ fontSize: 13, fontWeight: '800', color: theme.colors.primary }}>Me</Text>
            </Pressable>
          </>
        }
      />
    </View>
  );
}

export function ControlCenterHero({ hero }: { hero: MoreHero }) {
  const theme = useTheme();
  return (
    <View
      style={{
        marginHorizontal: 16,
        marginTop: 4,
        marginBottom: 12,
        padding: 14,
        borderRadius: 12,
        backgroundColor: hero.tint,
        borderWidth: 1,
        borderColor: theme.colors.outlineVariant,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
      }}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 10,
          backgroundColor: 'rgba(255,255,255,0.65)',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon source={hero.icon} size={22} color={theme.colors.onSurface} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 16, fontWeight: '800', color: theme.colors.onSurface }}>{hero.title}</Text>
        <Text style={{ fontSize: 12, fontWeight: '500', color: theme.colors.onSurfaceVariant, marginTop: 2 }}>
          {hero.subtitle}
        </Text>
      </View>
    </View>
  );
}

export function ControlCenterSearchBar({ onPress }: { onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={{
        marginHorizontal: 16,
        marginBottom: 12,
        height: 42,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: theme.colors.outlineVariant,
        backgroundColor: theme.colors.surface,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        gap: 8,
      }}
    >
      <Icon source="magnify" size={20} color={theme.colors.onSurfaceVariant} />
      <Text style={{ fontSize: 14, color: theme.colors.onSurfaceVariant, flex: 1 }}>
        Search menu, inventory, bills, customers…
      </Text>
    </Pressable>
  );
}

export function ControlCenterSectionTitle({ title }: { title: string }) {
  const theme = useTheme();
  return (
    <Text
      style={{
        marginHorizontal: 16,
        marginTop: 14,
        marginBottom: 6,
        fontSize: 12,
        fontWeight: '700',
        letterSpacing: 0.6,
        color: theme.colors.onSurfaceVariant,
        textTransform: 'uppercase',
      }}
    >
      {title}
    </Text>
  );
}

export function ControlCenterModuleRow({
  item,
  onPress,
  isLast,
}: {
  item: CafeMoreEntry;
  onPress: () => void;
  isLast?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 10,
        paddingHorizontal: 12,
        backgroundColor: pressed ? theme.colors.surfaceVariant : 'transparent',
        borderBottomWidth: isLast ? 0 : 1,
        borderBottomColor: theme.colors.outlineVariant,
        gap: 10,
      })}
    >
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: 9,
          backgroundColor: item.iconTint ?? theme.colors.primaryContainer,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon source={item.icon} size={20} color="#334155" />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ fontSize: 15, fontWeight: '700', color: theme.colors.onSurface }}>
          {item.title}
        </Text>
        {item.subtitle ? (
          <Text numberOfLines={1} style={{ fontSize: 11, color: theme.colors.onSurfaceVariant, marginTop: 2 }}>
            {item.subtitle}
          </Text>
        ) : null}
      </View>
      {item.badge != null && item.badge > 0 ? (
        <View style={{ minWidth: 22, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 10, backgroundColor: '#fee2e2' }}>
          <Text style={{ fontSize: 11, fontWeight: '800', color: '#b91c1c', textAlign: 'center' }}>{item.badge}</Text>
        </View>
      ) : null}
      <Icon source="chevron-right" size={20} color={theme.colors.outline} />
    </Pressable>
  );
}

export function ControlCenterModuleGroup({
  children,
}: {
  children: React.ReactNode;
}) {
  const theme = useTheme();
  return (
    <View
      style={{
        marginHorizontal: 16,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: theme.colors.outlineVariant,
        backgroundColor: theme.colors.surface,
        overflow: 'hidden',
      }}
    >
      {children}
    </View>
  );
}
