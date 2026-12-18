import React, { useEffect, useRef } from 'react';
import {
  ActivityIndicator,
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { authTheme } from './auth-theme';
import { DeleteIcon, FingerprintIcon } from './auth-icons';

export function AuthButton({
  label,
  onPress,
  loading,
  disabled,
  variant = 'primary',
  icon,
  fullWidth = false,
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: 'primary' | 'ghost' | 'outline';
  icon?: React.ReactNode;
  fullWidth?: boolean;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const isPrimary = variant === 'primary';
  const isGhost = variant === 'ghost';

  const pressIn = () => Animated.spring(scale, { toValue: 0.97, useNativeDriver: true }).start();
  const pressOut = () => Animated.spring(scale, { toValue: 1, friction: 5, useNativeDriver: true }).start();

  const content = loading ? (
    <ActivityIndicator color={isPrimary ? '#fff' : authTheme.primary} />
  ) : (
    <View style={styles.btnInner}>
      {icon}
      <Text style={[styles.btnText, !isPrimary && styles.btnTextAlt]}>{label}</Text>
    </View>
  );

  if (isPrimary) {
    return (
      <Pressable
        onPress={onPress}
        onPressIn={pressIn}
        onPressOut={pressOut}
        disabled={disabled || loading}
        accessibilityRole="button"
      >
        <Animated.View
          style={[
            styles.btnPrimary,
            fullWidth && styles.btnFullWidth,
            { transform: [{ scale }], opacity: disabled ? 0.5 : 1 },
          ]}
        >
          {content}
        </Animated.View>
      </Pressable>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      onPressIn={pressIn}
      onPressOut={pressOut}
      disabled={disabled || loading}
      accessibilityRole="button"
    >
      <Animated.View
        style={[
          styles.btnBase,
          isGhost ? styles.btnGhost : styles.btnOutline,
          { transform: [{ scale }], opacity: disabled ? 0.5 : 1 },
        ]}
      >
        {content}
      </Animated.View>
    </Pressable>
  );
}

export function AuthError({ message, inline }: { message?: string | null; inline?: boolean }) {
  if (!message) return null;
  return (
    <View style={inline ? styles.errorInline : styles.errorBox} accessibilityLiveRegion="polite">
      <Text style={[styles.errorText, inline && styles.errorTextInline]}>{message}</Text>
    </View>
  );
}

export function MobileNumberField({
  value,
  onChange,
  autoFocus = true,
}: {
  value: string;
  onChange: (v: string) => void;
  autoFocus?: boolean;
}) {
  const inputRef = useRef<TextInput>(null);
  const [focused, setFocused] = React.useState(false);
  const digits = value.replace(/\D/g, '').slice(0, 10);
  return (
    <View style={styles.mobileFieldWrap}>
      <Text style={styles.mobileLabel}>Mobile number</Text>
      <Pressable
        onPress={() => inputRef.current?.focus()}
        style={[
          styles.mobileUnderlineRow,
          (focused || digits.length > 0) && styles.mobileUnderlineFocused,
        ]}
      >
        <Text style={styles.mobilePrefix}>+91</Text>
        <TextInput
          ref={inputRef}
          style={styles.mobileInput}
          value={digits}
          onChangeText={(t) => onChange(t.replace(/\D/g, '').slice(0, 10))}
          keyboardType="number-pad"
          inputMode="numeric"
          placeholder="10-digit number"
          placeholderTextColor="#94a3b8"
          maxLength={10}
          accessibilityLabel="Mobile number"
          autoFocus={autoFocus}
          selectionColor={authTheme.primary}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        />
        {digits.length > 0 ? (
          <Pressable
            onPress={() => onChange('')}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Clear mobile number"
          >
            <Text style={styles.mobileClearText}>Clear</Text>
          </Pressable>
        ) : null}
      </Pressable>
    </View>
  );
}

export function isValidIndianMobile(m: string) {
  return /^[6-9]\d{9}$/.test(m);
}

export function OtpBoxes({
  value,
  onChange,
  length = 6,
  error,
}: {
  value: string;
  onChange: (v: string) => void;
  length?: number;
  error?: boolean;
}) {
  const hiddenRef = useRef<TextInput>(null);
  const digits = value.replace(/\D/g, '').slice(0, length);

  useEffect(() => {
    const t = setTimeout(() => hiddenRef.current?.focus(), 300);
    return () => clearTimeout(t);
  }, []);

  return (
    <View>
      <Pressable onPress={() => hiddenRef.current?.focus()} style={styles.otpRow}>
        {Array.from({ length }).map((_, i) => {
          const active = i === digits.length;
          const filled = Boolean(digits[i]);
          return (
            <View
              key={i}
              style={[
                styles.otpBox,
                filled && styles.otpBoxFilled,
                active && styles.otpBoxActive,
                error && styles.otpBoxError,
              ]}
            >
              <Text style={styles.otpDigit}>{digits[i] ?? ''}</Text>
            </View>
          );
        })}
      </Pressable>
      <TextInput
        ref={hiddenRef}
        value={digits}
        onChangeText={(t) => onChange(t.replace(/\D/g, '').slice(0, length))}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="sms-otp"
        style={styles.hiddenInput}
        accessibilityLabel="OTP code"
      />
    </View>
  );
}

/** Simple dash PIN field — uses native device number pad */
export function MpinDashInput({
  value,
  onChange,
  length = 4,
  error,
  shake,
  autoFocus = true,
  disabled,
  focusTrigger,
}: {
  value: string;
  onChange: (v: string) => void;
  length?: number;
  error?: boolean;
  shake?: boolean;
  autoFocus?: boolean;
  disabled?: boolean;
  /** Bump when a parent Modal opens so Android shows the number pad. */
  focusTrigger?: number;
}) {
  const inputRef = useRef<TextInput>(null);
  const anim = useRef(new Animated.Value(0)).current;
  const digits = value.replace(/\D/g, '').slice(0, length);

  useEffect(() => {
    if (disabled) return;
    if (!autoFocus && focusTrigger == null) return;
    const delay = Platform.OS === 'android' ? 520 : 350;
    const t = setTimeout(() => inputRef.current?.focus(), delay);
    return () => clearTimeout(t);
  }, [autoFocus, disabled, focusTrigger]);

  useEffect(() => {
    if (!shake) return;
    Animated.sequence([
      Animated.timing(anim, { toValue: 10, duration: 45, useNativeDriver: true }),
      Animated.timing(anim, { toValue: -10, duration: 45, useNativeDriver: true }),
      Animated.timing(anim, { toValue: 0, duration: 45, useNativeDriver: true }),
    ]).start();
  }, [shake, anim]);

  return (
    <View style={styles.mpinDashWrap}>
      <Pressable
        onPress={() => !disabled && inputRef.current?.focus()}
        accessibilityRole="button"
        accessibilityLabel="MPIN input"
      >
        <Animated.View style={[styles.mpinDashRow, { transform: [{ translateX: anim }] }]}>
          {Array.from({ length }).map((_, i) => {
            const filled = i < digits.length;
            const active = i === digits.length;
            return (
              <View key={i} style={styles.mpinDashSlot}>
                <Text style={[styles.mpinDashChar, filled && styles.mpinDashCharFilled]}>
                  {filled ? '•' : '—'}
                </Text>
                <View
                  style={[
                    styles.mpinDashLine,
                    filled && styles.mpinDashLineFilled,
                    active && !filled && styles.mpinDashLineActive,
                    error && styles.mpinDashLineError,
                  ]}
                />
              </View>
            );
          })}
        </Animated.View>
      </Pressable>
      <TextInput
        ref={inputRef}
        value={digits}
        onChangeText={(t) => onChange(t.replace(/\D/g, '').slice(0, length))}
        keyboardType="number-pad"
        inputMode="numeric"
        secureTextEntry
        maxLength={length}
        editable={!disabled}
        autoFocus={autoFocus && Platform.OS === 'ios'}
        showSoftInputOnFocus
        caretHidden
        style={styles.mpinHiddenInput}
        accessibilityLabel="MPIN"
      />
    </View>
  );
}

export function MpinDots({
  length,
  filled,
  shake,
  large,
  premium,
}: {
  length: number;
  filled: number;
  shake?: boolean;
  large?: boolean;
  premium?: boolean;
}) {
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!shake) return;
    Animated.sequence([
      Animated.timing(anim, { toValue: 10, duration: 45, useNativeDriver: true }),
      Animated.timing(anim, { toValue: -10, duration: 45, useNativeDriver: true }),
      Animated.timing(anim, { toValue: 0, duration: 45, useNativeDriver: true }),
    ]).start();
  }, [shake, anim]);

  const popAnims = useRef(Array.from({ length }, () => new Animated.Value(1))).current;
  useEffect(() => {
    if (filled <= 0) return;
    const idx = filled - 1;
    if (idx >= length) return;
    popAnims[idx].setValue(0.6);
    Animated.spring(popAnims[idx], { toValue: 1, friction: 4, useNativeDriver: true }).start();
  }, [filled, length, popAnims]);

  if (premium) {
    return (
      <Animated.View style={[styles.premiumDotsRow, { transform: [{ translateX: anim }] }]}>
        {Array.from({ length }).map((_, i) => {
          const on = i < filled;
          const active = i === filled;
          return (
            <Animated.View
              key={i}
              style={[
                styles.premiumDot,
                on && styles.premiumDotOn,
                active && !on && styles.premiumDotActive,
                { transform: [{ scale: popAnims[i] }] },
              ]}
            />
          );
        })}
      </Animated.View>
    );
  }

  return (
    <Animated.View style={[styles.dotsRow, large && styles.dotsRowLarge, { transform: [{ translateX: anim }] }]}>
      {Array.from({ length }).map((_, i) => (
        <View
          key={i}
          style={[
            large ? styles.dotLg : styles.dotSm,
            i < filled ? styles.dotOn : styles.dotOff,
          ]}
        />
      ))}
    </Animated.View>
  );
}

