import React from 'react';
import { Pressable, View } from 'react-native';
import { Icon, Text, useTheme } from 'react-native-paper';

type Action = {
  key: string;
  label: string;
  icon: string;
  onPress: () => void;
  disabled?: boolean;
};

export function PassActionsRow({ actions }: { actions: Action[] }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 8, paddingHorizontal: 8 }}>
      {actions.map((a) => (
        <Pressable
          key={a.key}
          onPress={a.onPress}
          disabled={a.disabled}
          style={{ alignItems: 'center', opacity: a.disabled ? 0.4 : 1, minWidth: 72 }}
        >
          <View
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              borderWidth: 1,
              borderColor: theme.colors.outlineVariant,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: theme.colors.surface,
            }}
          >
            <Icon source={a.icon} size={22} color="#9a3412" />
          </View>
          <Text style={{ fontSize: 11, marginTop: 6, fontWeight: '600', color: theme.colors.onSurface }}>{a.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}
