import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { MobileAccountHint } from '@gumasta/mobile-api';
import {
  accountCardTitle,
  needsBusinessPick,
  resolveScopeFromSaved,
  scopeBusinessLabel,
  type LoginScope,
} from './login-scope';
import { GumastaAppIcon, GumastaBrandLogo } from '../components/gumasta-brand';
import { API_BASE_URL, API_HOST, isPlatformProductionHost } from '../config';
import { platformApi } from '../lib/api';
import { unwrapData } from '../lib/unwrap';
import { DEMO_ACCOUNTS } from '../lib/industry';
import { useAuth } from '../lib/auth-context';
import { authTheme, MPIN_LENGTH } from './auth-theme';
import { BackIcon, FingerprintIcon } from './auth-icons';
import {
  getSavedMobile,
  getSavedLoginScope,
  hasBiometricSession,
  isBiometricEnabled,
  setBiometricEnabled,
  setOnboardingDone,
  setSavedLoginScope,
  setSavedMobile,
} from './auth-device-storage';
import { getBiometricSupport } from './biometric';
import {
  AuthButton,
  AuthError,
  formatMobileMask,
  isValidIndianMobile,
  MobileNumberField,
  MpinDashInput,
  useShakeOnError,
} from './ui';
import type { AuthStackParamList } from './AuthNavigator';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BusinessScopeChip, IndustryOptionCard, IndustryPickHero } from './industry-pick-ui';
import { ApiError } from '../lib/auth-context';

type LoginStep = 'mobile' | 'industry' | 'mpin';

function isNetworkFailure(e: unknown): boolean {
  if (e instanceof ApiError) {
    const m = e.message.toLowerCase();
    return (
      m.includes('network') ||
      m.includes('reach') ||
      m.includes('cannot reach api') ||
      e.status === 0
    );
  }
  const msg = e instanceof Error ? e.message.toLowerCase() : '';
  return (
    msg.includes('network') ||
    msg.includes('fetch') ||
    msg.includes('failed to connect') ||
    msg.includes('connection')
  );
}

function networkErrorMessage(e: unknown): string {
  if (e instanceof ApiError && !isNetworkFailure(e)) return e.message;
  if (isNetworkFailure(e)) {
    if (isPlatformProductionHost(API_HOST)) {
      return `Cannot reach server (${API_BASE_URL}). Check Wi‑Fi or mobile data and try again.`;
    }
    return `Cannot reach API (${API_BASE_URL}). Same Wi‑Fi as Mac? Run pnpm dev:api. USB: adb reverse tcp:3000 tcp:3000.`;
  }
  return 'Could not verify number. Tap Continue to retry.';
}

function mpinLoginErrorMessage(mobile: string, e: unknown): string {
  if (isNetworkFailure(e)) {
    return networkErrorMessage(e);
  }
  if (e instanceof ApiError) {
    const msg = e.message;
    const lower = msg.toLowerCase();
    if (lower.includes('too many') || lower.includes('locked')) {
      return 'Too many attempts. Try again later.';
    }
    if (lower.includes('not set')) {
      return 'MPIN not set for this number. Use Forgot MPIN or ask your admin.';
    }
    if (lower.includes('invalid credentials') || e.status === 401) {
      const demo = DEMO_ACCOUNTS.find((a) => a.mobile === mobile);
      if (demo) {
        return `Wrong MPIN for ${demo.label}. Demo MPIN is ${demo.mpin} (run db seed on the same API your phone uses).`;
      }
      return 'Incorrect MPIN. Use Forgot MPIN or contact your admin.';
    }
    return __DEV__ ? `${msg} (${API_BASE_URL})` : msg;
  }
  if (__DEV__ && e instanceof Error) {
    return `${e.message} (${API_BASE_URL})`;
  }
  return 'Could not sign in. Check API connection and try again.';
}

