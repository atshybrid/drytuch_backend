import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import {
  Camera,
  type CameraDevice,
  useCameraDevice,
  useCameraPermission,
} from 'react-native-vision-camera';
import { PrimaryButton } from '../ui';

export type FleetOdometerCameraHandle = {
  takeSnapshot: () => Promise<string | null>;
};

type Props = {
  active: boolean;
  onReady?: () => void;
  cameraRef: React.MutableRefObject<FleetOdometerCameraHandle | null>;
};

function permissionView(request: () => void) {
  return (
    <View style={styles.center}>
      <Text style={styles.permTitle}>Camera access needed</Text>
      <Text style={styles.permBody}>Odometer scan runs inside Gumasta — not the system camera app.</Text>
      <PrimaryButton label="Allow camera" onPress={() => void request()} style={{ marginTop: 16, alignSelf: 'stretch' }} />
    </View>
  );
}

export function FleetOdometerCamera({ active, onReady, cameraRef }: Props) {
  const isFocused = useIsFocused();
  const device = useCameraDevice('back');
  const { hasPermission, requestPermission } = useCameraPermission();
  const cam = useRef<Camera>(null);
  const readyFired = useRef(false);

  useEffect(() => {
    if (!hasPermission) void requestPermission();
  }, [hasPermission, requestPermission]);

  useEffect(() => {
    if (!cameraRef) return;
    cameraRef.current = {
      takeSnapshot: async () => {
        if (!cam.current) return null;
        try {
          const photo = await cam.current.takePhoto({ enableShutterSound: true });
          const path = photo.path;
          if (!path) return null;
          return path.startsWith('file://') ? path : `file://${path}`;
        } catch {
          return null;
        }
      },
    };
  }, [cameraRef]);

  useEffect(() => {
    if (device && hasPermission && !readyFired.current) {
      readyFired.current = true;
      onReady?.();
    }
  }, [device, hasPermission, onReady]);

  const live = active && isFocused && hasPermission && device != null;

  if (!hasPermission) {
    return permissionView(requestPermission);
  }
  if (device == null) {
    return (
      <View style={styles.center}>
        <Text style={styles.permTitle}>No back camera</Text>
        <Text style={styles.permBody}>This device has no rear camera for odometer scan.</Text>
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      <Camera
        ref={cam}
        style={StyleSheet.absoluteFill}
        device={device as CameraDevice}
        isActive={live}
        photo
      />
      {!live ? (
        <View style={styles.centerOverlay}>
          <ActivityIndicator color="#4ade80" size="large" />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: '#000' },
  center: {
    flex: 1,
    backgroundColor: '#0f172a',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  centerOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  permTitle: { color: '#fff', fontSize: 18, fontWeight: '700', marginBottom: 8, textAlign: 'center' },
  permBody: { color: '#94a3b8', fontSize: 14, textAlign: 'center', lineHeight: 20 },
});
