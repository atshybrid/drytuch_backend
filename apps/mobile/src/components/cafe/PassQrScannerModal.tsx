import React, { useState } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Button, Text, TextInput } from 'react-native-paper';

type Props = {
  visible: boolean;
  onClose: () => void;
  onScanned: (passId: string) => void;
};

function parsePassId(raw: string): string | null {
  const t = raw.trim();
  const uuid =
    /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.exec(t)?.[0] ?? t;
  if (uuid.length >= 32) return uuid;
  return null;
}

export function PassQrScannerModal({ visible, onClose, onScanned }: Props) {
  const [permission, requestPermission] = useCameraPermissions();
  const [manual, setManual] = useState('');
  const [locked, setLocked] = useState(false);

  function handleScan(data: string) {
    if (locked) return;
    const id = parsePassId(data);
    if (!id) return;
    setLocked(true);
    onScanned(id);
    setLocked(false);
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.wrap}>
        <Text variant="titleLarge" style={{ fontWeight: '800', marginBottom: 8 }}>Scan pass QR</Text>
        {!permission?.granted ? (
          <Button mode="contained" onPress={() => void requestPermission()} style={{ marginBottom: 12 }}>
            Allow camera
          </Button>
        ) : (
          <CameraView
            style={styles.camera}
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={({ data }) => handleScan(data)}
          />
        )}
        <Text variant="bodySmall" style={{ marginVertical: 12, opacity: 0.7 }}>
          Or paste pass ID from QR
        </Text>
        <TextInput mode="outlined" value={manual} onChangeText={setManual} placeholder="Pass UUID" />
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 16 }}>
          <Button style={{ flex: 1 }} onPress={onClose}>Close</Button>
          <Button
            mode="contained"
            style={{ flex: 1 }}
            onPress={() => {
              const id = parsePassId(manual);
              if (id) onScanned(id);
            }}
          >
            Use ID
          </Button>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, padding: 16, paddingTop: 48, backgroundColor: '#0f172a' },
  camera: { flex: 1, borderRadius: 16, overflow: 'hidden', minHeight: 280 },
});
