import React from 'react';
import { Modal, Pressable, View } from 'react-native';
import { Icon, Text, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type Option = {
  key: string;
  label: string;
  icon: string;
  onPress: () => void;
};

export function PassShareSheet({
  visible,
  onClose,
  options,
}: {
  visible: boolean;
  onClose: () => void;
  options: Option[];
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' }} onPress={onClose} />
      <View
        style={{
          backgroundColor: theme.colors.surface,
          borderTopLeftRadius: 16,
          borderTopRightRadius: 16,
          paddingBottom: insets.bottom + 16,
          paddingTop: 12,
        }}
      >
        <Text style={{ fontSize: 16, fontWeight: '800', textAlign: 'center', marginBottom: 12 }}>Share pass</Text>
        {options.map((o) => (
          <Pressable
            key={o.key}
            onPress={() => {
              onClose();
              o.onPress();
            }}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              paddingVertical: 14,
              paddingHorizontal: 20,
              gap: 14,
            }}
          >
            <Icon source={o.icon} size={22} color="#9a3412" />
            <Text style={{ fontSize: 15, fontWeight: '600' }}>{o.label}</Text>
          </Pressable>
        ))}
        <Pressable onPress={onClose} style={{ paddingVertical: 14, alignItems: 'center' }}>
          <Text style={{ fontWeight: '700', color: theme.colors.onSurfaceVariant }}>Cancel</Text>
        </Pressable>
      </View>
    </Modal>
  );
}
