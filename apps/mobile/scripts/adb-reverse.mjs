#!/usr/bin/env node
/**
 * Port-forward Metro (8081) and API (3000) to the phone when using adb reverse + 127.0.0.1 in the app.
 * Set ANDROID_SERIAL if multiple devices: adb devices -l
 */
import { execSync, spawnSync } from 'node:child_process';
import {
  disconnectSerial,
  disconnectStale,
  deviceResponds,
  listOnlineIds,
  pickDeviceSerial,
} from './adb-pick-device.mjs';
import { loadMobileEnv } from './load-mobile-env.mjs';
import { runApiPreflight } from './api-preflight.mjs';
import { printMetroStartHint } from './metro-hint.mjs';

const env = loadMobileEnv();
const connectArg =
  process.argv.find((a) => /^\d{1,3}(\.\d{1,3}){3}:\d+$/.test(a)) ||
  process.env.ANDROID_ADB_CONNECT?.trim() ||
  env.ANDROID_ADB_CONNECT?.trim();

if (connectArg && !listOnlineIds().some((id) => deviceResponds(id))) {
  console.log(`→ adb connect ${connectArg}`);
  spawnSync('adb', ['connect', connectArg], { stdio: 'inherit' });
  spawnSync('sleep', ['2'], { stdio: 'ignore' });
  disconnectStale();
  if (!deviceResponds(connectArg)) {
    console.warn(`→ ${connectArg} not responding — port may have changed on the phone`);
    disconnectSerial(connectArg);
  }
}

let serial;
try {
  serial = pickDeviceSerial();
} catch (e) {
  const msg = e instanceof Error ? e.message : String(e);
  if (msg === 'NO_DEVICE') {
    console.error(`
✗ No online adb device.

Wireless (OnePlus):
  1. Phone → Developer options → Wireless debugging → ON
  2. adb connect 192.168.1.3:<NEW_PORT>
  3. adb devices   # must show "device"

Then: pnpm android:run
`);
    process.exit(1);
  }
  if (msg.startsWith('MULTIPLE')) {
    const ids = listOnlineIds();
    console.error('Multiple adb devices. Pick one:\n');
    ids.forEach((d) => console.error(`  ANDROID_SERIAL=${d} pnpm android:run`));
    console.error('\nOr disconnect extras: adb disconnect <id>');
    process.exit(1);
  }
  console.error(msg);
  process.exit(1);
}

function adb(cmd) {
  execSync(`adb -s ${serial} ${cmd}`, { stdio: 'inherit' });
}

process.env.ANDROID_SERIAL = serial;
console.log(`Using device: ${serial}`);
adb('reverse --remove-all');
adb('reverse tcp:8081 tcp:8081');
adb('reverse tcp:3000 tcp:3000');
execSync(`adb -s ${serial} devices`, { stdio: 'inherit' });
console.log('\n✓ Reverse active (phone 127.0.0.1:8081 → Mac Metro, :3000 → API)');
if (serial.includes(':')) {
  const useLan = env.EXPO_PUBLIC_API_USE_LAN === 'true';
  if (!useLan) {
    console.log(
      '  Wireless adb tip: EXPO_PUBLIC_API_USE_LAN=true + Mac IP in apps/mobile/.env (API over Wi‑Fi; Metro still 127.0.0.1)',
    );
  }
}
runApiPreflight({ warnOnly: true });
printMetroStartHint();
console.log('  Open app: pnpm android:open   (or from repo root: pnpm android:attach)');
