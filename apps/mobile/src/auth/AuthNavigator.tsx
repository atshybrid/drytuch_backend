import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  createNativeStackNavigator,
  type NativeStackScreenProps,
} from '@react-navigation/native-stack';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { ApiError } from '@gumasta/mobile-api';
import { useAuth } from '../lib/auth-context';
import { platformApi } from '../lib/api';
import { unwrapData } from '../lib/unwrap';
import { MPIN_LENGTH, OTP_LENGTH, WEAK_MPINS, authTheme } from './auth-theme';
import {
  getSavedMobile,
  getSavedLoginScope,
  setBiometricEnabled,
  setOnboardingDone,
  setSavedMobile,
} from './auth-device-storage';
import { getBiometricSupport } from './biometric';
import { AuthCard } from './auth-card';
import { AuthShell } from './auth-shell';
import { FaceIdIcon, FingerprintIcon } from './auth-icons';
import {
  AuthButton,
  AuthError,
  formatMobileMask,
  isValidIndianMobile,
  isWeakMpin,
  MobileNumberField,
  OtpBoxes,
  useShakeOnError,
} from './ui';
import { GumastaAppIcon, GumastaBrandLogo } from '../components/gumasta-brand';
import { LoginScreen } from './LoginScreen';
import { MpinScreenLayout } from './mpin-screen-layout';

export type AuthStackParamList = {
  AuthSplash: undefined;
  MobileNumber: undefined;
  OtpVerify: { mobile: string; flow: 'signup' | 'reset' };
  CreateMpin: { mobile: string; otp: string; flow: 'signup' | 'reset' };
  ConfirmMpin: { mobile: string; otp: string; draftMpin: string; flow: 'signup' | 'reset' };
  BiometricSetup: { mobile: string; mpin: string };
  MpinLogin: { mobile?: string };
  ForgotMpin: { mobile?: string };
};

const Stack = createNativeStackNavigator<AuthStackParamList>();

type SplashProps = NativeStackScreenProps<AuthStackParamList, 'AuthSplash'>;
type MobileProps = NativeStackScreenProps<AuthStackParamList, 'MobileNumber'>;
type OtpProps = NativeStackScreenProps<AuthStackParamList, 'OtpVerify'>;
type CreateMpinProps = NativeStackScreenProps<AuthStackParamList, 'CreateMpin'>;
type ConfirmMpinProps = NativeStackScreenProps<AuthStackParamList, 'ConfirmMpin'>;
type BiometricProps = NativeStackScreenProps<AuthStackParamList, 'BiometricSetup'>;
type ForgotProps = NativeStackScreenProps<AuthStackParamList, 'ForgotMpin'>;

function AuthSplashScreen({ navigation }: SplashProps) {
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(fade, { toValue: 1, duration: 500, useNativeDriver: true }).start();

    void (async () => {
      await new Promise((r) => setTimeout(r, 1200));
      const mobile = await getSavedMobile();
      navigation.replace('MpinLogin', mobile ? { mobile } : {});
    })();
  }, [fade, navigation]);

  return (
    <View style={splashStyles.root}>
      <View style={splashStyles.accentBar} />
      <Animated.View style={[splashStyles.center, { opacity: fade }]}>
        <GumastaBrandLogo width={220} />
        <Text style={splashStyles.tagline}>Smart · Simple · Together</Text>
        <Text style={splashStyles.sub}>India&apos;s business ERP</Text>
      </Animated.View>
      <View style={splashStyles.footer}>
        <GumastaAppIcon size={28} />
        <Text style={splashStyles.footerText}>Gumasta</Text>
      </View>
    </View>
  );
}

function MobileNumberScreen({ navigation }: MobileProps) {
  const [mobile, setMobile] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!isValidIndianMobile(mobile)) {
      setError('Enter a valid mobile number');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await platformApi.requestMobileOtp(mobile);
      navigation.navigate('OtpVerify', { mobile, flow: 'signup' });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Unable to send OTP. Try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      variant="hero"
      scroll
      showLogo={false}
      step={{ current: 1, total: 4 }}
      footer={
        <Pressable onPress={() => navigation.navigate('MpinLogin', {})} style={splashStyles.linkWrap}>
          <Text style={splashStyles.link}>Already set up? Sign in with MPIN</Text>
        </Pressable>
      }
    >
      <AuthCard
        title="Get started"
        subtitle="Enter your mobile number to create your ERP account"
      >
        <MobileNumberField value={mobile} onChange={setMobile} />
        <AuthError message={error} />
        <AuthButton
          label={loading ? 'Sending OTP…' : 'Continue'}
          onPress={submit}
          loading={loading}
          disabled={!isValidIndianMobile(mobile)}
        />
        <Text style={splashStyles.hint}>We&apos;ll send a 4-digit OTP on WhatsApp to verify your number.</Text>
      </AuthCard>
    </AuthShell>
  );
}

