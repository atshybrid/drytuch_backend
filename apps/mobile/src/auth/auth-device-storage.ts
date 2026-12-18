import * as SecureStore from 'expo-secure-store';

const KEYS = {
  savedMobile: 'gumasta_auth_mobile',
  savedLoginScope: 'gumasta_auth_login_scope',
  biometric: 'gumasta_biometric_enabled',
  onboardingDone: 'gumasta_auth_onboarded',
  bioRefresh: 'gumasta_bio_refresh',
} as const;

export type SavedLoginScope = {
  industryCode?: string;
  tenantId?: string;
};

const BIO_OPTS: SecureStore.SecureStoreOptions = {
  requireAuthentication: true,
  authenticationPrompt: 'Sign in to Gumasta ERP',
};

export async function getSavedMobile(): Promise<string | null> {
  return SecureStore.getItemAsync(KEYS.savedMobile);
}

export async function setSavedMobile(mobile: string) {
  await SecureStore.setItemAsync(KEYS.savedMobile, mobile);
}

export async function clearSavedMobile() {
  await SecureStore.deleteItemAsync(KEYS.savedMobile);
  await SecureStore.deleteItemAsync(KEYS.savedLoginScope);
}

export async function getSavedLoginScope(mobile: string): Promise<SavedLoginScope | null> {
  const raw = await SecureStore.getItemAsync(KEYS.savedLoginScope);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { mobile?: string; scope?: SavedLoginScope };
    const digits = mobile.replace(/\D/g, '');
    if (parsed.mobile?.replace(/\D/g, '') !== digits) return null;
    return parsed.scope ?? null;
  } catch {
    return null;
  }
}

export async function setSavedLoginScope(mobile: string, scope: SavedLoginScope) {
  const payload = JSON.stringify({
    mobile: mobile.replace(/\D/g, ''),
    scope: {
      ...(scope.industryCode ? { industryCode: scope.industryCode } : {}),
      ...(scope.tenantId ? { tenantId: scope.tenantId } : {}),
    },
  });
  await SecureStore.setItemAsync(KEYS.savedLoginScope, payload);
}

export async function isBiometricEnabled(): Promise<boolean> {
  const v = await SecureStore.getItemAsync(KEYS.biometric);
  return v === '1';
}

export async function setBiometricEnabled(enabled: boolean) {
  if (enabled) await SecureStore.setItemAsync(KEYS.biometric, '1');
  else {
    await SecureStore.deleteItemAsync(KEYS.biometric);
    await clearBiometricRefreshToken();
  }
}

export async function saveBiometricRefreshToken(refreshToken: string) {
  try {
    await SecureStore.setItemAsync(KEYS.bioRefresh, refreshToken, BIO_OPTS);
  } catch (firstErr) {
    // Some Android builds/emulators cannot use biometric-backed keystore (no lock screen, OEM bugs).
    try {
      await SecureStore.setItemAsync(KEYS.bioRefresh, refreshToken);
    } catch {
      await SecureStore.deleteItemAsync(KEYS.bioRefresh);
      throw firstErr;
    }
  }
}

/** Triggers device biometric before returning the stored refresh token. */
export async function getBiometricRefreshToken(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(KEYS.bioRefresh, BIO_OPTS);
  } catch {
    return null;
  }
}

export async function clearBiometricRefreshToken() {
  await SecureStore.deleteItemAsync(KEYS.bioRefresh);
}

export async function hasBiometricSession(): Promise<boolean> {
  if (!(await isBiometricEnabled())) return false;
  const v = await SecureStore.getItemAsync(KEYS.bioRefresh);
  return Boolean(v);
}

export async function isOnboardingDone(): Promise<boolean> {
  const v = await SecureStore.getItemAsync(KEYS.onboardingDone);
  return v === '1';
}

export async function setOnboardingDone() {
  await SecureStore.setItemAsync(KEYS.onboardingDone, '1');
}
