import React from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  useWindowDimensions,
  View,
} from 'react-native';
import { Button, Divider, IconButton, Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatInr } from '../../lib/format';
import type { CafeCartLine } from '../../lib/cafe-print';

type PayMode = 'CASH' | 'UPI';

type Props = {
  visible: boolean;
  onClose: () => void;
  cart: CafeCartLine[];
  total: number;
  itemCount: number;
  payMethod: PayMode;
  onPayMethod: (m: PayMode) => void;
  onPass: () => void;
  onChangeQty: (menuItemId: string, delta: number) => void;
  onConfirmBill: () => void;
  saving: boolean;
};

/** ~70% height payment step — cart review + pay mode + confirm (not on first menu tap). */
export function CafeBillPaymentSheet({
  visible,
  onClose,
  cart,
  total,
  itemCount,
  payMethod,
  onPayMethod,
  onPass,
  onChangeQty,
  onConfirmBill,
  saving,
}: Props) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const sheetHeight = Math.round(height * 0.72);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable
          style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.45)' }}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close payment"
        />
        <View
          style={{
            height: sheetHeight,
            backgroundColor: '#fff',
            borderTopLeftRadius: 20,
            borderTopRightRadius: 20,
            paddingBottom: insets.bottom + 12,
            paddingTop: 8,
          }}
        >
          <View
            style={{
              alignSelf: 'center',
              width: 40,
              height: 4,
              borderRadius: 2,
              backgroundColor: '#e2e8f0',
              marginBottom: 8,
            }}
          />
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: 16,
              marginBottom: 8,
            }}
          >
            <Text variant="titleLarge" style={{ fontWeight: '900' }}>Payment</Text>
            <IconButton icon="close" onPress={onClose} />
          </View>
          <Text variant="bodySmall" style={{ paddingHorizontal: 16, opacity: 0.55, marginBottom: 8 }}>
            Review cart · choose pay mode · confirm bill
          </Text>
          <Divider />
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 }}
            keyboardShouldPersistTaps="handled"
          >
            {cart.map((line) => (
              <View
                key={line.menuItemId}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  marginBottom: 12,
                  gap: 8,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text variant="titleSmall" style={{ fontWeight: '800' }} numberOfLines={2}>
                    {line.name}
                  </Text>
                  <Text variant="bodySmall" style={{ opacity: 0.55 }}>
                    {formatInr(line.price)} each
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <IconButton icon="minus-circle-outline" size={22} onPress={() => onChangeQty(line.menuItemId, -1)} />
                  <Text variant="titleMedium" style={{ fontWeight: '800', minWidth: 24, textAlign: 'center' }}>
                    {line.quantity}
                  </Text>
                  <IconButton icon="plus-circle-outline" size={22} onPress={() => onChangeQty(line.menuItemId, 1)} />
                </View>
                <Text variant="titleSmall" style={{ fontWeight: '800', minWidth: 72, textAlign: 'right' }}>
                  {formatInr(line.price * line.quantity)}
                </Text>
              </View>
            ))}
          </ScrollView>
          <View style={{ paddingHorizontal: 16, gap: 10 }}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {(['CASH', 'UPI'] as PayMode[]).map((m) => (
                <Pressable
                  key={m}
                  onPress={() => onPayMethod(m)}
                  style={{
                    flex: 1,
                    paddingVertical: 14,
                    borderRadius: 12,
                    alignItems: 'center',
                    backgroundColor: payMethod === m ? '#0f172a' : '#f1f5f9',
                  }}
                >
                  <Text style={{ fontWeight: '800', color: payMethod === m ? '#fff' : '#475569' }}>{m}</Text>
                </Pressable>
              ))}
            </View>
            <Button mode="outlined" onPress={onPass} textColor="#c2410c" style={{ borderColor: '#fdba74' }}>
              Customer pass checkout
            </Button>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
              <Text variant="bodyMedium" style={{ opacity: 0.6 }}>{itemCount} items</Text>
              <Text variant="headlineSmall" style={{ fontWeight: '900' }}>{formatInr(total)}</Text>
            </View>
            <Button
              mode="contained"
              loading={saving}
              disabled={saving || !cart.length}
              onPress={onConfirmBill}
              contentStyle={{ paddingVertical: 8 }}
              style={{ borderRadius: 14 }}
            >
              Confirm & bill
            </Button>
          </View>
        </View>
      </View>
    </Modal>
  );
}
