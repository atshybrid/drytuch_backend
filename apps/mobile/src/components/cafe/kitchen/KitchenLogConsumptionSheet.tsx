import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button, Icon, Modal, Portal, Text, TextInput, useTheme } from 'react-native-paper';
import type { CafeMaterialRow } from '../../../screens/cafe/manager/cafe-inventory-types';

const BRAND = '#78350f';

type Props = {
  visible: boolean;
  material: CafeMaterialRow | null;
  movementDate: string;
  onClose: () => void;
  onSave: (payload: { quantity: number; notes: string; movementDate: string }) => Promise<void>;
};

export function KitchenLogConsumptionSheet({ visible, material, movementDate, onClose, onSave }: Props) {
  const theme = useTheme();
  const [qty, setQty] = useState(1);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible) {
      setQty(1);
      setNotes('');
    }
  }, [visible, material?.id]);

  async function save() {
    if (!material || qty <= 0) return;
    setSaving(true);
    try {
      await onSave({ quantity: qty, notes: notes.trim(), movementDate });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  const step = (delta: number) => {
    setQty((q) => Math.max(0.25, Math.round((q + delta) * 100) / 100));
  };

  return (
    <Portal>
      <Modal
        visible={visible}
        onDismiss={onClose}
        contentContainerStyle={{
          marginHorizontal: 12,
          marginBottom: 24,
          borderRadius: 16,
          backgroundColor: theme.colors.surface,
          maxHeight: '88%',
        }}
      >
        <View style={{ padding: 18, borderBottomWidth: 1, borderBottomColor: theme.colors.outlineVariant }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 18, fontWeight: '900' }}>Log consumption</Text>
              <Text style={{ fontSize: 14, color: theme.colors.onSurfaceVariant, marginTop: 4 }}>
                {material?.name ?? '—'}
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={12}>
              <Icon source="close" size={22} />
            </Pressable>
          </View>
        </View>

        <View style={{ padding: 18 }}>
          <View
            style={{
              padding: 14,
              borderRadius: 12,
              backgroundColor: theme.colors.surfaceVariant,
              marginBottom: 16,
            }}
          >
            <Text style={{ fontSize: 12, fontWeight: '600', color: theme.colors.onSurfaceVariant }}>Current stock</Text>
            <Text style={{ fontSize: 22, fontWeight: '900', marginTop: 4 }}>
              {material ? `${material.stock} ${material.unit}` : '—'}
            </Text>
          </View>

          <Text style={{ fontSize: 13, fontWeight: '700', marginBottom: 8 }}>Quantity used</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 16 }}>
            <Pressable
              onPress={() => step(-0.5)}
              style={{
                width: 44,
                height: 44,
                borderRadius: 10,
                borderWidth: 1,
                borderColor: theme.colors.outlineVariant,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ fontSize: 22, fontWeight: '800' }}>−</Text>
            </Pressable>
            <TextInput
              mode="outlined"
              value={String(qty)}
              onChangeText={(t) => {
                const n = Number(t.replace(/,/g, ''));
                if (Number.isFinite(n) && n > 0) setQty(n);
              }}
              keyboardType="decimal-pad"
              style={{ flex: 1 }}
              dense
            />
            <Text style={{ fontWeight: '800', minWidth: 28 }}>{material?.unit ?? ''}</Text>
            <Pressable
              onPress={() => step(0.5)}
              style={{
                width: 44,
                height: 44,
                borderRadius: 10,
                borderWidth: 1,
                borderColor: theme.colors.outlineVariant,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ fontSize: 22, fontWeight: '800' }}>+</Text>
            </Pressable>
          </View>

          <Text style={{ fontSize: 13, fontWeight: '700', marginBottom: 6 }}>Date</Text>
          <TextInput mode="outlined" value={movementDate} editable={false} dense style={{ marginBottom: 14 }} />

          <Text style={{ fontSize: 13, fontWeight: '700', marginBottom: 6 }}>Notes (optional)</Text>
          <TextInput
            mode="outlined"
            value={notes}
            onChangeText={setNotes}
            placeholder="e.g. Used for lunch prep"
            multiline
            numberOfLines={3}
            style={{ marginBottom: 8 }}
          />
        </View>

        <View style={{ padding: 18, paddingTop: 0 }}>
          <Button
            mode="contained"
            loading={saving}
            disabled={saving || !material}
            onPress={() => void save()}
            style={{ borderRadius: 12, backgroundColor: BRAND }}
            contentStyle={{ paddingVertical: 6 }}
          >
            Save usage
          </Button>
        </View>
      </Modal>
    </Portal>
  );
}
