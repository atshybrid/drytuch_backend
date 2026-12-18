#!/usr/bin/env node
/**
 * Start Nest API on :3000, or exit cleanly if Gumasta API is already healthy.
 * Avoids confusing EADDRINUSE when a previous `pnpm dev:api` is still running.
 */
import { execSync, spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const healthUrl = 'http://127.0.0.1:3000/api/v1/health/live';

function gumastaApiHealthy() {
  try {
    const out = execSync(`curl -s -m 2 "${healthUrl}"`, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
    return out.includes('"status":"ok"') || out.includes('"success":true');
  } catch {
    return false;
  }
}

function portHolderPid() {
  try {
    const pids = execSync('lsof -ti:3000 -sTCP:LISTEN 2>/dev/null', { encoding: 'utf8' }).trim();
    return pids.split('\n').filter(Boolean)[0] || null;
  } catch {
    return null;
  }
}

/** Letter routes were added after some long-running dev sessions — 401/403 means registered; 404 means stale build. */
function letterRoutesRegistered() {
  try {
    const code = execSync(
      `curl -s -o /dev/null -w "%{http_code}" -m 2 "http://127.0.0.1:3000/api/v1/manufacturing/hrm/employees/00000000-0000-0000-0000-000000000001/letters/offer"`,
      { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] },
    ).trim();
    return code === '401' || code === '403';
  } catch {
    return false;
  }
}

if (gumastaApiHealthy()) {
  if (!letterRoutesRegistered()) {
    const pid = portHolderPid();
    if (pid) {
      console.log(`→ Restarting stale API on :3000 (pid ${pid}) — letter routes were missing.\n`);
      try {
        execSync(`kill -9 ${pid}`);
      } catch {
        // ignore
      }
    } else {
      console.error(`
✗ Gumasta API health OK but letter routes return 404.

  Restart API after pulling HR letter changes:
    lsof -ti:3000 | xargs kill -9
    pnpm dev:api
`);
      process.exit(1);
    }
  } else {
    const pid = portHolderPid();
    console.log(`
✓ Gumasta API is already running on http://127.0.0.1:3000${pid ? ` (pid ${pid})` : ''}.

  You do NOT need another terminal — mobile/web use this instance.
  Wireless phone: pnpm android:reverse  (Metro + API) or EXPO_PUBLIC_API_USE_LAN=true

  To restart API (after code/env change):
    lsof -ti:3000 | xargs kill -9
    pnpm dev:api
`);
    process.exit(0);
  }
}

const blockingPid = portHolderPid();
if (blockingPid) {
  console.error(`
✗ Port 3000 is in use (pid ${blockingPid}) but Gumasta health check failed.

  Free the port, then retry:
    lsof -ti:3000 | xargs kill -9
    pnpm dev:api
`);
  process.exit(1);
}

const uploadDir = join(repoRoot, 'apps', 'api', 'uploads');

console.log('→ Starting @gumasta/api on :3000 …\n');
const child = spawn('pnpm', ['--filter', '@gumasta/api', 'exec', 'nest', 'start', '--watch'], {
  cwd: repoRoot,
  stdio: 'inherit',
  env: {
    ...process.env,
    WORKSPACE_UPLOAD_DIR: process.env.WORKSPACE_UPLOAD_DIR || uploadDir,
    STORE_UPLOAD_DIR: process.env.STORE_UPLOAD_DIR || uploadDir,
  },
});

child.on('exit', (code) => process.exit(code ?? 1));
