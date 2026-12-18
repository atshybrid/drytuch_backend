#!/usr/bin/env node
/**
 * Verify adb has an online device before expo run:android.
 * Does NOT run "adb kill-server" by default — that drops wireless connections
 * you just made with "adb connect".
 *
 * Usage:
 *   node scripts/adb-doctor.mjs
 *   node scripts/adb-doctor.mjs 192.168.1.3:42519
 *   ANDROID_ADB_CONNECT=192.168.1.3:42519 pnpm android:doctor
 *   pnpm android:doctor:reset   # kill-server + fresh start
 */
import { execSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateAdbConnect } from './adb-connect-validate.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const envPath = join(__dir, '..', '.env');

function loadEnvConnect() {
  if (!existsSync(envPath)) return '';
  const raw = readFileSync(envPath, 'utf8');
  const m = raw.match(/^ANDROID_ADB_CONNECT=(.+)$/m);
  return m ? m[1].trim().replace(/^["']|["']$/g, '') : '';
}

function sh(cmd) {
  return execSync(cmd, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim();
}

function shInherit(cmd) {
  execSync(cmd, { stdio: 'inherit' });
}

function parseDevices(raw) {
  return raw
    .split('\n')
    .slice(1)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [id, state, ...rest] = line.split(/\s+/);
      return { id, state, rest: rest.join(' ') };
    });
}

function listOnline() {
  const afterRaw = sh('adb devices -l');
  const after = parseDevices(afterRaw);
  return { raw: afterRaw, online: after.filter((r) => r.state === 'device') };
}

const hardReset = process.env.ANDROID_ADB_RESET === '1' || process.argv.includes('--reset');
const connectArg =
  process.argv.find((a) => /^\d{1,3}(\.\d{1,3}){3}:\d+$/.test(a)) ||
  process.env.ANDROID_ADB_CONNECT?.trim() ||
  loadEnvConnect();

if (hardReset) {
  console.log('→ Restarting adb (reset)…');
  try {
    shInherit('adb kill-server');
  } catch {
    /* ok */
  }
} else {
  console.log('→ Checking adb (keeping your wireless connect)…');
}

shInherit('adb start-server');

let { raw: afterRaw, online } = listOnline();

const rows = parseDevices(afterRaw);
for (const row of rows) {
  if (row.state === 'offline' || row.state === 'unauthorized') {
    console.log(`→ Disconnecting ${row.id} (${row.state})`);
    try {
      sh(`adb disconnect ${row.id}`);
    } catch {
      /* ok */
    }
  }
}

({ raw: afterRaw, online } = listOnline());

let connectTarget = connectArg;
let lastConnectLog = '';
if (!online.length && connectArg) {
  const v = validateAdbConnect(connectArg);
  if (!v.ok) {
    console.error(`\n✗ ${v.message}`);
    if (v.hint) console.error(`  ${v.hint}\n`);
    process.exit(1);
  }
  connectTarget = v.normalized;
  console.log(`→ Connecting ${connectTarget} …`);
  let connectLog = '';
  try {
    connectLog = execSync(`adb connect ${connectTarget}`, {
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe'],
    }).trim();
    if (connectLog) console.log(connectLog);
  } catch (e) {
    connectLog = `${e.stdout ?? ''}${e.stderr ?? ''}`.trim();
    if (connectLog) console.log(connectLog);
  }
  lastConnectLog = connectLog;
  try {
    execSync('sleep 1');
  } catch {
    /* win */
  }
  ({ raw: afterRaw, online } = listOnline());
}

console.log('\nadb devices:');
console.log(afterRaw || '(none)');

if (online.length === 1) {
  const serial = online[0].id;
  console.log(`\n✓ Ready: ${serial}`);
  console.log(`  Tip: ANDROID_SERIAL=${serial} pnpm android:reverse`);
  process.exit(0);
}

if (online.length > 1) {
  console.error('\n✗ Multiple devices connected. Pick one:\n');
  online.forEach((r) => console.error(`  ANDROID_SERIAL=${r.id} pnpm android`));
  process.exit(1);
}

const connectLog = lastConnectLog;
const refused =
  /connection refused/i.test(connectLog) || /failed to connect/i.test(connectLog);
const timedOut = /timed out/i.test(connectLog);

const connectFailHint = connectTarget
  ? refused
    ? `
Connect failed on ${connectTarget} (port refused / expired / wrong port).

  1) Phone & Mac same Wi‑Fi (Mac is often 192.168.1.x — run: ipconfig getifaddr en0)
  2) Wireless debugging ON → if never paired on this Mac:
       Pair device with pairing code → pnpm android:pair <pair-ip:port> <6-digit-code>
  3) On MAIN Wireless debugging screen (not the pair popup) copy "IP address & port"
       → pnpm android:connect <that-ip:port>
     Do NOT use the pairing dialog port for connect.
  4) Port changes when you toggle wireless debugging — copy a fresh one within ~1 min
  5) Optional scan: pnpm android:find-port 192.168.1.104

  Then:
    pnpm android:connect <fresh-ip:port> && pnpm android:reverse && pnpm android:attach

  USB fallback: cable → adb devices → pnpm android:run
`
    : timedOut
      ? `
"Operation timed out" on ${connectTarget}:
  • Same Wi‑Fi, correct 192.168.x.x IP, fresh port from phone
  • Or USB cable → pnpm android:run
`
      : `
Could not connect to ${connectTarget}. Refresh IP:port on phone or use USB.
`
  : '';

console.error(`
✗ No online Android device.
${connectFailHint}
Common mistake: you ran "adb connect …" then "pnpm android" — older doctor ran
"adb kill-server" and dropped the connection. This script no longer does that
unless you run: pnpm android:doctor:reset

Wireless (OnePlus / Android 11+):
  1. Wireless debugging → ON
  2. Pair device with pairing code → pnpm android:pair <pair-ip:port> <code>
  3. Main screen → IP address & port → pnpm android:connect <that-ip:port>
  4. pnpm android:reverse && pnpm android:run

One line after pair (use && so reverse does not run if connect fails):
  pnpm android:connect 192.168.1.3:<port> && pnpm android:reverse && pnpm android:run

Optional in apps/mobile/.env:
  ANDROID_ADB_CONNECT=192.168.1.3:42519

USB: plug cable → adb devices → pnpm android

Already have the dev app? Skip install:
  pnpm start:clear
`);
process.exit(1);