function OtpVerifyScreen({ route, navigation }: OtpProps) {
  const { mobile, flow } = route.params;
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [timer, setTimer] = useState(30);

  useEffect(() => {
    if (timer <= 0) return;
    const id = setInterval(() => setTimer((t) => t - 1), 1000);
    return () => clearInterval(id);
  }, [timer]);

  const verify = useCallback(async () => {
    if (otp.length !== OTP_LENGTH || loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await platformApi.verifyMobileOtp(mobile, otp);
      const data = unwrapData<{ hasMpin?: boolean; mpinMustChange?: boolean }>(res.data);
      if (flow === 'reset' || !data.hasMpin || data.mpinMustChange) {
        navigation.navigate('CreateMpin', { mobile, otp, flow });
      } else {
        await setSavedMobile(mobile);
        await setOnboardingDone();
        navigation.navigate('MpinLogin', { mobile });
      }
    } catch (e) {
      setOtp('');
      setError(e instanceof ApiError ? e.message : 'Verification failed');
    } finally {
      setLoading(false);
    }
  }, [otp, loading, mobile, flow, navigation]);

  useEffect(() => {
    if (otp.length === OTP_LENGTH) void verify();
  }, [otp, verify]);

  const resend = async () => {
    setError(null);
    try {
      await platformApi.requestMobileOtp(mobile);
      setTimer(30);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not resend OTP');
    }
  };

  const stepCurrent = flow === 'reset' ? 1 : 2;

  return (
    <AuthShell
      variant="hero"
      scroll
      showBack
      showLogo={false}
      title="Verify your number"
      subtitle={`Enter the 4-digit WhatsApp code sent to ${formatMobileMask(mobile)}`}
      step={{ current: stepCurrent, total: flow === 'reset' ? 3 : 4 }}
      footer={
        <View>
          <Pressable onPress={() => navigation.goBack()} style={splashStyles.linkWrap}>
            <Text style={splashStyles.link}>Change mobile number</Text>
          </Pressable>
          <Pressable onPress={timer <= 0 ? resend : undefined} style={splashStyles.linkWrap}>
            <Text style={[splashStyles.link, timer > 0 && splashStyles.linkMuted]}>
              {timer > 0 ? `Resend OTP in 00:${String(timer).padStart(2, '0')}` : 'Resend OTP'}
            </Text>
          </Pressable>
        </View>
      }
    >
      <AuthCard>
        <OtpBoxes value={otp} onChange={setOtp} length={OTP_LENGTH} error={Boolean(error)} />
        <AuthError message={error} />
        {loading ? <Text style={splashStyles.loading}>Verifying…</Text> : null}
      </AuthCard>
    </AuthShell>
  );
}

function CreateMpinScreen({ route, navigation }: CreateMpinProps) {
  const { mobile, otp, flow } = route.params;
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);

  const add = (d: string) => {
    if (pin.length >= MPIN_LENGTH) return;
    const next = pin + d;
    setPin(next);
    setError(null);
    if (next.length === MPIN_LENGTH) {
      if (isWeakMpin(next, WEAK_MPINS)) {
        setError('Choose a stronger MPIN — avoid 1234 or 0000');
        setPin('');
        return;
      }
      navigation.navigate('ConfirmMpin', { mobile, otp, draftMpin: next, flow });
    }
  };

  const stepCurrent = flow === 'reset' ? 2 : 3;

  return (
    <MpinScreenLayout
      heroLogo
      title={flow === 'reset' ? 'Set new MPIN' : 'Create your MPIN'}
      subtitle={`Choose a ${MPIN_LENGTH}-digit MPIN to securely access your ERP.`}
      pinLength={MPIN_LENGTH}
      filled={pin.length}
      error={error}
      accountMobile={mobile}
      step={{ current: stepCurrent, total: flow === 'reset' ? 3 : 4 }}
      onBack={() => navigation.goBack()}
      onDigit={add}
      onDelete={() => setPin((p) => p.slice(0, -1))}
    />
  );
}

