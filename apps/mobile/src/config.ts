import Constants from 'expo-constants';
import { NativeModules, Platform } from 'react-native';

/** Metro bundle URL → Mac LAN IP (works on physical device dev builds) */
function hostFromScriptUrl(): string | null {
  try {
    const source = NativeModules.SourceCode as {
      scriptURL?: string;
      getConstants?: () => { scriptURL?: string };
    } | undefined;
    const url = source?.getConstants?.()?.scriptURL ?? source?.scriptURL;
    if (!url) return null;
    const match = url.match(/^https?:\/\/([^/:]+)/);
    const host = match?.[1];
    if (host && host !== 'localhost' && host !== '127.0.0.1') return host;
  } catch {
    // ignore
  }
  return null;
}

function hostFromMetroConstants(): string | null {
  const hostUri = Constants.expoConfig?.hostUri;
  if (hostUri) {
    const host = hostUri.split(':')[0];
    if (host && host !== 'localhost') return host;
  }

  const manifest2 = (Constants as {
    manifest2?: { extra?: { expoClient?: { hostUri?: string } } };
  }).manifest2;
  const clientHost = manifest2?.extra?.expoClient?.hostUri?.split(':')[0];
  if (clientHost && clientHost !== 'localhost') return clientHost;

  const legacy = (Constants as { manifest?: { debuggerHost?: string } }).manifest?.debuggerHost;
  if (legacy) {
    const host = legacy.split(':')[0];
    if (host && host !== 'localhost') return host;
  }

  return null;
}

function hostFromExpoExtra(): string | null {
  const extra = Constants.expoConfig?.extra as { apiHost?: string } | undefined;
  const host = extra?.apiHost?.trim();
  if (host && host !== 'localhost' && host !== '127.0.0.1') return host;
  return null;
}

function androidAdbReverseEnabled(): boolean {
  return (
    __DEV__ &&
    Platform.OS === 'android' &&
    (process.env.EXPO_PUBLIC_ANDROID_ADB_REVERSE === 'true' ||
      (Constants.expoConfig?.extra as { androidAdbReverse?: boolean } | undefined)?.androidAdbReverse ===
        true)
  );
}

const PRODUCTION_API_HOST = 'api.gumasta.amoghnya.in';

/** Platform API is always HTTPS :443 — never :3000 (dev port on public host fails on phones). */
export function isPlatformProductionHost(host: string): boolean {
  const h = host.replace(/^https?:\/\//, '').split('/')[0].split(':')[0].toLowerCase();
  return h === PRODUCTION_API_HOST || h.endsWith('.gumasta.amoghnya.in');
}

function expoExtra(): {
  apiHost?: string;
  apiHttps?: boolean;
  apiUseLan?: boolean;
  androidAdbReverse?: boolean;
  releaseBuild?: boolean;
} {
  return (Constants.expoConfig?.extra ?? {}) as {
    apiHost?: string;
    apiHttps?: boolean;
    apiUseLan?: boolean;
    androidAdbReverse?: boolean;
    releaseBuild?: boolean;
  };
}

function isReleaseApp(): boolean {
  return !__DEV__ || expoExtra().releaseBuild === true || process.env.EXPO_PUBLIC_RELEASE_BUILD === '1';
}

function lanApiHost(): string | null {
  const extraHost = expoExtra().apiHost?.trim();
  if (extraHost && extraHost !== 'localhost' && extraHost !== '127.0.0.1') return extraHost;
  const envHost = process.env.EXPO_PUBLIC_API_HOST?.trim();
  if (envHost && envHost !== 'localhost' && envHost !== '127.0.0.1') return envHost;
  const fromMetro = hostFromMetroConstants();
  if (fromMetro && fromMetro !== 'localhost' && fromMetro !== '127.0.0.1') return fromMetro;
  return null;
}

function useLanApiEnabled(): boolean {
  if (expoExtra().apiUseLan === true) return true;
  return process.env.EXPO_PUBLIC_API_USE_LAN === 'true';
}

function resolveApiHost(): string {
  if (isReleaseApp()) {
    const fromEnv = process.env.EXPO_PUBLIC_API_HOST?.trim();
    const fromExtra = hostFromExpoExtra();
    const host = fromEnv || fromExtra || PRODUCTION_API_HOST;
    return host.replace(/^https?:\/\//, '').split('/')[0].split(':')[0];
  }

  const useLanApi = useLanApiEnabled();

  // USB / wireless adb reverse: phone 127.0.0.1:3000 → Mac :3000 (run pnpm android:reverse)
  if (__DEV__ && Platform.OS === 'android' && androidAdbReverseEnabled()) {
    return '127.0.0.1';
  }

  // Wi‑Fi only (no reverse): API on Mac LAN IP — phone must reach EXPO_PUBLIC_API_HOST:3000
  if (__DEV__ && Platform.OS === 'android' && useLanApi) {
    const lan = lanApiHost();
    if (lan) return lan;
  }

  const envHost = process.env.EXPO_PUBLIC_API_HOST?.trim();
  if (envHost && envHost !== 'localhost' && envHost !== '127.0.0.1') return envHost;

  const fromExtra = hostFromExpoExtra();
  if (fromExtra) return fromExtra;

  const fromScript = hostFromScriptUrl();
  if (fromScript) return fromScript;

  const fromMetro = hostFromMetroConstants();
  if (fromMetro) return fromMetro;

  return 'localhost';
}

const host = resolveApiHost();
const useHttps =
  isPlatformProductionHost(host) ||
  (isReleaseApp()
    ? expoExtra().apiHttps !== false
    : process.env.EXPO_PUBLIC_API_HTTPS === 'true');
const scheme = useHttps ? 'https' : 'http';
const port = useHttps ? '' : ':3000';
const origin = `${scheme}://${host}${port}`;

export const API_HOST = host;
export const API_ORIGIN = origin;
/** Platform API — all industries (manufacturing, cafe, …). Tenant is chosen at login, not via white-label domain. */
export const API_BASE_URL = `${origin}/api/v1`;
export const STORE_API_BASE_URL = `${origin}/api/admin`;
/** Legacy ecommerce admin slug only — not used for manufacturing branch desk. */
export const STORE_SLUG = process.env.EXPO_PUBLIC_STORE_SLUG ?? 'drytuch';

if (__DEV__) {
  console.log('[Gumasta] API host:', host, '→', API_BASE_URL);
  if (Platform.OS === 'android' && useLanApiEnabled() && host !== '127.0.0.1') {
    console.log('[Gumasta] API via Mac Wi‑Fi (LAN). Phone must be on same Wi‑Fi; keep pnpm dev:api running.');
  }
  if (Platform.OS === 'android' && host === '127.0.0.1' && androidAdbReverseEnabled()) {
    console.log('[Gumasta] API via adb reverse (127.0.0.1:3000). Run pnpm android:reverse if requests fail.');
  }
  if (Platform.OS === 'android' && host === '127.0.0.1' && !androidAdbReverseEnabled()) {
    console.warn(
      '[Gumasta] Using 127.0.0.1 — run pnpm android:reverse or set EXPO_PUBLIC_ANDROID_ADB_REVERSE=true',
    );
  }
  if (Platform.OS === 'android' && host !== '127.0.0.1' && !hostFromMetroConstants()) {
    console.warn(
      '[Gumasta] Wi‑Fi API host — Mac IP must match EXPO_PUBLIC_API_HOST (same LAN as phone). Or use adb reverse.',
    );
  }
}
