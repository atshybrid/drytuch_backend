import React, { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { Menu, Text, useTheme } from 'react-native-paper';
import { formatInr } from '../../lib/format';
import { resolvePublicUrl } from '../../lib/media-url';
import type { CafeMenuItemRow } from '../../screens/cafe/manager/cafe-menu-types';

type Props = {
  item: CafeMenuItemRow;
  onPress?: () => void;
  onToggleActive?: () => void;
  showActions?: boolean;
};

const IMG = 48;

function DishThumb({ name, imageUrl, isVeg }: { name: string; imageUrl: string | null; isVeg: boolean }) {
  const theme = useTheme();
  const uri = imageUrl ? resolvePublicUrl(imageUrl) : null;
  const initial = (name.trim()[0] ?? '?').toUpperCase();

  return (
    <View style={{ position: 'relative' }}>
      <View
        style={{
          width: IMG,
          height: IMG,
          borderRadius: 10,
          overflow: 'hidden',
          backgroundColor: '#f4f4f5',
          borderWidth: 1,
          borderColor: theme.colors.outlineVariant,
        }}
      >
        {uri ? (
          <Image source={{ uri }} style={{ width: IMG, height: IMG }} resizeMode="cover" />
        ) : (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontSize: 17, fontWeight: '700', color: '#9ca3af', letterSpacing: -0.5 }}>{initial}</Text>
          </View>
        )}
      </View>
      {isVeg ? (
        <View
          style={{
            position: 'absolute',
            bottom: -2,
            right: -2,
            width: 10,
            height: 10,
            borderRadius: 5,
            backgroundColor: '#16a34a',
            borderWidth: 1.5,
            borderColor: '#fff',
          }}
        />
      ) : null}
    </View>
  );
}

function StatusLabel({ active }: { active: boolean }) {
  const theme = useTheme();
  if (active) {
    return (
      <Text style={{ fontSize: 11, fontWeight: '600', color: '#15803d' }}>Active</Text>
    );
  }
  return (
    <Text style={{ fontSize: 11, fontWeight: '600', color: theme.colors.onSurfaceVariant }}>Hidden</Text>
  );
}

export function CafeMenuCatalogRow({ item, onPress, onToggleActive, showActions }: Props) {
  const theme = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);

  const openRow = onPress
    ? () => onPress()
    : undefined;

  return (
    <Pressable
      onPress={openRow}
      disabled={!openRow}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 10,
        paddingHorizontal: 16,
        gap: 12,
        backgroundColor: pressed && openRow ? theme.colors.surfaceVariant : theme.colors.background,
      })}
    >
      <DishThumb name={item.name} imageUrl={item.imageUrl} isVeg={item.isVeg} />

      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
          <Text
            numberOfLines={1}
            style={{
              flex: 1,
              fontSize: 15,
              fontWeight: '700',
              color: theme.colors.onSurface,
              letterSpacing: -0.2,
            }}
          >
            {item.name}
          </Text>
          <Text
            numberOfLines={1}
            style={{
              fontSize: 15,
              fontWeight: '800',
              color: theme.colors.onSurface,
              letterSpacing: -0.3,
            }}
          >
            {formatInr(item.price)}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 3, gap: 6 }}>
          <Text
            numberOfLines={1}
            style={{ flex: 1, fontSize: 12, fontWeight: '500', color: theme.colors.onSurfaceVariant }}
          >
            {item.categoryName}
          </Text>
          <StatusLabel active={item.isActive} />
        </View>
      </View>

      {showActions && (onPress || onToggleActive) ? (
        <Menu
          visible={menuOpen}
          onDismiss={() => setMenuOpen(false)}
          anchor={
            <Pressable
              onPress={() => setMenuOpen(true)}
              hitSlop={8}
              style={{
                width: 36,
                height: 36,
                alignItems: 'center',
                justifyContent: 'center',
                marginRight: -4,
              }}
            >
              <Text style={{ fontSize: 18, fontWeight: '700', color: theme.colors.onSurfaceVariant, lineHeight: 20 }}>
                ⋮
              </Text>
            </Pressable>
          }
        >
          {onPress ? (
            <Menu.Item
              onPress={() => {
                setMenuOpen(false);
                onPress();
              }}
              title="Edit dish"
              leadingIcon="pencil-outline"
            />
          ) : null}
          {onToggleActive ? (
            <Menu.Item
              onPress={() => {
                setMenuOpen(false);
                onToggleActive();
              }}
              title={item.isActive ? 'Hide from menu' : 'Mark as live'}
              leadingIcon={item.isActive ? 'eye-off-outline' : 'eye-outline'}
            />
          ) : null}
        </Menu>
      ) : null}
    </Pressable>
  );
}