export function LoginScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<AuthStackParamList>>();
  const route = useRoute<RouteProp<AuthStackParamList, 'MpinLogin'>>();
  const insets = useSafeAreaInsets();
  const { loginMobile, loginWithBiometric, enableBiometricLogin } = useAuth();

  const [step, setStep] = useState<LoginStep>('mobile');
  const [mobile, setMobile] = useState('');
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(false);
  const [booting, setBooting] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bioAvailable, setBioAvailable] = useState(false);
  const [bioSession, setBioSession] = useState(false);
  const [loginScope, setLoginScope] = useState<LoginScope | null>(null);
  const [industryOptions, setIndustryOptions] = useState<MobileAccountHint[]>([]);
  const [businessLabel, setBusinessLabel] = useState<string | null>(null);
  const shake = useShakeOnError(Boolean(error));
  const bioTried = useRef(false);

  const mobileReady = isValidIndianMobile(mobile);
  const showBio = bioAvailable && bioSession;
  const pinComplete = pin.length === MPIN_LENGTH;

  const applyCheckMobileResult = useCallback(
    async (digits: string, data: {
      requiresIndustryPick?: boolean;
      accounts?: MobileAccountHint[];
    }) => {
      const accounts = data.accounts ?? [];
      setIndustryOptions(accounts);

      const mustPick =
        needsBusinessPick(accounts) ||
        (Boolean(data.requiresIndustryPick) && accounts.length > 1);

      if (mustPick) {
        const savedScope = await getSavedLoginScope(digits);
        const fromSaved = resolveScopeFromSaved(accounts, savedScope);
        if (fromSaved && !needsBusinessPick(accounts, fromSaved)) {
          setLoginScope(fromSaved);
          setBusinessLabel(scopeBusinessLabel(fromSaved, accounts));
          setStep('mpin');
          return;
        }
        setLoginScope(null);
        setBusinessLabel(null);
        setStep('industry');
        return;
      }

      const account = accounts[0];
      const demo = DEMO_ACCOUNTS.find((a) => a.mobile === digits);
      const scope: LoginScope | null = demo?.industryCode
        ? { industryCode: demo.industryCode }
        : account
          ? {
              industryCode: account.industryCode,
              tenantId: account.tenantId ?? undefined,
            }
          : null;
      setLoginScope(scope);
      setBusinessLabel(scopeBusinessLabel(scope, accounts));
      setStep('mpin');
    },
    [],
  );

  useEffect(() => {
    void (async () => {
      const fromRoute = route.params?.mobile;
      const saved =
        (fromRoute && isValidIndianMobile(fromRoute) ? fromRoute : null) ?? (await getSavedMobile());
      if (saved && isValidIndianMobile(saved)) {
        setMobile(saved);
        setChecking(true);
        try {
          const demo = DEMO_ACCOUNTS.find((a) => a.mobile === saved);
          const res = await platformApi.checkMobile(
            saved,
            demo?.industryCode ? { industryCode: demo.industryCode } : undefined,
          );
          const data = unwrapData<{
            registered: boolean;
            requiresIndustryPick?: boolean;
            accounts?: MobileAccountHint[];
          }>(res.data);
          if (data.registered) {
            await applyCheckMobileResult(saved, data);
          } else {
            setStep('mpin');
          }
        } catch {
          setStep('mpin');
        } finally {
          setChecking(false);
        }
      }
      const support = await getBiometricSupport();
      setBioAvailable(support.available);
      setBioSession(await hasBiometricSession());
      setBooting(false);
    })();
  }, [route.params?.mobile, applyCheckMobileResult]);

  const goToMobile = () => {
    setPin('');
    setError(null);
    setLoginScope(null);
    setIndustryOptions([]);
    setBusinessLabel(null);
    setStep('mobile');
  };

  const openBusinessPicker = useCallback(async () => {
    if (!isValidIndianMobile(mobile)) return;
    setChecking(true);
    setError(null);
    try {
      const demo = DEMO_ACCOUNTS.find((a) => a.mobile === mobile);
      const res = await platformApi.checkMobile(
        mobile,
        demo?.industryCode ? { industryCode: demo.industryCode } : undefined,
      );
      const data = unwrapData<{
        registered: boolean;
        requiresIndustryPick?: boolean;
        accounts?: MobileAccountHint[];
      }>(res.data);
      const accounts = data.accounts ?? [];
      if (accounts.length > 1) {
        setIndustryOptions(accounts);
        setLoginScope(null);
        setBusinessLabel(null);
        setPin('');
        setStep('industry');
        return;
      }
      setError('This number is linked to one business only.');
    } catch (e) {
      setError(networkErrorMessage(e));
    } finally {
      setChecking(false);
    }
  }, [mobile]);

  const checkAndProceed = useCallback(async (digits: string) => {
    if (!isValidIndianMobile(digits) || checking) return;
    setChecking(true);
    setError(null);
    try {
      const demo = DEMO_ACCOUNTS.find((a) => a.mobile === digits);
      const res = await platformApi.checkMobile(
        digits,
        demo?.industryCode ? { industryCode: demo.industryCode } : undefined,
      );
      const data = unwrapData<{
        registered: boolean;
        hasMpin?: boolean;
        requiresIndustryPick?: boolean;
        accounts?: MobileAccountHint[];
      }>(res.data);
      if (!data.registered) {
        setError(
          __DEV__
            ? `Not registered on this server (${API_BASE_URL}). Staging: 9876543299 · MPIN 3299. Reload app after API/DB changes.`
            : 'This number is not registered. Contact admin or create account.',
        );
        return;
      }
      setMobile(digits);
      setPin('');
      await applyCheckMobileResult(digits, data);
    } catch (e) {
      setError(networkErrorMessage(e));
      if (__DEV__) console.warn('[login] checkMobile failed', API_BASE_URL, e);
    } finally {
      setChecking(false);
    }
  }, [checking, applyCheckMobileResult]);

  const tryBiometricLogin = useCallback(async () => {
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      const ok = await loginWithBiometric();
      if (!ok) {
        setError('Biometric unavailable. Enter your MPIN.');
        return;
      }
      await setOnboardingDone();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Biometric sign-in failed.');
    } finally {
      setLoading(false);
    }
  }, [loading, loginWithBiometric]);

  useEffect(() => {
    if (step !== 'mpin' || bioTried.current || !bioSession || !mobileReady) return;
    bioTried.current = true;
    const t = setTimeout(() => void tryBiometricLogin(), 700);
    return () => clearTimeout(t);
  }, [step, bioSession, mobileReady, tryBiometricLogin]);

  const submitMpin = async () => {
    if (!pinComplete || loading) return;
    if (needsBusinessPick(industryOptions, loginScope)) {
      setError('Select your company, then enter MPIN for that account.');
      void openBusinessPicker();
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await loginMobile(mobile, pin, loginScope ?? undefined);
      await setSavedMobile(mobile);
      if (loginScope) await setSavedLoginScope(mobile, loginScope);
      await setOnboardingDone();
      if (bioAvailable && !(await isBiometricEnabled())) {
        try {
          const enabled = await enableBiometricLogin();
          if (enabled) await setBiometricEnabled(true);
        } catch {
          // MPIN login succeeded — biometric vault optional on this device
        }
      }
    } catch (e) {
      setPin('');
      if (e instanceof ApiError && e.status === 409) {
        setError('Select your company, then enter MPIN for that account.');
        void openBusinessPicker();
      } else {
        setError(mpinLoginErrorMessage(mobile, e));
      }
      if (__DEV__) console.warn('[login] MPIN sign-in failed', API_BASE_URL, e);
    } finally {
      setLoading(false);
    }
  };

  if (booting) {
    return (
      <View style={styles.boot}>
        <GumastaAppIcon size={64} />
        <ActivityIndicator size="small" color={authTheme.primary} style={{ marginTop: 20 }} />
      </View>
    );
  }

  if (step === 'industry') {
    return (
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[styles.topBar, { height: insets.top + 3 }]} />
        <View style={[styles.page, { paddingTop: 32, paddingBottom: insets.bottom + 24 }]}>
          <Pressable onPress={goToMobile} style={styles.backBtn} accessibilityRole="button">
            <BackIcon />
          </Pressable>
          <Text style={styles.heading}>Choose your business</Text>
          <Text style={styles.lead}>
            This number is on more than one Gumasta account. Pick where you work today — each has its own
            MPIN.
          </Text>
          <IndustryPickHero mobile={mobile} count={industryOptions.length} />
          <View style={styles.formIndustry}>
            {industryOptions.map((opt) => (
              <IndustryOptionCard
                key={`${opt.tenantId ?? 'p'}-${opt.industryCode}`}
                opt={opt}
                onPress={() => {
                  const scope = {
                    industryCode: opt.industryCode,
                    tenantId: opt.tenantId ?? undefined,
                  };
                  setLoginScope(scope);
                  setBusinessLabel(accountCardTitle(opt));
                  setPin('');
                  setStep('mpin');
                }}
              />
            ))}
          </View>
        </View>
      </KeyboardAvoidingView>
    );
  }

  if (step === 'mobile') {
    return (
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[styles.topBar, { height: insets.top + 3 }]} />
        <View style={[styles.page, { paddingTop: 32, paddingBottom: insets.bottom + 24 }]}>
          <GumastaBrandLogo width={130} />
          <Text style={styles.heading}>Sign in</Text>
          <Text style={styles.lead}>Enter your registered mobile number to continue.</Text>

          <View style={styles.form}>
            <MobileNumberField
              value={mobile}
              onChange={(v) => {
                setMobile(v);
                setError(null);
              }}
              autoFocus
            />
            <AuthError message={error} inline />
            <AuthButton
              label={checking ? 'Checking…' : 'Continue'}
              onPress={() => void checkAndProceed(mobile)}
              loading={checking}
              disabled={!mobileReady || checking}
              fullWidth
            />
          </View>

          <Pressable onPress={() => navigation.navigate('MobileNumber')} style={styles.footerLink}>
            <Text style={styles.footerMuted}>New user? </Text>
            <Text style={styles.footerAccent}>Create account</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
    >
      <View style={[styles.topBar, { height: insets.top + 3 }]} />
      <View style={[styles.page, { paddingTop: 16, paddingBottom: insets.bottom + 24 }]}>
        <Pressable onPress={goToMobile} style={styles.backBtn} accessibilityRole="button">
          <BackIcon />
        </Pressable>

        <Text style={styles.heading}>Enter MPIN</Text>
        <Text style={styles.lead}>{formatMobileMask(mobile)}</Text>
        {businessLabel ? (
          <BusinessScopeChip industryCode={loginScope?.industryCode} label={businessLabel} />
        ) : null}
        <View style={styles.linkRowCompact}>
          <Pressable onPress={goToMobile} hitSlop={8}>
            <Text style={styles.changeLink}>Change number</Text>
          </Pressable>
          {industryOptions.length > 1 || needsBusinessPick(industryOptions) ? (
            <Pressable onPress={() => void openBusinessPicker()} hitSlop={8} disabled={checking}>
              <Text style={styles.changeLink}>Switch company</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={styles.form}>
          <MpinDashInput
            value={pin}
            onChange={(v) => {
              setPin(v);
              setError(null);
            }}
            length={MPIN_LENGTH}
            error={Boolean(error)}
            shake={shake}
            disabled={loading}
          />

          <AuthError message={error} inline />

          <View style={styles.linkRow}>
            {pin.length > 0 ? (
              <Pressable onPress={() => { setPin(''); setError(null); }} hitSlop={8}>
                <Text style={styles.mutedLink}>Clear</Text>
              </Pressable>
            ) : (
              <View />
            )}
            <Pressable onPress={() => navigation.navigate('ForgotMpin', { mobile })} hitSlop={8}>
              <Text style={styles.actionLink}>Forgot MPIN?</Text>
            </Pressable>
          </View>

          {showBio && !loading ? (
            <Pressable style={styles.bioRow} onPress={() => void tryBiometricLogin()}>
              <FingerprintIcon size={18} color={authTheme.primary} />
              <Text style={styles.actionLink}>Use fingerprint</Text>
            </Pressable>
          ) : null}

          {pinComplete ? (
            <AuthButton
              label="Login Secure"
              onPress={() => void submitMpin()}
              loading={loading}
              disabled={loading}
              fullWidth
            />
          ) : null}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  boot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  root: { flex: 1, backgroundColor: '#ffffff' },
  topBar: { backgroundColor: authTheme.primary },
  page: { flex: 1, paddingHorizontal: 28 },
  backBtn: { width: 40, height: 40, justifyContent: 'center', marginBottom: 20 },
  heading: {
    fontSize: 24,
    fontWeight: '700',
    color: authTheme.navy,
    marginTop: 28,
    letterSpacing: -0.3,
  },
  lead: {
    fontSize: 15,
    color: authTheme.muted,
    marginTop: 8,
    lineHeight: 22,
  },
  changeLink: {
    fontSize: 14,
    fontWeight: '600',
    color: authTheme.primary,
  },
  linkRowCompact: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
    gap: 12,
  },
  form: { marginTop: 36 },
  formIndustry: { marginTop: 4 },
  linkRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 16,
    marginBottom: 8,
  },
  mutedLink: { fontSize: 14, fontWeight: '500', color: authTheme.muted },
  actionLink: { fontSize: 14, fontWeight: '600', color: authTheme.primary },
  bioRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 16,
    paddingVertical: 4,
  },
  footerLink: { flexDirection: 'row', marginTop: 'auto', paddingTop: 24 },
  footerMuted: { fontSize: 14, color: authTheme.muted },
  footerAccent: { fontSize: 14, color: authTheme.primary, fontWeight: '700' },
});
