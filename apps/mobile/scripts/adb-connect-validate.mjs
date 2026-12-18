/**
 * Validate wireless adb connect target and catch common typos.
 * @param {string} connectArg e.g. 192.168.1.3:42519
 * @returns {{ ok: true, normalized: string } | { ok: false, message: string, hint?: string }}
 */
export function validateAdbConnect(connectArg) {
  const raw = String(connectArg ?? '').trim();
  if (!raw) {
    return { ok: false, message: 'Missing IP:port. Example: pnpm android:connect 192.168.1.3:42519' };
  }
  if (raw.includes('<') || raw.includes('phone-ip')) {
    return {
      ok: false,
      message: 'Replace <phone-ip:port> with the real address from your phone.',
      hint: 'Wireless debugging → IP address & port (changes each session)',
    };
  }
  const m = raw.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3}):(\d{1,5})$/);
  if (!m) {
    return {
      ok: false,
      message: `Invalid format "${raw}" — use IP:port only (no http://).`,
      hint: 'Example: 192.168.1.3:42519',
    };
  }
  const octets = m.slice(1, 5).map(Number);
  const port = Number(m[5]);
  if (octets.some((n) => n > 255) || port < 1 || port > 65535) {
    return { ok: false, message: `Invalid IP or port in "${raw}".` };
  }
  const [a, b] = octets;
  const staleDebugPorts = ['37581'];
  if (staleDebugPorts.includes(String(port))) {
    return {
      ok: false,
      message: `Port ${port} already failed — do not reuse. On phone open Wireless debugging and copy a NEW "IP address & port".`,
      hint: 'Or run: pnpm android:find-port 192.168.1.3',
    };
  }
  if (port === 41303 || port === 37221) {
    return {
      ok: false,
      message: `Port ${port} is for pairing only — not for adb connect.`,
      hint: 'Use the port on the MAIN Wireless debugging screen (not the pair dialog).',
    };
  }
  if (a === 102 && b === 168) {
    const fixed = `192.168.${octets[2]}.${octets[3]}:${port}`;
    return {
      ok: false,
      message: `Likely typo: "${raw}" — home Wi‑Fi is usually 192.168.x.x, not 102.168.x.x`,
      hint: `Try: pnpm android:connect ${fixed}`,
    };
  }
  if (a === 10 || a === 172 || a === 192) {
    /* common private ranges */
  } else if (a !== 127) {
    return {
      ok: false,
      message: `"${raw}" does not look like a local Wi‑Fi IP.`,
      hint: 'Use the IP shown under Wireless debugging on the phone (often 192.168.x.x).',
    };
  }
  return { ok: true, normalized: raw };
}
