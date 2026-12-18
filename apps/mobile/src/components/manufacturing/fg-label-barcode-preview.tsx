import React from 'react';
import { View } from 'react-native';
import { Text } from 'react-native-paper';
import QRCode from 'react-native-qrcode-svg';
import { TRADE_DESK } from '../../theme/mfg-tokens';

type Props = {
  value: string;
  width?: number;
};

/** Scannable preview (QR encodes same GFL string as thermal CODE128). */
export function FgLabelBarcodePreview({ value, width = 200 }: Props) {
  const v = value.trim();
  if (v.length < 4) return null;

  const qrSize = Math.min(58, Math.round(width * 0.3));

  return (
    <View style={{ alignItems: 'center', marginTop: 4 }}>
      <QRCode value={v} size={qrSize} quietZone={2} backgroundColor="#FFFFFF" color="#0E1D15" />
      <Text style={{ fontSize: 6, color: TRADE_DESK.muted, marginTop: 3, textAlign: 'center' }} numberOfLines={1}>
        {v}
      </Text>
    </View>
  );
}
