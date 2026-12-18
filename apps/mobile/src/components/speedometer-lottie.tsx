/** @deprecated Use odometer-working-modal */
export { OdometerWorkingModal } from './odometer-working-modal';

import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

export function SpeedometerLottie({ message, dimmed }: { message?: string; dimmed?: boolean }) {
  return (
    <View style={styles.wrap} pointerEvents="none">
      <ActivityIndicator size="large" color="#4ade80" style={{ opacity: dimmed ? 0.4 : 1 }} />
      {message ? <Text style={styles.message}>{message}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center' },
  message: {
    marginTop: 16,
    color: 'rgba(255,255,255,0.92)',
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
    paddingHorizontal: 24,
  },
});
