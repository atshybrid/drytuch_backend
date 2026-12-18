#!/usr/bin/env node
/**
 * Wireless/USB: adb reverse + install/launch debug app + start Metro (expo run:android).
 * Usage:
 *   pnpm android:run
 *   pnpm android:run 192.168.1.3:41167
 *   ANDROID_ADB_CONNECT=192.168.1.3:41167 pnpm android:run
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  disconnectSerial,
  disconnectStale,
  deviceResponds,
  pickDeviceSerial,
} from './adb-pick-device.mjs';
import { metroStartCommand } from './metro-hint.mjs';
import { loadMobileEnv, metroBundleUrl } from './load-mobile-env.mjs';
import { validateAdbConnect } from './adb-connect-validate.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const mobileRoot = join(__dir, '..');

const env = loadMobileEnv();
const connectArg =
  process.argv.find((a) => /^\d{1,3}(\.\d{1,3}){3}:\d+$/.test(a)) ||
  process.env.ANDROID_ADB_CONNECT?.trim() ||
  env.ANDROID_ADB_CONNECT?.trim();

if (connectArg) {
  const v = validateAdbConnect(connectArg);
  if (!v.ok) {
    console.error(`\n✗ ${v.message}`);
    if (v.hint) console.error(`  ${v.hint}\n`);
    process.exit(1);
  }
  console.log(`→ adb connect ${v.normalized}`);
  spawnSync('adb', ['connect', v.normalized], { stdio: 'inherit' });
  spawnSync('sleep', ['2'], { stdio: 'ignore' });
  disconnectStale();
  if (!deviceResponds(connectArg)) {
    console.warn(`→ ${connectArg} not responding (offline or wrong port) — disconnecting`);
    disconnectSerial(connectArg);
    console.warn('  Tip: Phone → Developer options → Wireless debugging → IP address & port (new each session)');
    console.warn('  Or run without IP: pnpm android:run (uses paired adb-tls device if available)\n');
  }
}

let serial;
try {
  serial = pickDeviceSerial();
} catch (e) {
  if (e instanceof Error && e.message === 'NO_DEVICE') {
    console.error('\n✗ No adb device ready (wireless port may have changed).');
    console.error('  Phone → Developer options → Wireless debugging → IP address & port');
    console.error('  Then from repo root:');
    console.error('    pnpm android:connect 192.168.1.3:<port>   # from phone Wireless debugging');
    console.error('    pnpm android:reverse');
    console.error('    pnpm android:run   # or pnpm android:attach if Metro already running\n');
    process.exit(1);
  }
  throw e;
}
process.env.ANDROID_SERIAL = serial;

function adb(...args) {
  spawnSync('adb', ['-s', serial, ...args], { stdio: 'inherit' });
}

console.log(`→ Device ${serial}`);
adb('reverse', '--remove-all');
adb('reverse', 'tcp:8081', 'tcp:8081');
adb('reverse', 'tcp:3000', 'tcp:3000');
console.log('✓ adb reverse 8081 + 3000\n→ expo run:android (builds debug app if needed, starts Metro)…\n');

// Gradle / Expo scripts call `node` by name — nvm is not on the daemon PATH.
const nodeBinary = process.execPath;
const nodeDir = dirname(nodeBinary);
const pathWithNode = `${nodeDir}${process.env.PATH ? `:${process.env.PATH}` : ''}`;
console.log(`→ NODE_BINARY=${nodeBinary}`);

spawnSync('./gradlew', ['--stop'], {
  cwd: join(mobileRoot, 'android'),
  stdio: 'ignore',
  env: { ...process.env, PATH: pathWithNode, NODE_BINARY: nodeBinary },
});

// Keep Gradle caches off a full Macintosh HD (repo often lives on /Volumes/Storage).
const storageRoot = existsSync('/Volumes/Storage') ? '/Volumes/Storage' : undefined;
const gradleHome =
  process.env.GRADLE_USER_HOME?.trim() ||
  (storageRoot ? `${storageRoot}/gradle-home` : undefined);
const tmpDir =
  process.env.TMPDIR?.trim() ||
  (storageRoot ? `${storageRoot}/tmp/gumasta-mobile-build` : undefined);

const metroHost = new URL(metroBundleUrl()).hostname;
console.log(`→ Metro bundle host for dev client: ${metroHost} (adb reverse → use 127.0.0.1)\n`);

const mobileEnv = loadMobileEnv();
const expoPublicEnv = Object.fromEntries(
  Object.entries(mobileEnv).filter(([k]) => k.startsWith('EXPO_PUBLIC_')),
);

const r = spawnSync('npx', ['expo', 'run:android', '--port', '8081'], {
  cwd: mobileRoot,
  stdio: 'inherit',
  env: {
    ...process.env,
    ...expoPublicEnv,
    ANDROID_SERIAL: serial,
    NODE_BINARY: nodeBinary,
    PATH: pathWithNode,
    REACT_NATIVE_PACKAGER_HOSTNAME: metroHost,
    ...(gradleHome ? { GRADLE_USER_HOME: gradleHome } : {}),
    ...(tmpDir ? { TMPDIR: tmpDir, TMP: tmpDir, TEMP: tmpDir } : {}),
  },
});

if (r.status === 0) {
  spawnSync('node', ['./scripts/android-open.mjs'], {
    cwd: mobileRoot,
    stdio: 'inherit',
    env: { ...process.env, ANDROID_SERIAL: serial },
  });
  console.log(`
────────────────────────────────────────────────────────────
  JS hot reload needs Metro in an open terminal (press r).

  Terminal 1 (keep running): ${metroStartCommand()}
  Terminal 2: pnpm android:attach   (after code changes, or if app stuck)

  Phone: shake → Dev menu → Reload
  OnePlus / wireless: if shake does nothing, run:
    adb -s ${serial} shell input keyevent 82

  "Skipping dev server" above = Metro already on :8081 (maybe background).
  Kill stale Metro: pnpm --filter @gumasta/mobile metro:kill
  then start fresh: ${metroStartCommand()}
────────────────────────────────────────────────────────────
`);
}

process.exit(r.status ?? 1);
