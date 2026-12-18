#!/usr/bin/env node
import { execSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { androidAttachCommand, metroStartCommand } from './metro-hint.mjs';

const MOBILE_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

function metroUp() {
  try {
    const out = execSync('curl -s http://127.0.0.1:8081/status', {
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    return out.includes('packager-status') || out.trim() === 'running' || out.length > 0;
  } catch {
    return false;
  }
}

function sleep(ms) {
  execSync(`sleep ${Math.max(1, Math.ceil(ms / 1000))}`);
}

function autoStartMetro() {
  if (process.env.ANDROID_ATTACH_AUTO_METRO !== '1') return false;

  const logPath = path.join(MOBILE_DIR, '.metro-attach.log');
  console.log(`→ Metro not running; starting in background (log: apps/mobile/.metro-attach.log)…`);
  console.log(`  Or run in Terminal 1: ${metroStartCommand()}\n`);

  let logFd;
  try {
    logFd = fs.openSync(logPath, 'a');
  } catch {
    logFd = 'ignore';
  }

  const child = spawn('pnpm', ['start:clear'], {
    cwd: MOBILE_DIR,
    detached: true,
    stdio: ['ignore', logFd, logFd],
    env: process.env,
  });
  if (logFd !== 'ignore') fs.closeSync(logFd);
  child.unref();
  return true;
}

let up = metroUp();
const waitSec = Number(
  process.env.METRO_WAIT_SEC || (process.env.ANDROID_ATTACH_AUTO_METRO === '1' ? 120 : 60),
);

if (!up) {
  const started = autoStartMetro();
  if (!started) {
    console.log(
      `Waiting up to ${waitSec}s for Metro on :8081 (run: ${metroStartCommand()} in another terminal)…`,
    );
  } else {
    console.log(`Waiting up to ${waitSec}s for Metro on :8081…`);
  }
  for (let i = 0; i < waitSec && !up; i++) {
    sleep(1000);
    up = metroUp();
  }
}

if (!up) {
  console.error(`
✗ Metro is NOT running on port 8081.

  Terminal 1 (keep open — do NOT press "Stop server"):
    ${metroStartCommand()}

  Terminal 2 (after Metro is ready — from repo root Gumasta_Backend):
    pnpm android:connect <phone-ip:port>
    pnpm android:reverse
    ${androidAttachCommand()}

  If auto-start was used, check: apps/mobile/.metro-attach.log

`);
  process.exit(1);
}

console.log('✓ Metro is up on :8081');
console.log(
  '  "No apps connected" in Metro is normal until the app opens (do not press r before that).\n',
);
