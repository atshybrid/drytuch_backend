import React from 'react';
import { Image, View } from 'react-native';
import { Card, Chip, Icon, Text, TouchableRipple, useTheme } from 'react-native-paper';
import { formatInr } from '../../lib/format';
import { resolvePublicUrl } from '../../lib/media-url';
import type { CafeMenuItemRow } from '../../screens/cafe/manager/cafe-menu-types';
import { radius, spacing } from '../../theme/design-tokens';

type Props = {
  item: CafeMenuItemRow;
  onPress?: () => void;
  onToggleActive?: () => void;
  showToggle?: boolean;
};

export function CafeMenuItemCard({ item, onPress, onToggleActive, showToggle }: Props) {
  const theme = useTheme();
  const imageUri = item.imageUrl ? resolvePublicUrl(item.imageUrl) : null;

  return (
    <Card style={{ flex: 1, margin: spacing.xs, borderRadius: radius.lg, overflow: 'hidden' }} mode="elevated">
      <TouchableRipple onPress={onPress} disabled={!onPress} borderless style={{ borderRadius: radius.lg }}>
        <View>
          <View style={{ height: 118, backgroundColor: theme.colors.surfaceVariant }}>
            {imageUri ? (
              <Image source={{ uri: imageUri }} style={{ width: '100%', height: 118 }} resizeMode="cover" />
            ) : (
              <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                <Icon source="food" size={40} color={theme.colors.outline} />
              </View>
            )}
            {!item.isActive ? (
              <View
                style={{
                  position: 'absolute',
                  top: 8,
                  right: 8,
                  backgroundColor: 'rgba(15,23,42,0.75)',
                  paddingHorizontal: 8,
                  paddingVertical: 4,
                  borderRadius: 8,
                }}
              >
                <Text variant="labelSmall" style={{ color: '#fff', fontWeight: '700' }}>Hidden</Text>
              </View>
            ) : null}
          </View>
          <Card.Content style={{ paddingTop: spacing.md, paddingBottom: spacing.sm }}>
            <Text variant="titleSmall" numberOfLines={2} style={{ fontWeight: '800', minHeight: 40 }}>
              {item.name}
            </Text>
            <Text variant="labelSmall" style={{ color: theme.colors.onSurfaceVariant, marginTop: 2 }} numberOfLines={1}>
              {item.categoryName}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.sm }}>
              <Text variant="titleMedium" style={{ fontWeight: '800', color: theme.colors.primary }}>
                {formatInr(item.price)}
              </Text>
              <View style={{ flexDirection: 'row', gap: 4, flexShrink: 1 }}>
                {item.isVeg ? (
                  <Chip compact icon="leaf" style={{ height: 26 }} textStyle={{ fontSize: 11 }}>Veg</Chip>
                ) : null}
              </View>
            </View>
            {showToggle && onToggleActive ? (
              <Chip
                compact
                icon={item.isActive ? 'eye' : 'eye-off'}
                style={{ alignSelf: 'flex-start', marginTop: spacing.sm }}
                onPress={onToggleActive}
              >
                {item.isActive ? 'On menu' : 'Off menu'}
              </Chip>
            ) : null}
          </Card.Content>
        </View>
      </TouchableRipple>
    </Card>
  );
}
