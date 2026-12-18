#!/usr/bin/env node
/**
 * Local manufacturing mobile dev: verify DB + API + Metro, then adb reverse + attach.
 *
 * Prereqs: Postgres on DATABASE_URL, phone paired (wireless or USB).
 *
 * Usage (repo root):
 *   node scripts/dev-mobile-local.mjs
 *   node scripts/dev-mobile-local.mjs 192.168.1.3:42519
 */
import { execSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const mobileRoot = join(root, 'apps', 'mobile');

function sh(cmd, opts = {}) {
  return execSync(cmd, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], ...opts }).trim();
}

function ok(msg) {
  console.log(`✓ ${msg}`);
}

function fail(msg) {
  console.error(`✗ ${msg}`);
  process.exit(1);
}

function apiUp() {
  try {
    const code = sh('curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:3000/api/v1/health/live');
    return code === '200';
  } catch {
    return false;
  }
}

function metroUp() {
  try {
    const out = sh('curl -s http://127.0.0.1:8081/status');
    return out.includes('running') || out.includes('packager-status');
  } catch {
    return false;
  }
}

function loadConnectArg() {
  const cli = process.argv.find((a) => /^\d{1,3}(\.\d{1,3}){3}:\d+$/.test(a));
  if (cli) return cli;
  const envPath = join(mobileRoot, '.env');
  if (!existsSync(envPath)) return '';
  const raw = readFileSync(envPath, 'utf8');
  const m = raw.match(/^ANDROID_ADB_CONNECT=(.+)$/m);
  return m ? m[1].trim().replace(/^["']|["']$/g, '') : '';
}

console.log('══ Gumasta local mobile dev ══\n');

let dbUrl = '';
try {
  const env = readFileSync(join(root, '.env'), 'utf8');
  const m = env.match(/^DATABASE_URL=(.+)$/m);
  dbUrl = m?.[1]?.trim() ?? '';
} catch {
  /* ok */
}
if (!dbUrl) fail('No DATABASE_URL in root .env');
const dbHost = dbUrl.match(/@([^/]+)\//)?.[1] ?? 'localhost';
ok(`Database target: ${dbHost}`);

if (!apiUp()) {
  console.log('→ Starting API (pnpm dev:api) in background…');
  spawnSync('pnpm', ['dev:api'], {
    cwd: root,
    detached: true,
    stdio: 'ignore',
    env: process.env,
  });
  for (let i = 0; i < 30; i++) {
    if (apiUp()) break;
    execSync('sleep 1');
  }
}
apiUp() ? ok('API http://127.0.0.1:3000') : fail('API not healthy — run: pnpm dev:api');

if (!metroUp()) {
  fail('Metro not on :8081 — run in another terminal: pnpm metro');
}
ok('Metro http://127.0.0.1:8081');

const connectArg = loadConnectArg();
const connectScript = join(mobileRoot, 'scripts', 'adb-doctor.mjs');
const connectArgs = connectArg ? ['node', connectScript, connectArg] : ['node', connectScript];
const connect = spawnSync(connectArgs[0], connectArgs.slice(1), { cwd: mobileRoot, stdio: 'inherit' });
if (connect.status !== 0) {
  console.error(`
Phone not connected. After API + Metro are up:

  Wireless: pair once, then connect (use &&):
    pnpm android:pair <pair-ip:port> <code>
    pnpm android:connect 192.168.1.3:<debug-port> && pnpm android:reverse && pnpm android:attach

  USB: plug cable → pnpm android:reverse && pnpm android:attach
`);
  process.exit(1);
}

spawnSync('pnpm', ['android:reverse'], { cwd: root, stdio: 'inherit' });
const attach = spawnSync('pnpm', ['android:attach'], { cwd: root, stdio: 'inherit' });
process.exit(attach.status ?? 0);
