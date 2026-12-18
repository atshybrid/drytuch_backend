import React from 'react';
import { View } from 'react-native';
import { Icon, IconButton, Text, TouchableRipple, useTheme } from 'react-native-paper';
import type { CafeMenuCategoryRow } from '../../screens/cafe/manager/cafe-menu-types';
import { spacing } from '../../theme/design-tokens';

type Props = {
  category: CafeMenuCategoryRow;
  onPress?: () => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  onDelete?: () => void;
  canMoveUp: boolean;
  canMoveDown: boolean;
};

export function CafeMenuCategoryListRow({
  category,
  onPress,
  onMoveUp,
  onMoveDown,
  onDelete,
  canMoveUp,
  canMoveDown,
}: Props) {
  const theme = useTheme();
  const meta = [
    `${category.itemCount} dish${category.itemCount === 1 ? '' : 'es'}`,
    category.mealSlot,
    !category.isActive ? 'Inactive' : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <TouchableRipple onPress={onPress} disabled={!onPress} borderless>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingVertical: 10,
          paddingLeft: spacing.lg,
          paddingRight: spacing.xs,
          minHeight: 56,
        }}
      >
        <View style={{ flex: 1, minWidth: 0, paddingRight: spacing.sm }}>
          <Text variant="titleSmall" style={{ fontWeight: '700' }} numberOfLines={1}>
            {category.name}
          </Text>
          <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant, marginTop: 3 }} numberOfLines={1}>
            {meta}
          </Text>
        </View>
        {onMoveUp ? (
          <IconButton icon="chevron-up" size={18} disabled={!canMoveUp} onPress={onMoveUp} style={{ margin: 0 }} />
        ) : null}
        {onMoveDown ? (
          <IconButton icon="chevron-down" size={18} disabled={!canMoveDown} onPress={onMoveDown} style={{ margin: 0 }} />
        ) : null}
        {onDelete ? (
          <IconButton icon="trash-can-outline" size={18} iconColor={theme.colors.error} onPress={onDelete} style={{ margin: 0 }} />
        ) : null}
        <Icon source="chevron-right" size={20} color={theme.colors.outline} />
      </View>
    </TouchableRipple>
  );
}
