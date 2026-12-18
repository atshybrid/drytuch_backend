import React from 'react';
import { Pressable, View } from 'react-native';
import { Button, Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatInr } from '../../lib/format';
import type { CafeCartLine } from '../../lib/cafe-print';

type Props = {
  cart: CafeCartLine[];
  total: number;
  itemCount: number;
  onOpenPayment: () => void;
  compact?: boolean;
};

/** Sticky mini bar — full payment UI lives in CafeBillPaymentSheet (~70%). */
export const CAFE_CHECKOUT_BAR_HEIGHT = 58;
export const CAFE_CHECKOUT_BAR_COMPACT = 52;

export function CafeBillCheckoutBar({ cart, total, itemCount, onOpenPayment, compact = false }: Props) {
  const insets = useSafeAreaInsets();
  const hasCart = cart.length > 0;
  const padBottom = insets.bottom + (compact ? 4 : 6);

  if (!hasCart) {
    return (
      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          paddingBottom: padBottom,
          paddingTop: 10,
          paddingHorizontal: 12,
          backgroundColor: '#ffffff',
          borderTopWidth: 1,
          borderTopColor: '#e2e8f0',
          alignItems: 'center',
        }}
      >
        <Text variant="bodySmall" style={{ opacity: 0.45 }}>Tap items to add to cart</Text>
      </View>
    );
  }

  return (
    <Pressable
      onPress={onOpenPayment}
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        paddingBottom: padBottom,
        paddingTop: 10,
        paddingHorizontal: 12,
        backgroundColor: '#0f172a',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
      }}
    >
      <View style={{ flex: 1 }}>
        <Text variant="labelSmall" style={{ color: '#94a3b8', fontWeight: '600' }}>
          {itemCount} item{itemCount === 1 ? '' : 's'}
        </Text>
        <Text variant="titleLarge" style={{ color: '#fff', fontWeight: '900' }}>{formatInr(total)}</Text>
      </View>
      <Button
        mode="contained"
        buttonColor="#ea580c"
        textColor="#fff"
        compact={compact}
        onPress={onOpenPayment}
        style={{ borderRadius: 12 }}
        contentStyle={{ paddingHorizontal: compact ? 12 : 20 }}
      >
        Pay
      </Button>
    </Pressable>
  );
}
