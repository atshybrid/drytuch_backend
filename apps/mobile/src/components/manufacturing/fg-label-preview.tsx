import React from 'react';
import { View } from 'react-native';
import { Text } from 'react-native-paper';
import { formatInr } from '../../lib/format';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import { FgLabelBarcodePreview } from './fg-label-barcode-preview';

export type FgLabelPreviewProps = {
  productName: string;
  batchNo: string;
  mrp?: number | null;
  mfgDate?: string | null;
  expiryDate?: string | null;
  /** GFL scan payload — shown as barcode + QR in preview. */
  barcode?: string;
};

/** On-screen preview — 50×25 mm sticker (name, MRP, batch, barcode). */
export function FgLabelPreview({
  productName,
  batchNo,
  mrp,
  mfgDate,
  expiryDate,
  barcode,
}: FgLabelPreviewProps) {
  return (
    <View
      style={{
        alignSelf: 'center',
        width: '100%',
        maxWidth: 300,
        borderWidth: 1,
        borderColor: '#0E1D15',
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 8,
        paddingVertical: 8,
      }}
    >
      <Text
        numberOfLines={2}
        style={{ fontSize: 10, fontWeight: '700', textAlign: 'center', color: '#0E1D15', lineHeight: 12 }}
      >
        {productName}
      </Text>
      {mrp != null && mrp > 0 ? (
        <Text style={{ fontSize: 12, fontWeight: '800', textAlign: 'center', marginTop: 1, color: '#0E1D15' }}>
          MRP {formatInr(mrp)}
        </Text>
      ) : null}
      <Text style={{ fontSize: 8, textAlign: 'center', marginTop: 1, color: '#0E1D15' }}>
        Batch {batchNo}
      </Text>
      {barcode ? <FgLabelBarcodePreview value={barcode} width={284} /> : null}
      {(mfgDate || expiryDate) && (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
          {mfgDate ? <Text style={{ fontSize: 7, color: TRADE_DESK.muted }}>MFG {mfgDate}</Text> : <View />}
          {expiryDate ? <Text style={{ fontSize: 7, color: TRADE_DESK.muted }}>EXP {expiryDate}</Text> : null}
        </View>
      )}
    </View>
  );
}
