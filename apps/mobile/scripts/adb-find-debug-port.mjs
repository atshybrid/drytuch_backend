#!/usr/bin/env node
/**
 * Find active wireless adb debug port on phone (after pairing).
 * Usage: pnpm android:find-port 192.168.1.3
 */
import { execSync, spawnSync } from 'node:child_process';

const host = process.argv[2]?.trim() || '192.168.1.3';
const skip = new Set(
  (process.env.ADB_SKIP_PORTS || '37581,41303,37221,41167')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
);

const start = Number(process.env.ADB_SCAN_FROM || 37000);
const end = Number(process.env.ADB_SCAN_TO || 45000);

function portOpen(port) {
  try {
    execSync(`nc -z -w 1 ${host} ${port}`, { stdio: 'ignore', timeout: 2000 });
    return true;
  } catch {
    return false;
  }
}

console.log(`→ Quick scan ${host}:${start}-${end} (pair ports skipped)…`);
console.log('  Phone: Wireless debugging ON, same Wi‑Fi.\n');

const open = [];
for (let port = start; port <= end; port++) {
  if (skip.has(String(port))) continue;
  if (portOpen(port)) open.push(port);
}

if (!open.length) {
  console.error(`✗ No TCP ports open in range (adb debug not listening).`);
  console.error('  On phone: Wireless debugging → copy "IP address & port" from MAIN screen.');
  console.error('  Then: pnpm android:connect 192.168.1.3:<that-port> && pnpm android:reverse && pnpm android:attach');
  process.exit(1);
}

console.log(`→ Open ports: ${open.slice(0, 12).join(', ')}${open.length > 12 ? '…' : ''}`);
console.log('→ Trying adb connect on open ports…\n');

for (const port of open) {
  const r = spawnSync('adb', ['connect', `${host}:${port}`], { encoding: 'utf8' });
  const out = `${r.stdout ?? ''}${r.stderr ?? ''}`.trim();
  if (/connected to/i.test(out)) {
    console.log(`✓ Use: ${host}:${port}`);
    console.log(`  ${out}\n`);
    console.log(`pnpm android:connect ${host}:${port} && pnpm android:reverse && pnpm android:attach\n`);
    process.exit(0);
  }
}

console.error('✗ Open ports found but adb connect failed — toggle Wireless debugging OFF/ON and retry.');
process.exit(1);
