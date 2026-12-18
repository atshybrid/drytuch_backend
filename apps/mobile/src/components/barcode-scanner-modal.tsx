import React from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { TRADE_DESK } from '../theme/mfg-tokens';
import { spacing } from '../theme/design-tokens';
import { InlineBarcodeScanner } from './sales/inline-barcode-scanner';

type Props = {
  visible: boolean;
  onClose: () => void;
  onScanned: (value: string) => void;
  title?: string;
};

/** Full-screen fallback — prefer InlineBarcodeScanner on sales/stock screens. */
export function BarcodeScannerModal({ visible, onClose, onScanned, title = 'Scan barcode' }: Props) {
  const handleScan = (value: string) => {
    onScanned(value);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.wrap}>
        <InlineBarcodeScanner
          active={visible}
          onScanned={handleScan}
          onClose={onClose}
          height={360}
          hint={title}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: TRADE_DESK.bg, paddingTop: 48, paddingHorizontal: spacing.lg },
});
