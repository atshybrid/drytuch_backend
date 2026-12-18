import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import Svg, { Circle, Path } from 'react-native-svg';
import Animated, {
  Easing, FadeIn, FadeInUp, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming, ZoomIn,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import * as LocalAuthentication from 'expo-local-authentication';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Btn, CodeInput, Icon } from '../components/ui';
import { useTheme } from '../theme/ThemeProvider';
import { withAlpha } from '../theme/color';
import { api, USE_SAMPLE } from '../api/client';
import { Account, formatMobile, ROLES } from '../lib/roles';
import { initials } from '../lib/orders';
import { useNavigation } from '@react-navigation/native';
import { useApp } from '../store/AppStore';

export type MpinMode = 'enter' | 'unlock' | 'set' | 'change';
type Step = 'enter' | 'current' | 'new' | 'confirm' | 'locked' | 'done';

const MAX_TRIES = 3;
const LOCK_SECONDS = 30;

/** Rejects PINs that are easy to guess. Same rules should run on the server. */
export function weakPin(p: string, mobile: string) {
  if (/^(\d)\1{3}$/.test(p)) return 'Avoid repeating one digit like 1111.';
  const d = [...p].map(Number);
  if (d.every((x, i) => !i || x === d[i - 1] + 1) || d.every((x, i) => !i || x === d[i - 1] - 1)) return 'Avoid sequences like 1234 or 9876.';
  if (mobile.endsWith(p)) return "Don't use the last 4 digits of your mobile.";
  if (/^(19|20)\d\d$/.test(p)) return 'Avoid years like 1995 or 2024.';
  return '';
}

type Props = {
  mode: MpinMode;
  account: Account;
  /** Called after a correct MPIN, successful biometric, or after the new MPIN is saved. */
  onDone: (newMpin?: string) => void;
  onForgot?: () => void;
  onUseOtp?: () => void;
  onNotYou?: () => void;
  onCancel?: () => void;
  initialMessage?: string;
};

