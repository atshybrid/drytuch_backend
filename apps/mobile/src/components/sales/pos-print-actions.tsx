/** Full-width secondary actions on POS print screen (Retry / Save PDF). */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { MaterialIconName } from '../material-icon';
import { MaterialIcon } from '../material-icon';
import { T } from '../../ui/pos-primitives';

function ActionBtn({
  label,
  icon,
  onPress,
}: {
  label: string;
  icon: MaterialIconName;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [s.btn, pressed && { opacity: 0.88 }]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <MaterialIcon name={icon} size={20} color={T.onDock} />
      <Text style={s.label}>{label}</Text>
    </Pressable>
  );
}

export function PosPrintActionRow({
  left,
  right,
}: {
  left: { label: string; icon: MaterialIconName; onPress: () => void };
  right: { label: string; icon: MaterialIconName; onPress: () => void };
}) {
  return (
    <View style={s.row}>
      <ActionBtn {...left} />
      <ActionBtn {...right} />
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  btn: {
    flex: 1,
    minHeight: 52,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,.18)',
    backgroundColor: 'rgba(255,255,255,.1)',
  },
  label: { color: T.onDock, fontSize: 15, fontWeight: '800' },
});