function DarkKeyButton({
  onPress,
  disabled,
  children,
  highlight,
  label,
}: {
  onPress?: () => void;
  disabled?: boolean;
  children: React.ReactNode;
  highlight?: boolean;
  label: string;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const [pressed, setPressed] = React.useState(false);

  const pressIn = () => {
    setPressed(true);
    Animated.spring(scale, { toValue: 0.94, useNativeDriver: true }).start();
  };
  const pressOut = () => {
    setPressed(false);
    Animated.spring(scale, { toValue: 1, friction: 4, useNativeDriver: true }).start();
  };

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      onPressIn={pressIn}
      onPressOut={pressOut}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={styles.darkKeyWrap}
    >
      <Animated.View
        style={[
          styles.darkKey,
          highlight && styles.darkKeyHighlight,
          pressed && styles.darkKeyPressed,
          { transform: [{ scale }], opacity: disabled ? 0.35 : 1 },
        ]}
      >
        {children}
      </Animated.View>
    </Pressable>
  );
}

/** Fintech-style dark PIN pad — PhonePe / GPay quality */
export function PremiumPinKeypad({
  onDigit,
  onDelete,
  onBiometric,
  showBiometric,
  disabled,
}: {
  onDigit: (d: string) => void;
  onDelete: () => void;
  onBiometric?: () => void;
  showBiometric?: boolean;
  disabled?: boolean;
}) {
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
  return (
    <View style={[styles.pinpadPanel, disabled && { opacity: 0.45 }]}>
      <View style={styles.darkKeypad}>
        {keys.map((k) => (
          <DarkKeyButton key={k} onPress={() => onDigit(k)} disabled={disabled} label={k}>
            <Text style={styles.darkKeyDigit}>{k}</Text>
          </DarkKeyButton>
        ))}
        <DarkKeyButton onPress={onBiometric} disabled={disabled || !showBiometric} highlight={showBiometric} label="Biometric">
          <FingerprintIcon size={24} color={showBiometric ? authTheme.primary : authTheme.pinpadMuted} />
        </DarkKeyButton>
        <DarkKeyButton onPress={() => onDigit('0')} disabled={disabled} label="0">
          <Text style={styles.darkKeyDigit}>0</Text>
        </DarkKeyButton>
        <DarkKeyButton onPress={onDelete} disabled={disabled} label="Delete">
          <DeleteIcon size={24} color={authTheme.pinpadText} />
        </DarkKeyButton>
      </View>
    </View>
  );
}