export default function MpinPad({ mode, account, onDone, onForgot, onUseOtp, onNotYou, onCancel, initialMessage }: Props) {
  const { c, fonts, store } = useTheme();
  const insets = useSafeAreaInsets();
  const role = ROLES[account.role];
  const [step, setStep] = useState<Step>(mode === 'change' ? 'current' : mode === 'set' ? 'new' : 'enter');
  const [pin, setPin] = useState('');
  const [first, setFirst] = useState('');
  const [tries, setTries] = useState(MAX_TRIES);
  const [msg, setMsg] = useState(initialMessage ?? '');
  const [err, setErr] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ok, setOk] = useState(false);
  const [lockLeft, setLockLeft] = useState(0);
  const [bioAvailable, setBioAvailable] = useState(false);
  const [scanning, setScanning] = useState(false);
  const lockTimer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);

  const shake = useSharedValue(0);
  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));
  const ring = useSharedValue(0);
  useEffect(() => { ring.value = withRepeat(withTiming(1, { duration: 2400, easing: Easing.out(Easing.quad) }), -1, false); }, []);
  const ringStyle = useAnimatedStyle(() => ({ transform: [{ scale: 0.92 + ring.value * 0.36 }], opacity: 1 - ring.value }));

  useEffect(() => {
    if (mode !== 'unlock') return;
    (async () => {
      const has = await LocalAuthentication.hasHardwareAsync();
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      setBioAvailable(has && enrolled);
      if (has && enrolled) runBiometric(); // offer it straight away on unlock
    })();
  }, [mode]);
  useEffect(() => () => clearInterval(lockTimer.current), []);

  const flow: Step[] | null = mode === 'change' ? ['current', 'new', 'confirm'] : mode === 'set' ? ['new', 'confirm'] : null;
  const flowIdx = flow ? (step === 'done' ? flow.length : flow.indexOf(step)) : -1;
  const firstName = account.name.split(' ')[0];

  const title = {
    enter: mode === 'unlock' ? `Welcome back, ${firstName}` : 'Enter your MPIN',
    current: 'Enter your current MPIN',
    new: mode === 'change' ? 'Choose a new MPIN' : 'Create a 4-digit MPIN',
    confirm: 'Confirm your MPIN',
    locked: 'MPIN locked',
    done: mode === 'change' ? 'MPIN changed' : 'MPIN is ready',
  }[step];
  const sub = {
    enter: mode === 'unlock' ? `Enter your MPIN${bioAvailable ? ' or use fingerprint' : ''} to open ${store.name}.` : `Signing in to ${store.name} as ${role.label}.`,
    current: "Confirm it's you before choosing a new one.",
    new: "You'll use it with your mobile number every time you sign in.",
    confirm: 'Type the same 4 digits again.',
    locked: 'Too many wrong attempts.',
    done: `Sign in next time with ${formatMobile(account.mobile)} and your new MPIN.`,
  }[step];

  const fail = (text?: string) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    shake.value = withSequence(withTiming(-11, { duration: 50 }), withTiming(9, { duration: 50 }), withTiming(-6, { duration: 50 }), withTiming(4, { duration: 50 }), withSpring(0));
    setPin(''); setErr(true); setBusy(false);
    if (text !== undefined) { setMsg(text); return; }
    const left = tries - 1;
    setTries(left);
    if (left <= 0) {
      setStep('locked'); setMsg(''); setLockLeft(LOCK_SECONDS);
      lockTimer.current = setInterval(() => setLockLeft((n) => { if (n <= 1) clearInterval(lockTimer.current); return n - 1; }), 1000);
      return;
    }
    setMsg(`Wrong MPIN · ${left} attempt${left > 1 ? 's' : ''} left`);
  };

  const succeed = (newMpin?: string) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setOk(true);
    setTimeout(() => onDone(newMpin), 750);
  };

  /** Server check in live mode; local compare against sample account in demo mode. */
  const check = async (value: string) => {
    if (USE_SAMPLE) return value === account.mpin;
    try {
      await api.loginMpin(account.mobile, value);
      return true;
    } catch {
      return false;
    }
  };

  const submit = async (value: string) => {
    setBusy(true);
    if (step === 'enter') return (await check(value)) ? succeed() : fail();
    if (step === 'current') {
      if (await check(value)) { setStep('new'); setPin(''); setMsg(''); setBusy(false); return; }
      return fail();
    }
    if (step === 'new') {
      const w = weakPin(value, account.mobile);
      if (w) return fail(w);
      setFirst(value); setStep('confirm'); setPin(''); setMsg(''); setBusy(false); return;
    }
    if (step === 'confirm') {
      if (value !== first) { setStep('new'); setFirst(''); return fail("MPINs didn't match. Create it again."); }
      try {
        if (!USE_SAMPLE) mode === 'change' ? await api.changeMpin(account.mobile, value) : await api.setMpin(value);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        setStep('done'); setPin(''); setMsg(''); setBusy(false);
      } catch { fail('Could not save your MPIN. Check your connection and try again.'); }
    }
  };

  /** Called by the phone's number keyboard (via CodeInput). */
  const onCode = (next: string) => {
    if (busy || step === 'locked' || step === 'done') return;
    if (next.length > pin.length) Haptics.selectionAsync();
    if (err && next.length) { setErr(false); setMsg(''); }
    setPin(next);
    if (next.length === 4) setTimeout(() => submit(next), 180);
  };

  async function runBiometric() {
    setScanning(true); setMsg('Touch the fingerprint sensor'); setErr(false);
    const r = await LocalAuthentication.authenticateAsync({ promptMessage: `Unlock ${store.name}`, cancelLabel: 'Use MPIN', disableDeviceFallback: true });
    setScanning(false);
    if (r.success) { setMsg(''); succeed(); } else setMsg('');
  }

  const avatarIcon = step === 'done' || ok ? 'check' : step === 'locked' ? 'lock' : flow && step !== 'current' ? 'shield' : null;

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={[StyleSheet.absoluteFill, { backgroundColor: c.surface }]}>
      <StatusBar style={c.onPrimary === '#FFFFFF' ? 'light' : 'dark'} />
      {/* ---------- brand top ---------- */}
      <LinearGradient colors={[c.primary, c.primaryDeep]} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={[styles.top, { paddingTop: insets.top + 64 }]}>
        <View style={[styles.glow, { backgroundColor: withAlpha(c.accent, 0.35) }]} />
        <Rings color={c.onPrimary} />
        <View style={[styles.bar, { top: insets.top + 10 }]}>
          <View style={styles.storeRow}>
            <View style={[styles.mini, { backgroundColor: withAlpha(c.onPrimary, 0.18) }]}><Text style={{ color: c.onPrimary, fontFamily: fonts.display, fontSize: 11 }}>{store.short}</Text></View>
            <Text style={{ color: c.onPrimary, fontFamily: fonts.bodyBold, fontSize: 13 }}>{store.name}</Text>
          </View>
          {step !== 'done' && (mode === 'change' ? onCancel : onNotYou) ? (
            <Pressable onPress={mode === 'change' ? onCancel : onNotYou} style={[styles.chip, { backgroundColor: withAlpha(c.onPrimary, 0.15) }]} accessibilityRole="button">
              <Text style={{ color: c.onPrimary, fontFamily: fonts.bodySemi, fontSize: 12.5 }}>{mode === 'change' ? 'Cancel' : 'Not you?'}</Text>
            </Pressable>
          ) : null}
        </View>

        <View>
          {!avatarIcon && <Animated.View style={[styles.ring, { borderColor: withAlpha(c.onPrimary, 0.3) }, ringStyle]} />}
          <Animated.View key={avatarIcon ?? 'av'} entering={ZoomIn.springify().damping(12)}
            style={[styles.av, { backgroundColor: avatarIcon === 'check' ? c.onPrimary : withAlpha(c.onPrimary, 0.16), borderColor: withAlpha(c.onPrimary, avatarIcon === 'check' ? 1 : 0.45) }]}>
            {avatarIcon ? <Icon name={avatarIcon as any} size={avatarIcon === 'check' ? 34 : 30} color={avatarIcon === 'check' ? c.primary : c.onPrimary} />
              : <Text style={{ color: c.onPrimary, fontFamily: fonts.display, fontSize: 26 }}>{initials(account.name)}</Text>}
          </Animated.View>
        </View>
        <Text style={[styles.name, { color: c.onPrimary, fontFamily: fonts.displayBold }]}>{account.name}</Text>
        <Text style={{ color: c.onPrimary, opacity: 0.78, fontFamily: fonts.body, fontSize: 12 }}>{formatMobile(account.mobile)} · {role.label}</Text>

        {flow && (
          <View style={styles.steps} accessibilityLabel={`Step ${Math.min(flowIdx + 1, flow.length)} of ${flow.length}`}>
            {flow.map((_, i) => <StepBar key={i} on={i <= flowIdx} color={c.onPrimary} />)}
          </View>
        )}
        <Animated.Text key={title} entering={FadeInUp.duration(300)} style={[styles.title, { color: c.onPrimary, fontFamily: fonts.display }]}>{title}</Animated.Text>
        <Text style={[styles.sub, { color: c.onPrimary, fontFamily: fonts.body }]}>{sub}</Text>

      </LinearGradient>

      {/* ---------- entry sheet (phone keyboard opens below it) ---------- */}
      <ScrollView style={[styles.sheet, { backgroundColor: c.surface }]} contentContainerStyle={{ paddingBottom: insets.bottom + 18, gap: 14 }} keyboardShouldPersistTaps="handled" bounces={false}>
        {step === 'locked' ? (
          <View style={styles.lock}>
            <Text style={{ color: c.text, fontFamily: fonts.display, fontSize: 20 }}>{lockLeft > 0 ? `Try again in 0:${String(lockLeft).padStart(2, '0')}` : 'You can try again now'}</Text>
            <Text style={[styles.lockText, { color: c.muted, fontFamily: fonts.body }]}>Or reset your MPIN now with a one-time code sent to +91 ••••• {account.mobile.slice(5)}.</Text>
            {onForgot && <Btn title="Reset MPIN with OTP" icon="message-circle" onPress={onForgot} />}
            <Btn title="Try MPIN again" kind="secondary" disabled={lockLeft > 0} onPress={() => { setStep(mode === 'change' ? 'current' : 'enter'); setTries(MAX_TRIES); setErr(false); }} />
          </View>
        ) : step === 'done' ? (
          <View style={styles.lock}>
            <Text style={[styles.lockText, { color: c.muted, fontFamily: fonts.body }]}>Keep it private. {store.name} and Gumasta staff will never ask for your MPIN.</Text>
            <Btn title={mode === 'change' ? 'Done' : 'Continue to app'} onPress={() => succeed(first)} />
          </View>
        ) : (
          <>
            <Animated.View style={shakeStyle}>
              <CodeInput key={step} length={4} value={pin} onChange={onCode} masked label={`${title}, 4 digits`}
                state={ok ? 'success' : err ? 'error' : undefined} editable={!busy} />
            </Animated.View>
            {msg ? (
              <Animated.View key={msg} entering={FadeIn.duration(200)} style={[styles.msg, { backgroundColor: err ? c.badSoft : c.surface2 }]}>
                <Text style={{ color: err ? c.bad : c.text, fontFamily: fonts.bodySemi, fontSize: 12.5 }}>{msg}</Text>
              </Animated.View>
            ) : null}
            {mode === 'unlock' && bioAvailable && (
              <Btn title={scanning ? 'Waiting for fingerprint…' : 'Use fingerprint'} icon="unlock" kind="ghost" small loading={scanning} style={{ alignSelf: 'center' }} onPress={runBiometric} />
            )}
            <View style={styles.foot}>
              {step === 'enter' ? (
                <>
                  {onForgot && <Pressable onPress={onForgot} hitSlop={8}><Text style={[styles.link, { color: c.primaryInk, fontFamily: fonts.bodyBold }]}>Forgot MPIN?</Text></Pressable>}
                  {onUseOtp && <Pressable onPress={onUseOtp} hitSlop={8}><Text style={[styles.link, { color: c.primaryInk, fontFamily: fonts.bodyBold }]}>Use OTP instead</Text></Pressable>}
                </>
              ) : step === 'new' ? (
                <Text style={{ flex: 1, textAlign: 'center', color: c.muted, fontFamily: fonts.body, fontSize: 12 }}>No 1234, 1111 or your mobile digits</Text>
              ) : step === 'confirm' ? (
                <Pressable onPress={() => { setStep('new'); setFirst(''); setPin(''); setMsg(''); }} hitSlop={8}><Text style={[styles.link, { color: c.primaryInk, fontFamily: fonts.bodyBold }]}>Start over</Text></Pressable>
              ) : onForgot ? (
                <Pressable onPress={onForgot} hitSlop={8}><Text style={[styles.link, { color: c.primaryInk, fontFamily: fonts.bodyBold }]}>Forgot current MPIN?</Text></Pressable>
              ) : null}
            </View>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/* ---------- pieces ---------- */
function FingerprintIcon({ color }: { color: string }) {
  return (
    <Svg width={28} height={28} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round">
      <Path d="M12 11.5v3.2c0 2.2.6 4 1.6 5.6M8.6 9.4A4 4 0 0 1 16 11.5v2.7c0 1.5.3 2.9.8 4.2M5.6 7.4A8 8 0 0 1 20 11.5v1.6M4.1 11a8 8 0 0 0-.1 1.1v1.2c0 1.6.3 3.2.9 4.6M8 12.3v1.5c0 2.9.9 5.5 2.4 7.4" />
    </Svg>
  );
}

/** Faint concentric rings behind the avatar — a nod to a combination dial. */
function Rings({ color }: { color: string }) {
  return (
    <Svg style={styles.rings} width={440} height={440} viewBox="0 0 440 440" pointerEvents="none">
      {[60, 96, 132, 168, 204].map((r, i) => <Circle key={r} cx={220} cy={220} r={r} stroke={color} strokeOpacity={0.12 - i * 0.02} strokeWidth={1} fill="none" />)}
    </Svg>
  );
}

function StepBar({ on, color }: { on: boolean; color: string }) {
  const a = useAnimatedStyle(() => ({ width: withSpring(on ? 32 : 20, { damping: 15 }), backgroundColor: on ? color : withAlpha(color, 0.28) }));
  return <Animated.View style={[styles.stepBar, a]} />;
}

const styles = StyleSheet.create({
  top: { alignItems: 'center', paddingHorizontal: 24, paddingBottom: 46, overflow: 'hidden' },
  glow: { position: 'absolute', top: -140, width: 420, height: 300, borderRadius: 210 },
  rings: { position: 'absolute', top: '42%', marginTop: -220 },
  bar: { position: 'absolute', left: 18, right: 18, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  storeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  mini: { width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999 },
  ring: { position: 'absolute', left: -9, top: -9, width: 92, height: 92, borderRadius: 46, borderWidth: 1.5 },
  av: { width: 74, height: 74, borderRadius: 37, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 16, marginTop: 12 },
  steps: { flexDirection: 'row', gap: 6, marginTop: 14 },
  stepBar: { height: 4, borderRadius: 4 },
  title: { fontSize: 23, letterSpacing: -0.4, marginTop: 16, marginBottom: 6, textAlign: 'center' },
  sub: { fontSize: 13, opacity: 0.84, textAlign: 'center', lineHeight: 18, maxWidth: 280 },
  dots: { flexDirection: 'row', gap: 20, marginTop: 22, height: 20, alignItems: 'center' },
  dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 2 },
  msg: { alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  sheet: { flex: 1, marginTop: -26, borderTopLeftRadius: 30, borderTopRightRadius: 30, paddingTop: 26, paddingHorizontal: 20,
    shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 18, shadowOffset: { width: 0, height: -8 }, elevation: 12 },
  kp: { flexDirection: 'row', flexWrap: 'wrap' },
  key: { width: '33.333%', height: 62, alignItems: 'center', justifyContent: 'center' },
  ripple: { position: 'absolute', width: 62, height: 62, borderRadius: 31 },
  foot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 32, marginTop: 6, paddingHorizontal: 6 },
  link: { fontSize: 13.5 },
  lock: { gap: 10, paddingVertical: 8, alignItems: 'stretch' },
  lockText: { fontSize: 13, lineHeight: 19, textAlign: 'center' },
});

/* ---------- route wrappers ---------- */

/** Pushed as a full-screen modal from Account / Store menu. */
export function ChangeMpinScreen() {
  const nav = useNavigation();
  const { account, updateAccount, showToast } = useApp();
  return (
    <MpinPad mode="change" account={account}
      onCancel={() => nav.goBack()}
      onForgot={() => showToast('Log out, then tap “Forgot MPIN?” to reset it with OTP.')}
      onDone={(m) => { updateAccount({ hasMpin: true, mpin: USE_SAMPLE ? m : null }); showToast('MPIN changed'); nav.goBack(); }} />
  );
}

/** Full-screen app lock rendered above everything while `locked` is true. */
export function AppLock() {
  const { signedIn, locked, account, unlock, signOut, showToast } = useApp();
  if (!signedIn || !locked) return null;
  return (
    <MpinPad mode="unlock" account={account}
      onDone={() => { unlock(); showToast('Unlocked'); }}
      onForgot={() => { signOut(); showToast('Tap “Forgot MPIN?” after entering your number.'); }}
      onNotYou={signOut} />
  );
}
