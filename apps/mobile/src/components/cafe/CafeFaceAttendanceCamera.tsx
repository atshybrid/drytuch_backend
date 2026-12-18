import React, { useCallback, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';
import { CameraView, useCameraPermissions } from 'expo-camera';
import type { CafeFaceCaptureResult } from '../../lib/cafe-face-attendance/types';
import { assertMotionBetweenPhotos } from '../../lib/cafe-face-attendance/motion-liveness';

type Props = {
  punchLabel: string;
  onCaptured: (result: CafeFaceCaptureResult) => void;
  onCancel?: () => void;
};

export function CafeFaceAttendanceCamera({ punchLabel, onCaptured, onCancel }: Props) {
  const cameraRef = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState('Center your face in the oval. Good lighting, no cap/mask.');

  const capture = useCallback(async () => {
    if (!cameraRef.current || busy) return;
    setBusy(true);
    setHint('Hold still…');
    try {
      const snap1 = await cameraRef.current.takePictureAsync({
        quality: 0.75,
        skipProcessing: false,
      });
      if (!snap1?.uri) throw new Error('Camera capture failed');
      setHint('Blink or turn slightly…');
      await new Promise((r) => setTimeout(r, 450));
      const snap2 = await cameraRef.current.takePictureAsync({
        quality: 0.75,
        skipProcessing: false,
      });
      if (!snap2?.uri) throw new Error('Second capture failed');
      await assertMotionBetweenPhotos(snap1.uri, snap2.uri);
      const uri = snap2.uri;
      onCaptured({
        uri,
        name: `punch-${Date.now()}.jpg`,
        type: 'image/jpeg',
        livenessOk: true,
        provider: 'expo-motion',
      });
    } catch (e) {
      setHint(e instanceof Error ? e.message : 'Try again in brighter light');
    } finally {
      setBusy(false);
    }
  }, [busy, onCaptured]);

  if (!permission) {
    return <Text style={{ padding: 16 }}>Checking camera permission…</Text>;
  }
  if (!permission.granted) {
    return (
      <View style={{ padding: 16 }}>
        <Text style={{ marginBottom: 12 }}>Camera access is required for face attendance.</Text>
        <Button mode="contained" onPress={() => void requestPermission()}>Allow camera</Button>
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      <CameraView ref={cameraRef} style={styles.camera} facing="front" />
      <View style={styles.oval} pointerEvents="none" />
      <View style={styles.footer}>
        <Text variant="titleSmall" style={{ fontWeight: '800', color: '#fff', marginBottom: 4 }}>
          {punchLabel}
        </Text>
        <Text variant="bodySmall" style={{ color: '#e7e5e4', marginBottom: 12, textAlign: 'center' }}>
          {hint}
        </Text>
        <Button
          mode="contained"
          loading={busy}
          disabled={busy}
          icon="face-recognition"
          onPress={() => void capture()}
          style={{ borderRadius: 12, minWidth: 200 }}
        >
          Verify live face
        </Button>
        {onCancel ? (
          <Button mode="text" textColor="#fff" onPress={onCancel} style={{ marginTop: 8 }}>
            Cancel
          </Button>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderRadius: 16, overflow: 'hidden', backgroundColor: '#0c0a09', minHeight: 360 },
  camera: { width: '100%', height: 360 },
  oval: {
    position: 'absolute',
    top: 48,
    left: '12%',
    right: '12%',
    height: 220,
    borderRadius: 120,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.75)',
  },
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: 16,
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
});
