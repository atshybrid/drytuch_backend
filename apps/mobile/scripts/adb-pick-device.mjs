#!/usr/bin/env node
/**
 * Pick one online adb serial. Prefers explicit wireless IP:port over mDNS adb-tls entries.
 */
import { execSync } from 'node:child_process';

const IP_PORT = /^\d{1,3}(\.\d{1,3}){3}:\d+$/;

export function parseAdbDevices() {
  const out = execSync('adb devices', { encoding: 'utf8' });
  return out
    .split('\n')
    .slice(1)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [id, state, ...rest] = line.split(/\s+/);
      return { id, state, rest: rest.join(' ') };
    })
    .filter((r) => r.id);
}

export function listOnlineIds() {
  return parseAdbDevices().filter((r) => r.state === 'device').map((r) => r.id);
}

/** True if adb can run a shell command (catches "device" rows that are actually dead). */
export function deviceResponds(serial) {
  try {
    execSync(`adb -s ${serial} shell true`, {
      encoding: 'utf8',
      stdio: ['ignore', 'ignore', 'ignore'],
      timeout: 8000,
    });
    return true;
  } catch {
    return false;
  }
}

export function disconnectSerial(serial) {
  try {
    execSync(`adb disconnect ${serial}`, { stdio: 'ignore' });
  } catch {
    /* ok */
  }
}

/** Drop offline/unauthorized and IP:port entries that do not respond to shell. */
export function pruneUnresponsiveDevices() {
  disconnectStale();
  for (const id of listOnlineIds()) {
    if (!deviceResponds(id)) {
      console.warn(`→ Dropping unresponsive ${id} (stale wireless IP — use phone's new port or pnpm android:run with no IP)`);
      disconnectSerial(id);
    }
  }
}

export function listVerifiedOnlineIds() {
  pruneUnresponsiveDevices();
  return listOnlineIds().filter((id) => deviceResponds(id));
}

export function disconnectStale() {
  for (const row of parseAdbDevices()) {
    if (row.state === 'offline' || row.state === 'unauthorized') {
      console.warn(`→ Dropping ${row.id} (${row.state})`);
      try {
        execSync(`adb disconnect ${row.id}`, { stdio: 'ignore' });
      } catch {
        /* ok */
      }
    }
  }
}

/**
 * @returns {string} serial
 */
export function pickDeviceSerial() {
  pruneUnresponsiveDevices();

  const fromEnv = process.env.ANDROID_SERIAL?.trim();
  let online = listOnlineIds().filter((id) => deviceResponds(id));

  if (fromEnv) {
    if (!online.includes(fromEnv)) {
      if (listOnlineIds().includes(fromEnv) && !deviceResponds(fromEnv)) {
        disconnectSerial(fromEnv);
      }
      throw new Error(
        `ANDROID_SERIAL=${fromEnv} is not online. Connected: ${online.join(', ') || 'none'}`,
      );
    }
    return fromEnv;
  }

  if (online.length === 0) {
    throw new Error('NO_DEVICE');
  }

  if (online.length === 1) return online[0];

  const ipDevices = online.filter((id) => IP_PORT.test(id));
  const stableDevices = online.filter((id) => !IP_PORT.test(id));

  // Paired wireless (adb-tls mDNS) survives IP:port changes; prefer over flaky IP:port.
  if (stableDevices.length >= 1) {
    const picked = stableDevices[0];
    const ignored = online.filter((id) => id !== picked);
    console.log(`→ Multiple adb devices; using ${picked}`);
    if (ignored.length) console.log(`  (ignored: ${ignored.join(', ')})`);
    return picked;
  }

  if (ipDevices.length === 1) return ipDevices[0];

  if (ipDevices.length > 1) {
    throw new Error(`MULTIPLE_IP:${ipDevices.join(',')}:`);
  }

  throw new Error(`MULTIPLE:${online.join(',')}`);
}
