import React from 'react';
import { View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TRADE_DESK } from '../theme/mfg-tokens';

export function TradeDeskSafeScreen({
  children,
  style,
  edges = 'top',
}: {
  children: React.ReactNode;
  style?: ViewStyle;
  edges?: 'top' | 'vertical';
}) {
  const insets = useSafeAreaInsets();
  const padTop = edges === 'top' || edges === 'vertical' ? insets.top : 0;
  const padBottom = edges === 'vertical' ? insets.bottom : 0;
  return (
    <View
      style={[
        { flex: 1, backgroundColor: TRADE_DESK.bg, paddingTop: padTop, paddingBottom: padBottom },
        style,
      ]}
    >
      {children}
    </View>
  );
}
