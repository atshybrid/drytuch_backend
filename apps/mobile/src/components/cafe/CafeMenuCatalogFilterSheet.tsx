import React from 'react';
import { Modal, Pressable, View } from 'react-native';
import { Button, Divider, Switch, Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type Props = {
  visible: boolean;
  onClose: () => void;
  vegOnly: boolean;
  onVegOnlyChange: (v: boolean) => void;
  showCategoryAdmin?: boolean;
  onOpenCategoryAdmin?: () => void;
};

export function CafeMenuCatalogFilterSheet({
  visible,
  onClose,
  vegOnly,
  onVegOnlyChange,
  showCategoryAdmin,
  onOpenCategoryAdmin,
}: Props) {
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.4)' }} onPress={onClose} />
        <View
          style={{
            backgroundColor: '#fff',
            borderTopLeftRadius: 16,
            borderTopRightRadius: 16,
            paddingBottom: insets.bottom + 12,
            paddingTop: 8,
          }}
        >
          <View style={{ paddingHorizontal: 20, paddingVertical: 12 }}>
            <Text style={{ fontSize: 17, fontWeight: '800', letterSpacing: -0.3 }}>Filters</Text>
            <Text style={{ fontSize: 13, color: '#64748b', marginTop: 4 }}>Refine the dish list</Text>
          </View>
          <Divider />
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: 20,
              paddingVertical: 14,
            }}
          >
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={{ fontSize: 15, fontWeight: '600' }}>Vegetarian only</Text>
              <Text style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>Show veg dishes</Text>
            </View>
            <Switch value={vegOnly} onValueChange={onVegOnlyChange} />
          </View>
          {showCategoryAdmin && onOpenCategoryAdmin ? (
            <>
              <Divider />
              <View style={{ paddingHorizontal: 20, paddingTop: 12 }}>
                <Button mode="text" icon="folder-edit-outline" onPress={onOpenCategoryAdmin} contentStyle={{ justifyContent: 'flex-start' }}>
                  Manage categories
                </Button>
              </View>
            </>
          ) : null}
          <View style={{ paddingHorizontal: 20, paddingTop: 8 }}>
            <Button mode="contained" onPress={onClose} style={{ borderRadius: 10 }}>
              Done
            </Button>
          </View>
        </View>
      </View>
    </Modal>
  );
}