function ConfirmMpinScreen({ route, navigation }: ConfirmMpinProps) {
  const { mobile, otp, draftMpin, flow } = route.params;
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shake = useShakeOnError(Boolean(error));

  const finish = async (confirm: string) => {
    if (confirm !== draftMpin) {
      setError("MPINs don't match — try again");
      setPin('');
      return;
    }
    setLoading(true);
    try {
      if (flow === 'reset') {
        await platformApi.resetMpinWithOtp(mobile, otp, confirm);
        await setSavedMobile(mobile);
        await setOnboardingDone();
        navigation.replace('MpinLogin', { mobile });
        return;
      }
      await platformApi.setupMpinWithOtp(mobile, otp, confirm);
      navigation.replace('BiometricSetup', { mobile, mpin: confirm });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save MPIN');
      setPin('');
    } finally {
      setLoading(false);
    }
  };

  const add = (d: string) => {
    if (pin.length >= MPIN_LENGTH || loading) return;
    const next = pin + d;
    setPin(next);
    setError(null);
    if (next.length === MPIN_LENGTH) void finish(next);
  };

  const stepCurrent = flow === 'reset' ? 3 : 4;

  return (
    <MpinScreenLayout
      heroLogo
      title="Confirm your MPIN"
      subtitle="Enter the same MPIN once more."
      pinLength={MPIN_LENGTH}
      filled={pin.length}
      shake={shake}
      error={error}
      loading={loading}
      loadingLabel="Saving your MPIN…"
      accountMobile={mobile}
      step={{ current: stepCurrent, total: flow === 'reset' ? 3 : 4 }}
      onBack={() => navigation.goBack()}
      onDigit={add}
      onDelete={() => setPin((p) => p.slice(0, -1))}
      keypadDisabled={loading}
    />
  );
}

function BiometricSetupScreen({ route }: BiometricProps) {
  const { mobile, mpin } = route.params;
  const { loginMobile, enableBiometricLogin } = useAuth();
  const [bio, setBio] = useState<{ available: boolean; face?: boolean }>({ available: false });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void getBiometricSupport().then((s) =>
      setBio({ available: s.available, face: s.biometryType === 'facial' }),
    );
  }, []);

  const complete = async (enable: boolean) => {
    setLoading(true);
    setError(null);
    try {
      const savedScope = await getSavedLoginScope(mobile);
      await loginMobile(mobile, mpin, savedScope ?? undefined);
      if (enable) {
        const ok = await enableBiometricLogin();
        if (ok) await setBiometricEnabled(true);
      }
      await setSavedMobile(mobile);
      await setOnboardingDone();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong. Try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      variant="hero"
      scroll
      showLogo={false}
      title="Sign in faster"
      subtitle="Use fingerprint or Face ID for quick, secure access on this device."
      trustBadge
    >
      <AuthCard title="Sign in faster" subtitle="Use fingerprint or Face ID for quick access on this device.">
        <View style={splashStyles.bioHero}>
          <View style={splashStyles.bioIconRing}>
            {bio.face ? <FaceIdIcon size={48} /> : <FingerprintIcon size={48} />}
          </View>
          {!bio.available && (
            <Text style={splashStyles.bioUnavailable}>
              Biometric login isn&apos;t available on this device. You can still use MPIN.
            </Text>
          )}
        </View>
        <AuthError message={error} />
        <AuthButton
          label="Enable Biometric Login"
          onPress={() => complete(true)}
          disabled={!bio.available}
          loading={loading}
          icon={<FingerprintIcon size={20} color="#fff" />}
        />
        <AuthButton
          label={bio.available ? 'Maybe later' : 'Continue with MPIN'}
          onPress={() => complete(false)}
          variant="ghost"
          loading={loading}
        />
      </AuthCard>
    </AuthShell>
  );
}

function MpinLoginScreen() {
  return <LoginScreen />;
}

