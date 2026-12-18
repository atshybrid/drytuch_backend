import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dir = dirname(fileURLToPath(import.meta.url));

export function loadMobileEnv() {
  const path = join(__dir, '..', '.env');
  const out = {};
  if (!existsSync(path)) return out;
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const eq = t.indexOf('=');
    if (eq < 1) continue;
    const key = t.slice(0, eq).trim();
    let val = t.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

/** URL the dev client should load. */
export function metroBundleUrl() {
  const env = loadMobileEnv();
  const lan = env.EXPO_PUBLIC_API_HOST?.trim() || '192.168.1.32';
  const useLan = env.EXPO_PUBLIC_API_USE_LAN === 'true';
  const reverse = env.EXPO_PUBLIC_ANDROID_ADB_REVERSE === 'true';

  // Wi‑Fi dev: phone loads Metro from Mac LAN IP (pnpm metro --host lan). No adb reverse needed for JS.
  if (useLan && lan) return `http://${lan}:8081`;
  if (reverse) return 'http://127.0.0.1:8081';
  return `http://${lan}:8081`;
}
