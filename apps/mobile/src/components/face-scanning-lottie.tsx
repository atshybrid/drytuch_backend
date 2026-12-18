import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import LottieView from 'lottie-react-native';

const FACE_SCANNING = require('../../assets/animations/face_scanning.json');

type LottieProps = {
  size: number;
  dimmed?: boolean;
};

export function FaceScanningLottie({ size, dimmed }: LottieProps) {
  return (
    <View
      style={[styles.lottieWrap, { width: size, height: size, opacity: dimmed ? 0.35 : 0.92 }]}
      pointerEvents="none"
    >
      <LottieView source={FACE_SCANNING} autoPlay loop style={{ width: size, height: size }} />
    </View>
  );
}

/** Full-screen overlay while face photo uploads / attendance saves (not inside camera ring). */
export function FaceSavingOverlay({ message }: { message: string }) {
  return (
    <View style={styles.overlay} pointerEvents="auto">
      <FaceScanningLottie size={220} />
      <Text style={styles.overlayText}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  lottieWrap: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(8, 12, 10, 0.92)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
    zIndex: 50,
  },
  overlayText: {
    marginTop: 20,
    color: 'rgba(255,255,255,0.92)',
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 22,
  },
});