function ForgotMpinScreen({ navigation, route }: ForgotProps) {
  const [mobile, setMobile] = useState(route.params?.mobile ?? '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(!isValidIndianMobile(route.params?.mobile ?? ''));

  useEffect(() => {
    void getSavedMobile().then((m) => {
      const fromRoute = route.params?.mobile;
      const resolved = fromRoute && isValidIndianMobile(fromRoute) ? fromRoute : m;
      if (resolved && isValidIndianMobile(resolved)) {
        setMobile(resolved);
        setEditing(false);
      } else {
        setEditing(true);
      }
    });
  }, [route.params?.mobile]);

  const submit = async () => {
    if (!isValidIndianMobile(mobile)) {
      setError('Enter a valid mobile number');
      setEditing(true);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await platformApi.requestMobileOtp(mobile);
      navigation.navigate('OtpVerify', { mobile, flow: 'reset' });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Unable to send OTP on WhatsApp');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      variant="hero"
      scroll
      showBack
      showLogo={false}
      title="Forgot MPIN?"
      subtitle="We'll send a 4-digit OTP on WhatsApp to verify your identity."
      step={{ current: 1, total: 3 }}
    >
      <View style={splashStyles.forgotLogoWrap}>
        <GumastaAppIcon size={64} />
      </View>
      {editing || !isValidIndianMobile(mobile) ? (
        <MobileNumberField value={mobile} onChange={setMobile} />
      ) : (
        <Pressable onPress={() => setEditing(true)} style={splashStyles.maskedMobile}>
          <Text style={splashStyles.maskedLabel}>Account</Text>
          <Text style={splashStyles.maskedValue}>{formatMobileMask(mobile)}</Text>
          <Text style={splashStyles.maskedEdit}>Change</Text>
        </Pressable>
      )}
      <AuthError message={error} />
      <AuthButton
        label={loading ? 'Sending OTP…' : 'Send OTP on WhatsApp'}
        onPress={submit}
        loading={loading}
        fullWidth
      />
    </AuthShell>
  );
}

export function AuthNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false, animation: 'fade_from_bottom' }}>
      <Stack.Screen name="AuthSplash" component={AuthSplashScreen} />
      <Stack.Screen name="MobileNumber" component={MobileNumberScreen} />
      <Stack.Screen name="OtpVerify" component={OtpVerifyScreen} />
      <Stack.Screen name="CreateMpin" component={CreateMpinScreen} />
      <Stack.Screen name="ConfirmMpin" component={ConfirmMpinScreen} />
      <Stack.Screen name="BiometricSetup" component={BiometricSetupScreen} />
      <Stack.Screen name="MpinLogin" component={MpinLoginScreen} />
      <Stack.Screen name="ForgotMpin" component={ForgotMpinScreen} />
    </Stack.Navigator>
  );
}

const splashStyles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#fff' },
  accentBar: { height: 4, backgroundColor: authTheme.primary },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  tagline: {
    marginTop: 16,
    fontSize: 12,
    fontWeight: '600',
    color: authTheme.muted,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  sub: { marginTop: 6, fontSize: 14, color: authTheme.muted, fontWeight: '400' },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingBottom: 36,
  },
  footerText: { fontSize: 13, fontWeight: '600', color: authTheme.muted },
  hint: { marginTop: 16, fontSize: 13, color: authTheme.muted, textAlign: 'center', lineHeight: 20 },
  linkWrap: { paddingVertical: 12 },
  link: { textAlign: 'center', color: authTheme.primary, fontWeight: '700', fontSize: 15 },
  linkMuted: { color: authTheme.muted },
  loading: { textAlign: 'center', color: authTheme.muted, fontWeight: '600', marginTop: 20, fontSize: 15 },
  bioHero: { alignItems: 'center', paddingVertical: 24 },
  bioIconRing: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: '#eff6ff',
    borderWidth: 2,
    borderColor: '#bfdbfe',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  bioUnavailable: { color: authTheme.muted, textAlign: 'center', fontSize: 14, lineHeight: 20, paddingHorizontal: 16 },
  maskedMobile: {
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: authTheme.border,
    padding: 20,
    alignItems: 'center',
    marginBottom: 8,
  },
  maskedLabel: { fontSize: 12, color: authTheme.muted, fontWeight: '600', marginBottom: 6 },
  maskedValue: { fontSize: 20, fontWeight: '800', color: authTheme.navy, letterSpacing: 0.5 },
  maskedEdit: { marginTop: 8, fontSize: 14, fontWeight: '700', color: authTheme.primary },
  forgotLogoWrap: { alignItems: 'center', marginBottom: 20 },
});
