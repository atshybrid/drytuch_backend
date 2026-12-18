/** User-facing Metro / attach commands (always from repo root Gumasta_Backend). */

import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MOBILE_PKG_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

/** True when this Node process was started with cwd = apps/mobile (pnpm --filter). */
export function isMobilePackageCwd() {
  const cwd = process.cwd().replace(/\\/g, '/');
  return (
    cwd.endsWith('/apps/mobile') ||
    cwd === MOBILE_PKG_DIR.replace(/\\/g, '/') ||
    cwd.endsWith('/Gumasta_Backend/apps/mobile')
  );
}

/** Copy-paste from Gumasta_Backend repo root. */
export function metroStartCommand() {
  return 'pnpm metro';
}

/** Copy-paste from Gumasta_Backend repo root. */
export function androidAttachCommand() {
  return 'pnpm android:attach';
}

export function printMetroStartHint(prefix = '  ') {
  console.log(`${prefix}Metro (repo root, keep terminal open): ${metroStartCommand()}`);
}

export function printWirelessAttachFlow() {
  console.log(`
📱 Physical Android (wireless adb):

  Option A — one terminal for Metro, one for phone:
    Terminal 1: ${metroStartCommand()}
    Terminal 2: pnpm android:connect <phone-ip:port> && pnpm android:reverse && ${androidAttachCommand()}

  Option B — only phone terminal (Metro auto-starts in background on attach):
    pnpm android:connect <phone-ip:port> && pnpm android:reverse && ${androidAttachCommand()}

  Red screen "Could not connect" + localhost:8081 = app opened from icon without bundle URL.
  Fix: run android:attach (opens http://<EXPO_PUBLIC_API_HOST>:8081) OR scan QR in Metro terminal.

  Terminal 2 (Metro must stay running in Terminal 1):
    pnpm android:connect <phone-ip:port>
    pnpm android:reverse
    pnpm android:attach

  Manual: shake phone → Dev menu → "Change bundle location" → 192.168.1.35:8081
`);
}
