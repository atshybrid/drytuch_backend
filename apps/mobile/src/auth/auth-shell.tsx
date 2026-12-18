import React, { useEffect, useRef } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { GumastaAppIcon, GumastaBrandLogo } from '../components/gumasta-brand';
import { authTheme } from './auth-theme';
import { BackIcon, ShieldIcon } from './auth-icons';

type AuthShellProps = {
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
  variant?: 'default' | 'hero';
  showLogo?: boolean;
  showBack?: boolean;
  onBack?: () => void;
  helpLabel?: string;
  onHelp?: () => void;
  footer?: React.ReactNode;
  scroll?: boolean;
  step?: { current: number; total: number };
  trustBadge?: boolean;
  contentStyle?: ViewStyle;
};

export function AuthShell({
  children,
  title,
  subtitle,
  variant = 'default',
  showLogo = true,
  showBack = false,
  onBack,
  helpLabel,
  onHelp,
  footer,
  scroll = false,
  step,
  trustBadge = false,
  contentStyle,
}: AuthShellProps) {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const fade = useRef(new Animated.Value(0)).current;
  const slide = useRef(new Animated.Value(16)).current;
  const isHero = variant === 'hero';

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 320, useNativeDriver: true }),
      Animated.spring(slide, { toValue: 0, friction: 9, tension: 80, useNativeDriver: true }),
    ]).start();
  }, [fade, slide]);

  const handleBack = () => {
    if (onBack) onBack();
    else if (navigation.canGoBack()) navigation.goBack();
  };

  const body = (
    <Animated.View style={[styles.content, { opacity: fade, transform: [{ translateY: slide }] }]}>
      {isHero ? (
        <View style={styles.heroBrand}>
          <GumastaBrandLogo width={180} />
          <Text style={styles.heroTagline}>Smart · Simple · Together</Text>
        </View>
      ) : null}

      <View style={styles.topRow}>
        {showBack ? (
          <Pressable onPress={handleBack} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel="Go back">
            <BackIcon />
          </Pressable>
        ) : (
          <View style={styles.iconBtn} />
        )}
        {showLogo && !isHero ? (
          <GumastaAppIcon size={40} rounded />
        ) : (
          <View style={styles.iconBtn} />
        )}
        {helpLabel && onHelp ? (
          <Pressable onPress={onHelp} style={styles.helpBtn} accessibilityRole="link">
            <Text style={styles.helpText}>{helpLabel}</Text>
          </Pressable>
        ) : (
          <View style={styles.iconBtn} />
        )}
      </View>

      {step ? (
        <View style={styles.stepRow}>
          {Array.from({ length: step.total }).map((_, i) => (
            <View key={i} style={[styles.stepDot, i < step.current && styles.stepDotActive]} />
          ))}
        </View>
      ) : null}

      {(title || subtitle) && !isHero ? (
        <View style={styles.headline}>
          {title ? <Text style={styles.title}>{title}</Text> : null}
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
      ) : null}

      <View style={[styles.body, contentStyle]}>{children}</View>

      {trustBadge ? (
        <View style={styles.trustRow}>
          <ShieldIcon />
          <Text style={styles.trustText}>Bank-grade security · MPIN never stored</Text>
        </View>
      ) : null}

      {footer}
    </Animated.View>
  );

  return (
    <View style={styles.root}>
      <View style={[styles.accentBar, { height: insets.top + 3 }]} />

      <KeyboardAvoidingView
        style={{ flex: 1, paddingTop: 8, paddingBottom: insets.bottom }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
      >
        {scroll ? (
          <ScrollView
            contentContainerStyle={styles.scroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {body}
          </ScrollView>
        ) : (
          <View style={styles.scroll}>{body}</View>
        )}
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: authTheme.canvas },
  accentBar: { backgroundColor: authTheme.primary },
  scroll: { flexGrow: 1, paddingHorizontal: 20 },
  content: { flex: 1 },
  heroBrand: { alignItems: 'center', paddingTop: 12, paddingBottom: 24 },
  heroTagline: {
    marginTop: 10,
    fontSize: 12,
    fontWeight: '600',
    color: authTheme.muted,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  iconBtn: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
  helpBtn: { minWidth: 44, height: 44, justifyContent: 'center', alignItems: 'flex-end' },
  helpText: { fontSize: 14, fontWeight: '600', color: authTheme.primary },
  stepRow: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginBottom: 20 },
  stepDot: { flex: 1, maxWidth: 40, height: 3, borderRadius: 2, backgroundColor: authTheme.border },
  stepDotActive: { backgroundColor: authTheme.primary },
  headline: { alignItems: 'center', marginBottom: 20, paddingHorizontal: 8 },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: authTheme.navy,
    textAlign: 'center',
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 14,
    color: authTheme.muted,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 20,
    maxWidth: 300,
  },
  body: { flex: 1 },
  trustRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 16,
    paddingVertical: 8,
  },
  trustText: { fontSize: 12, color: authTheme.muted, fontWeight: '500' },
});
