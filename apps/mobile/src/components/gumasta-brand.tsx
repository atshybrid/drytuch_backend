import React from 'react';
import { Image, StyleSheet, Text, View, type ImageStyle, type ViewStyle } from 'react-native';

/** Square app icon — App_icon.png (launcher, nav badge, MPIN header) */
const appIcon = require('../../assets/app-icon.png');

/** Main brand artwork — Gumasta_ai.png (splash, login hero, marketing) */
const brandLogo = require('../../assets/gumasta-brand.png');

export function GumastaAppIcon({
  size = 48,
  style,
  rounded = true,
}: {
  size?: number;
  style?: ImageStyle;
  rounded?: boolean;
}) {
  const radius = rounded ? size * 0.22 : 0;
  return (
    <Image
      source={appIcon}
      style={[
        {
          width: size,
          height: size,
          borderRadius: radius,
          resizeMode: 'contain',
        },
        style,
      ]}
      accessibilityLabel="Gumasta"
    />
  );
}

export function GumastaBrandLogo({
  width = 220,
  style,
}: {
  width?: number;
  style?: ImageStyle;
}) {
  const height = width * 0.42;
  return (
    <Image
      source={brandLogo}
      style={[{ width, height, resizeMode: 'contain' }, style]}
      accessibilityLabel="Gumasta ERP"
    />
  );
}

/** @deprecated use GumastaAppIcon or GumastaBrandLogo */
export function GumastaLogo({
  size = 88,
  style,
}: {
  size?: number;
  style?: ImageStyle;
}) {
  return <GumastaAppIcon size={size} style={style} />;
}

export function GumastaBrand({
  logoSize = 120,
  showTagline = true,
  compact = false,
  style,
  useMainLogo = true,
}: {
  logoSize?: number;
  showTagline?: boolean;
  compact?: boolean;
  style?: ViewStyle;
  /** true = Gumasta_ai main logo; false = square app icon */
  useMainLogo?: boolean;
}) {
  return (
    <View style={[styles.wrap, style]}>
      {useMainLogo ? (
        <GumastaBrandLogo width={logoSize * 1.6} />
      ) : (
        <GumastaAppIcon size={logoSize} />
      )}
      {!compact && !useMainLogo && <Text style={styles.wordmark}>Gumasta ERP</Text>}
      {showTagline && (
        <Text style={styles.tagline}>Smart · Simple · Together</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center' },
  wordmark: {
    fontSize: 28,
    fontWeight: '800',
    color: '#0f172a',
    letterSpacing: -0.5,
    marginTop: 14,
    textAlign: 'center',
  },
  tagline: {
    fontSize: 14,
    color: '#64748b',
    marginTop: 10,
    textAlign: 'center',
    fontWeight: '600',
    letterSpacing: 0.3,
  },
});
