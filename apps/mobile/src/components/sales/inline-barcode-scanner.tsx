/**
 * Inline camera barcode scanner — expands on the same screen (Sales POS, stock search, etc.).
 */
import React, { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { MfgIcon } from '../mfg-icons';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import { spacing } from '../../theme/design-tokens';

type Props = {
  active: boolean;
  onScanned: (value: string) => void;
  onClose: () => void;
  height?: number;
  hint?: string;
  /** Min ms before the same barcode can fire again (stops camera multi-read). */
  sameCodeCooldownMs?: number;
  /** Min ms between any two scans. */
  minGapMs?: number;
};

export function InlineBarcodeScanner({
  active,
  onScanned,
  onClose,
  height = 200,
  hint = 'Hold steady — barcode in frame',
  sameCodeCooldownMs = 1400,
  minGapMs = 550,
}: Props) {
  const [permission, requestPermission] = useCameraPermissions();
  const lastAt = useRef(0);
  const lastCode = useRef('');

  useEffect(() => {
    if (active && permission && !permission.granted && permission.canAskAgain) {
      void requestPermission();
    }
  }, [active, permission, requestPermission]);

  if (!active) return null;

  const onBarcode = (data: string) => {
    const v = data.trim();
    if (!v) return;
    const now = Date.now();
    if (now - lastAt.current < minGapMs) return;
    if (v === lastCode.current && now - lastAt.current < sameCodeCooldownMs) return;
    lastAt.current = now;
    lastCode.current = v;
    onScanned(v);
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <Text style={styles.title}>Scan barcode</Text>
        <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close scanner">
          <MfgIcon name="minus" size={22} color={TRADE_DESK.text} />
        </Pressable>
      </View>
      {!permission?.granted ? (
        <Pressable style={styles.allowBtn} onPress={() => void requestPermission()}>
          <Text style={styles.allowBtnText}>Allow camera to scan</Text>
        </Pressable>
      ) : (
        <View style={[styles.frame, { height }]}>
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{
              barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128', 'code39', 'qr'],
            }}
            onBarcodeScanned={({ data }) => onBarcode(data)}
          />
          <View style={styles.reticle} pointerEvents="none" />
        </View>
      )}
      <Text style={styles.hint}>{hint}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm,
    padding: spacing.sm,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    backgroundColor: TRADE_DESK.surface,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  title: { fontSize: 15, fontWeight: '800', color: TRADE_DESK.text },
  allowBtn: {
    backgroundColor: TRADE_DESK.forest,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  allowBtnText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  frame: {
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#111',
  },
  reticle: {
    ...StyleSheet.absoluteFillObject,
    margin: 24,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.55)',
    borderRadius: 12,
  },
  hint: { textAlign: 'center', color: TRADE_DESK.muted, fontSize: 12, marginTop: spacing.sm },
});
