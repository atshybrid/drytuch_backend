import React, { useEffect, useRef, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Animated,
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GumastaAppIcon } from '../components/gumasta-brand';
import { MaterialIcon } from '../components/material-icon';
import { BackIcon, FingerprintIcon } from './auth-icons';
import { authTheme } from './auth-theme';
import { AuthButton, AuthError, formatMobileMask, MpinDots, PremiumPinKeypad } from './ui';

export type MpinScreenLayoutProps = {
  title: string;
  subtitle?: string;
  pinLength: number;
  filled: number;
  shake?: boolean;
  error?: string | null;
  loading?: boolean;
  loadingLabel?: string;
  onBack?: () => void;
  backLabel?: string;
  onHelp?: () => void;
  helpLabel?: string;
  onForgotMpin?: () => void;
  accountMobile?: string;
  step?: { current: number; total: number };
  extra?: ReactNode;
  showBiometric?: boolean;
  onBiometric?: () => void;
  onDigit: (d: string) => void;
  onDelete: () => void;
  onClear?: () => void;
  keypadDisabled?: boolean;
  heroLogo?: boolean;
  footerButton?: {
    label: string;
    onPress: () => void;
    loading?: boolean;
    disabled?: boolean;
  };
};

export function MpinScreenLayout({
  title,
  subtitle,
  pinLength,
  filled,
  shake,
  error,
  loading,
  loadingLabel = 'Verifying…',
  onBack,
  onHelp,
  helpLabel = 'Help',
  onForgotMpin,
  accountMobile,
  step,
  extra,
  showBiometric,
  onBiometric,
  onDigit,
  onDelete,
  onClear,
  keypadDisabled,
  heroLogo = false,
  footerButton,
}: MpinScreenLayoutProps) {
  const insets = useSafeAreaInsets();
  const fade = useRef(new Animated.Value(0)).current;
  const slide = useRef(new Animated.Value(16)).current;

  useEffect(() => {
    Keyboard.dismiss();
    fade.setValue(0);
    slide.setValue(16);
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 300, useNativeDriver: true }),
      Animated.spring(slide, { toValue: 0, friction: 8, useNativeDriver: true }),
    ]).start();
  }, [fade, slide, title]);

  const keypadLocked = Boolean(loading || keypadDisabled);
  const pinComplete = filled >= pinLength;

  return (
    <View style={styles.root}>
      <View style={[styles.accentBar, { height: insets.top + 3 }]} />

      <Animated.View
        style={[styles.top, { opacity: fade, transform: [{ translateY: slide }] }]}
      >
        <View style={styles.header}>
          {onBack ? (
            <Pressable onPress={onBack} style={styles.iconBtn} accessibilityRole="button">
              <BackIcon />
            </Pressable>
          ) : (
            <View style={styles.iconBtn} />
          )}
          {!heroLogo ? <GumastaAppIcon size={36} /> : <View style={styles.iconBtn} />}
          {onHelp ? (
            <Pressable onPress={onHelp} hitSlop={12}>
              <Text style={styles.helpText}>{helpLabel}</Text>
            </Pressable>
          ) : (
            <View style={styles.iconBtn} />
          )}
        </View>

        {heroLogo ? (
          <View style={styles.heroLogoWrap}>
            <GumastaAppIcon size={72} />
          </View>
        ) : null}

        {step ? (
          <View style={styles.stepRow}>
            {Array.from({ length: step.total }).map((_, i) => (
              <View key={i} style={[styles.stepDot, i < step.current && styles.stepDotOn]} />
            ))}
          </View>
        ) : null}

        {accountMobile ? (
          <View style={styles.accountPill}>
            <View style={styles.accountAvatar}>
              <Text style={styles.accountAvatarText}>{accountMobile.slice(-2)}</Text>
            </View>
            <View style={styles.accountInfo}>
              <Text style={styles.accountLabel}>Account</Text>
              <Text style={styles.accountMobile}>{formatMobileMask(accountMobile)}</Text>
            </View>
            <MaterialIcon name="chevron-right" size={20} color={authTheme.muted} />
          </View>
        ) : null}

        <Text style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}

        <MpinDots length={pinLength} filled={filled} shake={shake} premium />
        <AuthError message={error} />
        {extra}

        <View style={styles.linkRow}>
          {filled > 0 && onClear ? (
            <Pressable onPress={onClear} hitSlop={8}>
              <Text style={styles.clearText}>Clear</Text>
            </Pressable>
          ) : (
            <View />
          )}
          {onForgotMpin ? (
            <Pressable onPress={onForgotMpin} hitSlop={8}>
              <Text style={styles.forgotText}>Forgot MPIN?</Text>
            </Pressable>
          ) : (
            <View />
          )}
        </View>

        {showBiometric && !loading ? (
          <Pressable style={styles.bioPill} onPress={onBiometric}>
            <FingerprintIcon size={20} color={authTheme.primary} />
            <Text style={styles.bioPillText}>Use biometric</Text>
          </Pressable>
        ) : loading ? (
          <View style={styles.loadingRow}>
            <ActivityIndicator color={authTheme.primary} />
            <Text style={styles.loadingLabel}>{loadingLabel}</Text>
          </View>
        ) : null}
      </Animated.View>

      <View style={[styles.pinpadDock, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        {footerButton && pinComplete ? (
          <View style={styles.footerBtnWrap}>
            <AuthButton
              label={footerButton.label}
              onPress={footerButton.onPress}
              loading={footerButton.loading}
              disabled={footerButton.disabled}
              fullWidth
            />
          </View>
        ) : null}
        <PremiumPinKeypad
          onDigit={onDigit}
          onDelete={onDelete}
          showBiometric={showBiometric}
          onBiometric={onBiometric}
          disabled={keypadLocked}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#ffffff' },
  accentBar: { backgroundColor: 'transparent' },
  top: { flex: 1, paddingHorizontal: 20, paddingTop: 8 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  iconBtn: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
  helpText: { fontSize: 14, fontWeight: '600', color: authTheme.primary },
  heroLogoWrap: { alignItems: 'center', marginBottom: 8, marginTop: 4 },
  stepRow: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginBottom: 16 },
  stepDot: { flex: 1, maxWidth: 40, height: 3, borderRadius: 2, backgroundColor: authTheme.border },
  stepDotOn: { backgroundColor: authTheme.primary },
  accountPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: authTheme.radius.md,
    padding: 14,
    borderWidth: 1,
    borderColor: authTheme.border,
    marginBottom: 8,
  },
  accountAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#eff6ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  accountAvatarText: { fontSize: 16, fontWeight: '700', color: authTheme.primary },
  accountInfo: { marginLeft: 12, flex: 1 },
  accountLabel: { fontSize: 11, color: authTheme.muted, fontWeight: '600', textTransform: 'uppercase' },
  accountMobile: { fontSize: 16, fontWeight: '600', color: authTheme.navy, marginTop: 2 },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: authTheme.navy,
    textAlign: 'center',
    marginTop: 8,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 14,
    color: authTheme.muted,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 20,
    paddingHorizontal: 12,
  },
  linkRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    paddingHorizontal: 8,
    minHeight: 28,
  },
  clearText: { fontSize: 15, fontWeight: '700', color: authTheme.muted },
  forgotText: { fontSize: 15, fontWeight: '700', color: authTheme.primary },
  bioPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    alignSelf: 'center',
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 999,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: authTheme.border,
    marginTop: 4,
  },
  bioPillText: { fontSize: 14, fontWeight: '600', color: authTheme.primary },
  loadingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, marginTop: 8 },
  loadingLabel: { fontSize: 14, color: authTheme.muted, fontWeight: '500' },
  pinpadDock: { marginTop: 'auto' },
  footerBtnWrap: { paddingHorizontal: 4, marginBottom: 12 },
});