function KeyButton({
  onPress,
  disabled,
  children,
  highlight,
  label,
  compact = false,
}: {
  onPress?: () => void;
  disabled?: boolean;
  children: React.ReactNode;
  highlight?: boolean;
  label: string;
  compact?: boolean;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      onPressIn={() => Animated.spring(scale, { toValue: 0.92, useNativeDriver: true }).start()}
      onPressOut={() => Animated.spring(scale, { toValue: 1, friction: 4, useNativeDriver: true }).start()}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[styles.keyWrap, compact && styles.keyWrapCompact]}
    >
      <Animated.View style={[styles.key, compact && styles.keyCompact, highlight && styles.keyHighlight, { transform: [{ scale }], opacity: disabled ? 0.35 : 1 }]}>
        {children}
      </Animated.View>
    </Pressable>
  );
}

export function NumericKeypad({
  onDigit,
  onDelete,
  onBiometric,
  showBiometric,
  compact = false,
}: {
  onDigit: (d: string) => void;
  onDelete: () => void;
  onBiometric?: () => void;
  showBiometric?: boolean;
  compact?: boolean;
}) {
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
  return (
    <View style={[styles.keypad, compact && styles.keypadCompact]}>
      {keys.map((k) => (
        <KeyButton key={k} onPress={() => onDigit(k)} label={k} compact={compact}>
          <Text style={[styles.keyDigit, compact && styles.keyDigitCompact]}>{k}</Text>
        </KeyButton>
      ))}
      <KeyButton onPress={onBiometric} disabled={!showBiometric} highlight={showBiometric} label="Biometric" compact={compact}>
        <FingerprintIcon size={compact ? 22 : 26} color={showBiometric ? authTheme.primary : '#cbd5e1'} />
      </KeyButton>
      <KeyButton onPress={() => onDigit('0')} label="0" compact={compact}>
        <Text style={[styles.keyDigit, compact && styles.keyDigitCompact]}>0</Text>
      </KeyButton>
      <KeyButton onPress={onDelete} label="Delete" compact={compact}>
        <DeleteIcon size={compact ? 20 : 24} />
      </KeyButton>
    </View>
  );
}

