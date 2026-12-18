import React, { useEffect } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';

const appIcon = require('../../assets/app-icon.png');

type Props = {
  /** Show spinner while auth/fonts still load */
  showSpinnerAfter?: boolean;
  /** Fires after brief branded splash (replaces MP4 end — native video disabled on Android RN 0.76). */
  onClipEnd?: () => void;
};

const SPLASH_MS = 2400;

/**
 * Branded splash without expo-video / expo-av (both crash: recentlyCreatedOwnerStacks on Hermes).
 */
export function VideoSplash({ showSpinnerAfter = true, onClipEnd }: Props) {
  useEffect(() => {
    const t = setTimeout(() => onClipEnd?.(), SPLASH_MS);
    return () => clearTimeout(t);
  }, [onClipEnd]);

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <Image source={appIcon} style={styles.logo} resizeMode="contain" />
      <Text style={styles.title}>Gumasta</Text>
      {showSpinnerAfter ? (
        <ActivityIndicator size="large" color="#ffffff" style={styles.spinner} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#0f172a',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  logo: { width: 160, height: 160, marginBottom: 16 },
  title: { color: '#f8fafc', fontSize: 26, fontWeight: '700', letterSpacing: 0.5 },
  spinner: { marginTop: 32 },
});
