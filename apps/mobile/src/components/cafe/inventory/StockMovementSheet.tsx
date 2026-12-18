import React, { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Button, Menu, Modal, Portal, Text, TextInput, useTheme } from 'react-native-paper';
import type { CafeMaterialRow } from '../../../screens/cafe/manager/cafe-inventory-types';

export type MovementSheetKind = 'PURCHASE' | 'CONSUMPTION' | 'WASTAGE' | 'ADJUSTMENT';

const WASTAGE_REASONS = ['Spoiled', 'Damaged', 'Expired', 'Preparation loss', 'Other'];

type Props = {
  visible: boolean;
  material: CafeMaterialRow | null;
  initialKind?: MovementSheetKind;
  onClose: () => void;
  onSubmit: (payload: {
    kind: MovementSheetKind;
    quantity: number;
    unitCost?: number;
    notes: string;
    wastageReason?: string;
    adjustDirection?: 'increase' | 'decrease';
  }) => Promise<void>;
  allowPurchase?: boolean;
  allowWastage?: boolean;
  allowAdjustment?: boolean;
  consumptionOnly?: boolean;
};

export function StockMovementSheet({
  visible,
  material,
  initialKind = 'PURCHASE',
  onClose,
  onSubmit,
  allowPurchase = true,
  allowWastage = true,
  allowAdjustment = true,
  consumptionOnly = false,
}: Props) {
  const theme = useTheme();
  const [kind, setKind] = useState<MovementSheetKind>(initialKind);
  const [qty, setQty] = useState('');
  const [unitCost, setUnitCost] = useState('');
  const [notes, setNotes] = useState('');
  const [wastageReason, setWastageReason] = useState(WASTAGE_REASONS[0]);
  const [adjustDir, setAdjustDir] = useState<'increase' | 'decrease'>('increase');
  const [saving, setSaving] = useState(false);
  const [reasonMenu, setReasonMenu] = useState(false);

  useEffect(() => {
    if (visible) {
      setKind(consumptionOnly ? 'CONSUMPTION' : initialKind);
      setQty('');
      setUnitCost('');
      setNotes('');
    }
  }, [visible, initialKind, consumptionOnly]);

  async function save() {
    const n = Number(qty);
    if (!n || n <= 0 || !material) return;
    setSaving(true);
    try {
      await onSubmit({
        kind,
        quantity: n,
        unitCost: Number(unitCost) > 0 ? Number(unitCost) : undefined,
        notes,
        wastageReason: kind === 'WASTAGE' ? wastageReason : undefined,
        adjustDirection: kind === 'ADJUSTMENT' ? adjustDir : undefined,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  const kinds: MovementSheetKind[] = consumptionOnly
    ? ['CONSUMPTION']
    : [
        ...(allowPurchase ? (['PURCHASE'] as const) : []),
        'CONSUMPTION',
        ...(allowWastage ? (['WASTAGE'] as const) : []),
        ...(allowAdjustment ? (['ADJUSTMENT'] as const) : []),
      ];

  return (
    <Portal>
      <Modal visible={visible} onDismiss={onClose} contentContainerStyle={{ margin: 16, borderRadius: 12, backgroundColor: theme.colors.surface, maxHeight: '85%' }}>
        <ScrollView contentContainerStyle={{ padding: 16 }}>
          <Text style={{ fontSize: 17, fontWeight: '800', marginBottom: 4 }}>Stock movement</Text>
          {material ? (
            <Text style={{ fontSize: 13, color: theme.colors.onSurfaceVariant, marginBottom: 12 }}>
              {material.name} · {material.stock} {material.unit} on hand
            </Text>
          ) : null}

          {!consumptionOnly ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
              {kinds.map((k) => (
                <Button
                  key={k}
                  compact
                  mode={kind === k ? 'contained' : 'outlined'}
                  onPress={() => setKind(k)}
                >
                  {k === 'WASTAGE' ? 'Wastage' : k.charAt(0) + k.slice(1).toLowerCase()}
                </Button>
              ))}
            </View>
          ) : null}

          <TextInput label="Quantity *" value={qty} onChangeText={setQty} keyboardType="decimal-pad" mode="outlined" style={{ marginBottom: 8 }} />

          {kind === 'PURCHASE' ? (
            <TextInput label="Unit cost (optional)" value={unitCost} onChangeText={setUnitCost} keyboardType="decimal-pad" mode="outlined" style={{ marginBottom: 8 }} />
          ) : null}

          {kind === 'WASTAGE' ? (
            <Menu visible={reasonMenu} onDismiss={() => setReasonMenu(false)} anchor={<Button mode="outlined" onPress={() => setReasonMenu(true)}>Reason: {wastageReason}</Button>}>
              {WASTAGE_REASONS.map((r) => (
                <Menu.Item key={r} onPress={() => { setWastageReason(r); setReasonMenu(false); }} title={r} />
              ))}
            </Menu>
          ) : null}

          {kind === 'ADJUSTMENT' ? (
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
              <Button mode={adjustDir === 'increase' ? 'contained' : 'outlined'} onPress={() => setAdjustDir('increase')}>Increase</Button>
              <Button mode={adjustDir === 'decrease' ? 'contained' : 'outlined'} onPress={() => setAdjustDir('decrease')}>Decrease</Button>
            </View>
          ) : null}

          <TextInput label="Notes" value={notes} onChangeText={setNotes} mode="outlined" multiline style={{ marginBottom: 16 }} />

          <Button mode="contained" loading={saving} onPress={() => void save()}>Record movement</Button>
          <Button mode="text" onPress={onClose} style={{ marginTop: 4 }}>Cancel</Button>
        </ScrollView>
      </Modal>
    </Portal>
  );
}