export function useShakeOnError(trigger: boolean) {
  const [shake, setShake] = React.useState(false);
  useEffect(() => {
    if (!trigger) return;
    setShake(true);
    const t = setTimeout(() => setShake(false), 450);
    return () => clearTimeout(t);
  }, [trigger]);
  return shake;
}

export function formatMobileMask(mobile: string) {
  const d = mobile.replace(/\D/g, '').slice(-10);
  if (d.length < 4) return `+91 ${d}`;
  return `+91 ••••• ${d.slice(-4)}`;
}

export function isWeakMpin(pin: string, weak: Set<string>) {
  return weak.has(pin);
}

/** Masked mobile chip for login */
export function MobileChip({ mobile, onChange }: { mobile: string; onChange: () => void }) {
  return (
    <Pressable onPress={onChange} style={styles.chip} accessibilityRole="button">
      <Text style={styles.chipLabel}>Signed in as</Text>
      <View style={styles.chipRow}>
        <Text style={styles.chipMobile}>{formatMobileMask(mobile)}</Text>
        <Text style={styles.chipEdit}>Edit</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btnBase: {
    minHeight: 54,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  btnPrimary: {
    minHeight: 52,
    borderRadius: authTheme.radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
    backgroundColor: authTheme.primary,
  },
  btnFullWidth: { width: '100%', minHeight: 54, borderRadius: 14 },
  btnGhost: { backgroundColor: 'transparent' },
  btnOutline: {
    backgroundColor: '#fff',
    borderWidth: 1.5,
    borderColor: authTheme.border,
  },
  btnInner: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  btnText: { color: '#fff', fontSize: 15, fontWeight: '600' },
  btnTextAlt: { color: authTheme.primary },
  errorBox: {
    backgroundColor: authTheme.errorBg,
    borderRadius: 8,
    padding: 12,
    marginVertical: 12,
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  errorInline: { marginTop: 10, marginBottom: 4 },
  errorText: { color: authTheme.error, fontSize: 14, fontWeight: '600', textAlign: 'center' },
  errorTextInline: { textAlign: 'left', fontSize: 13, fontWeight: '500' },
  mobileFieldWrap: { width: '100%' },
  mobileLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: authTheme.text,
    marginBottom: 10,
  },
  mobileUnderlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1.5,
    borderBottomColor: authTheme.border,
    paddingBottom: 12,
    gap: 12,
  },
  mobileUnderlineFocused: { borderBottomColor: authTheme.primary },
  mobilePrefix: {
    fontSize: 17,
    fontWeight: '600',
    color: authTheme.navy,
  },
  mobileInput: {
    flex: 1,
    fontSize: 20,
    fontWeight: '600',
    color: authTheme.navy,
    paddingVertical: 4,
    paddingHorizontal: 0,
    letterSpacing: 0.5,
    fontVariant: ['tabular-nums'],
  },
  mobileClearText: { fontSize: 14, fontWeight: '600', color: authTheme.muted },
  otpRow: { flexDirection: 'row', justifyContent: 'center', gap: 10 },
  otpBox: {
    width: 48,
    height: 56,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: authTheme.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  otpBoxFilled: { borderColor: authTheme.primary, backgroundColor: '#eff6ff' },
  otpBoxActive: { borderColor: authTheme.primary, shadowColor: authTheme.primary, shadowOpacity: 0.2, shadowRadius: 6, elevation: 2 },
  otpBoxError: { borderColor: authTheme.error },
  otpDigit: { fontSize: 24, fontWeight: '700', color: authTheme.navy },
  hiddenInput: { position: 'absolute', opacity: 0.01, height: 1, width: 1, left: 0, top: 0 },
  mpinDashWrap: { position: 'relative', minHeight: 56 },
  mpinHiddenInput: Platform.select({
    ios: { position: 'absolute', opacity: 0.02, height: 48, width: '100%', left: 0, top: 8 },
    android: {
      position: 'absolute',
      opacity: 0,
      height: 52,
      width: '100%',
      left: 0,
      top: 4,
      color: 'transparent',
    },
    default: { position: 'absolute', opacity: 0.02, height: 48, width: '100%', left: 0, top: 8 },
  }),
  mpinDashRow: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    gap: 20,
    marginTop: 24,
    marginBottom: 8,
  },
  mpinDashSlot: { alignItems: 'center', width: 36 },
  mpinDashLine: {
    width: 36,
    height: 2,
    backgroundColor: '#cbd5e1',
    marginTop: 10,
  },
  mpinDashLineFilled: { backgroundColor: authTheme.primary },
  mpinDashLineActive: { backgroundColor: authTheme.primaryLight },
  mpinDashLineError: { backgroundColor: authTheme.error },
  mpinDashChar: {
    fontSize: 24,
    fontWeight: '400',
    color: '#94a3b8',
    lineHeight: 28,
  },
  mpinDashCharFilled: { color: authTheme.navy, fontWeight: '600' },
  dotsRow: { flexDirection: 'row', justifyContent: 'center', gap: 22, marginVertical: 20 },
  dotsRowLarge: { gap: 28, marginVertical: 28 },
  dotSm: { width: 14, height: 14, borderRadius: 7 },
  dotLg: { width: 18, height: 18, borderRadius: 9 },
  dotOff: { backgroundColor: 'transparent', borderWidth: 2.5, borderColor: '#cbd5e1' },
  dotOn: { backgroundColor: authTheme.primary, borderWidth: 0, shadowColor: authTheme.primary, shadowOpacity: 0.4, shadowRadius: 6, elevation: 3 },
  keypad: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 12, paddingTop: 8 },
  keypadCompact: { gap: 8, paddingTop: 4 },
  keyWrap: { width: '29%', maxWidth: 100 },
  keyWrapCompact: { width: '30%', maxWidth: 92 },
  key: {
    aspectRatio: 1.15,
    borderRadius: 18,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: 'rgba(226,232,240,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0f172a',
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  keyCompact: { aspectRatio: 1.05, borderRadius: 14 },
  keyHighlight: { backgroundColor: '#eff6ff', borderColor: '#bfdbfe' },
  keyDigit: { fontSize: 30, fontWeight: '400', color: authTheme.navy },
  keyDigitCompact: { fontSize: 26 },
  chip: {
    backgroundColor: '#fff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: authTheme.border,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
    marginBottom: 8,
  },
  chipLabel: { fontSize: 12, color: authTheme.muted, fontWeight: '600', marginBottom: 4 },
  chipRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  chipMobile: { fontSize: 17, fontWeight: '700', color: authTheme.navy, letterSpacing: 0.5 },
  chipEdit: { fontSize: 14, fontWeight: '700', color: authTheme.primary },
  premiumDotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 20,
    marginVertical: 28,
  },
  premiumDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2.5,
    borderColor: '#cbd5e1',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  premiumDotOn: {
    borderColor: authTheme.primary,
    backgroundColor: authTheme.primary,
    shadowColor: authTheme.primary,
    shadowOpacity: 0.45,
    shadowRadius: 8,
    elevation: 4,
  },
  premiumDotActive: {
    borderColor: authTheme.primaryLight,
    transform: [{ scale: 1.08 }],
  },
  pinpadPanel: {
    borderTopLeftRadius: authTheme.radius.lg,
    borderTopRightRadius: authTheme.radius.lg,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 20 : 14,
    paddingHorizontal: 10,
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderColor: authTheme.border,
  },
  darkKeypad: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 12,
  },
  darkKeyWrap: { width: '30%', maxWidth: 108 },
  darkKey: {
    aspectRatio: 1.15,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    shadowColor: '#0f172a',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  darkKeyHighlight: {
    backgroundColor: '#eff6ff',
    borderColor: '#93c5fd',
  },
  darkKeyPressed: {
    backgroundColor: '#f1f5f9',
    borderColor: '#cbd5e1',
  },
  darkKeyDigit: {
    fontSize: 32,
    fontWeight: '600',
    color: '#0f172a',
    fontVariant: ['tabular-nums'],
  },
});
