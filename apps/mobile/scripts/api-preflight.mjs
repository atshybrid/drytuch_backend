#!/usr/bin/env node
import { execSync } from 'node:child_process';
import { loadMobileEnv } from './load-mobile-env.mjs';

function httpOk(url) {
  try {
    const code = execSync(`curl -s -m 3 -o /dev/null -w "%{http_code}" "${url}"`, {
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe'],
    }).trim();
    return code.startsWith('2');
  } catch {
    return false;
  }
}

function macWifiIp() {
  try {
    return execSync('ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null', {
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe'],
    }).trim();
  } catch {
    return '';
  }
}

export function runApiPreflight({ warnOnly = true } = {}) {
  const env = loadMobileEnv();
  const useLan = env.EXPO_PUBLIC_API_USE_LAN === 'true';
  const envHost = env.EXPO_PUBLIC_API_HOST?.trim();
  const macIp = macWifiIp();

  const localUrl = 'http://127.0.0.1:3000/api/v1/health/live';
  const localOk = httpOk(localUrl);

  if (!localOk) {
    const msg = `
⚠ API is NOT running on this Mac (port 3000).

  Terminal (repo root Gumasta_Backend):
    pnpm dev:api

  Then reload the app on the phone (shake → Reload).
`;
    if (warnOnly) console.warn(msg);
    else {
      console.error(msg);
      process.exit(1);
    }
    return false;
  }

  if (useLan) {
    if (!envHost) {
      console.warn(
        '\n⚠ EXPO_PUBLIC_API_USE_LAN=true but EXPO_PUBLIC_API_HOST is empty — set Mac Wi‑Fi IP in apps/mobile/.env\n',
      );
    } else if (macIp && envHost !== macIp) {
      console.warn(
        `\n⚠ EXPO_PUBLIC_API_HOST=${envHost} but Mac Wi‑Fi IP is ${macIp}. Update apps/mobile/.env, restart Metro (pnpm metro), reload app.\n`,
      );
    }
    const lanUrl = `http://${envHost}:3000/api/v1/health/live`;
    if (envHost && !httpOk(lanUrl)) {
      console.warn(
        `\n⚠ API works on 127.0.0.1 but not http://${envHost}:3000 — wrong IP, VPN, or firewall. Mac IP: ${macIp || 'unknown'}\n`,
      );
    } else if (envHost) {
      console.log(`✓ API reachable on LAN http://${envHost}:3000`);
    }
  } else {
    console.log('✓ API reachable on Mac :3000 (phone uses adb reverse → 127.0.0.1:3000)');
  }

  return true;
}

