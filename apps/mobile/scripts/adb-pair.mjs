#!/usr/bin/env node
/**
 * Pair Mac with phone for wireless debugging (Android 11+).
 *
 * Phone → Developer options → Wireless debugging → Pair device with pairing code
 * Use the IP:port and 6-digit code from THAT dialog (not the main screen port).
 *
 * Usage:
 *   pnpm android:pair 192.168.1.3:41234 123456
 * Then connect with the OTHER port on the main Wireless debugging screen:
 *   pnpm android:connect 192.168.1.3:<debug-port-from-main-screen>
 */
import { spawnSync } from 'node:child_process';
import { validateAdbConnect } from './adb-connect-validate.mjs';

const pairArg = process.argv[2];
const code = process.argv[3]?.trim();

if (!pairArg || !code) {
  console.error(`
Usage: pnpm android:pair <pair-ip:port> <6-digit-code>

On phone: Wireless debugging → Pair device with pairing code
  • Pairing address:port (e.g. 192.168.1.3:41234)
  • 6-digit code

Then use the main screen "IP address & port" (different port!) with:
  pnpm android:connect 192.168.1.3:<debug-port>
`);
  process.exit(1);
}

const v = validateAdbConnect(pairArg);
if (!v.ok) {
  console.error(`✗ ${v.message}`);
  if (v.hint) console.error(`  ${v.hint}`);
  process.exit(1);
}

console.log(`→ adb pair ${v.normalized} …`);
const r = spawnSync('adb', ['pair', v.normalized, code], { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
const out = `${r.stdout ?? ''}${r.stderr ?? ''}`.trim();
if (out) console.log(out);

if (r.status !== 0) {
  console.error('\n✗ Pairing failed. Same Wi‑Fi as Mac, fresh code, wireless debugging ON.');
  process.exit(r.status ?? 1);
}

console.log(`
✓ Paired (${v.normalized} was pair-only — do NOT adb connect to that port).

On phone: back to Wireless debugging MAIN page → copy "IP address & port" (new number).

  pnpm android:connect 192.168.1.3:<MAIN-screen-port> && pnpm android:reverse && pnpm android:attach

If unsure of port:
  pnpm android:find-port 192.168.1.3
`);
