import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeContext';

type Props = {
  size?: 'small' | 'large';
  message?: string;
};

/** Default Android-style spinner (replaces Winnie Lottie). */
export function MfgHoneyLoaderLottie({ size = 'large', message }: Props) {
  const t = useTheme();
  return (
    <View style={styles.wrap} accessibilityRole="progressbar">
      <ActivityIndicator size={size} color={t.primary} />
      {message ? <Text style={[styles.message, { color: t.muted }]}>{message}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  message: { marginTop: 12, fontSize: 15, fontWeight: '600', textAlign: 'center' },
});
