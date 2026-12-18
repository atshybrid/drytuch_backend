import React from 'react';
import { StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { authTheme } from './auth-theme';

export function AuthCard({
  title,
  subtitle,
  children,
  style,
}: {
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
  style?: ViewStyle;
}) {
  return (
    <View style={[styles.card, style]}>
      {title ? <Text style={styles.title}>{title}</Text> : null}
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: authTheme.surfaceElevated,
    borderRadius: authTheme.radius.lg,
    padding: 24,
    borderWidth: 1,
    borderColor: authTheme.border,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: authTheme.navy,
    letterSpacing: -0.4,
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
    color: authTheme.muted,
    lineHeight: 20,
    marginBottom: 20,
    fontWeight: '400',
  },
});
