import React from 'react';
import { ActivityIndicator, Modal, StyleSheet, Text, View } from 'react-native';

export function OdometerWorkingModal({
  visible,
  message,
}: {
  visible: boolean;
  message: string;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={() => {}}>
      <View style={styles.backdrop}>
        <ActivityIndicator size="large" color="#4ade80" />
        {message ? <Text style={styles.message}>{message}</Text> : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(6, 10, 8, 0.88)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  message: {
    marginTop: 16,
    color: 'rgba(255,255,255,0.92)',
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
  },
});
