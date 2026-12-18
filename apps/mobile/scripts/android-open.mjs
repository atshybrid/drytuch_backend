#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { pickDeviceSerial } from './adb-pick-device.mjs';
import { metroBundleUrl } from './load-mobile-env.mjs';

let serial;
try {
  serial = pickDeviceSerial();
} catch (e) {
  const msg = e instanceof Error ? e.message : String(e);
  console.error(msg === 'NO_DEVICE' ? 'No device. adb connect <ip:port> then pnpm android:open' : msg);
  process.exit(1);
}

const pkg = 'com.gumasta.mobile';
const installed = spawnSync('adb', ['-s', serial, 'shell', 'pm', 'path', pkg], { encoding: 'utf8' });
if (!installed.stdout?.includes('package:')) {
  console.error(`
✗ "${pkg}" is not installed on this phone.

  android:attach only opens an existing dev build — it does not install the app.

  First time (or after uninstall): from repo root, with Metro running in another terminal:
    pnpm android:run

  Or install the release APK manually (hits production API — not for local dev).
`);
  process.exit(1);
}

const bundle = metroBundleUrl();
const metroUrl = encodeURIComponent(bundle);
const deepLink = `${pkg}://expo-development-client/?url=${metroUrl}`;

console.log(`→ Device ${serial}`);
console.log(`→ Dev client bundle URL: ${bundle}`);
console.log('→ Launching Gumasta (watch Metro terminal for "Bundling…")');

const r = spawnSync(
  'adb',
  ['-s', serial, 'shell', 'am', 'start', '-a', 'android.intent.action.VIEW', '-d', deepLink],
  { encoding: 'utf8' },
);

const out = `${r.stdout ?? ''}${r.stderr ?? ''}`;
if (out.includes('Warning: Activity not started')) {
  console.log('→ App brought to front (already running). Shake phone → Reload if screen is stuck.');
}

if (r.status !== 0) {
  console.error('\nDeep link failed. Open Gumasta from app drawer, then shake → Reload.');
  spawnSync('adb', ['-s', serial, 'shell', 'monkey', '-p', 'com.gumasta.mobile', '-c', 'android.intent.category.LAUNCHER', '1'], {
    stdio: 'inherit',
  });
}

process.exit(0);
