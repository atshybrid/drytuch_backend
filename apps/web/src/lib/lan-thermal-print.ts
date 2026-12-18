import {
  MANUFACTURING_UI_HOST,
  PLATFORM_API_HOST,
  getApiUrl,
  hasTenantCustomDomain,
} from '@/lib/api/config';

/** Small agent on the counter PC — forwards ESC/POS to WiFi printer :9100 (browsers cannot open raw TCP). */
export const LAN_PRINT_BRIDGE_BASE =
  typeof process !== 'undefined' && process.env.NEXT_PUBLIC_LAN_PRINT_BRIDGE_URL
    ? process.env.NEXT_PUBLIC_LAN_PRINT_BRIDGE_URL.replace(/\/$/, '')
    : 'http://127.0.0.1:9277';

export function parseLanPrinterUrl(raw?: string | null): { host: string; port: number } | null {
  if (!raw?.trim()) return null;
  let s = raw.trim().replace(/^tcp:\/\//i, '').replace(/^https?:\/\//i, '');
  if (s.includes('/')) s = s.split('/')[0];
  const [host, portStr] = s.split(':');
  if (!host) return null;
  const port = portStr ? Number(portStr) : 9100;
  if (!Number.isFinite(port) || port <= 0) return null;
  return { host, port };
}

export function isPrivateLanHost(host: string): boolean {
  const h = host.toLowerCase();
  if (h === 'localhost' || h === '127.0.0.1') return true;
  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
  return false;
}

/** True when Nest runs on Gumasta cloud, not on the same LAN as a shop printer. */
export function apiRunsOnRemoteHost(): boolean {
  if (typeof window === 'undefined') return true;
  let host: string;
  try {
    host = new URL(getApiUrl()).hostname.toLowerCase();
  } catch {
    return true;
  }
  if (host === 'localhost' || host === '127.0.0.1') return false;
  if (host === MANUFACTURING_UI_HOST || host === PLATFORM_API_HOST) return true;
  if (hasTenantCustomDomain(host)) return true;
  if (host.endsWith('.gumasta.amoghnya.in')) return true;
  return host !== window.location.hostname.toLowerCase();
}

/** Cloud API cannot open TCP to 192.168.x — print must go via local bridge on this PC. */
export function shouldUseLanPrintBridge(printerUrl: string): boolean {
  const parsed = parseLanPrinterUrl(printerUrl);
  if (!parsed) return false;
  if (!isPrivateLanHost(parsed.host)) return false;
  return apiRunsOnRemoteHost();
}

export function lanPrintBridgeInstallHint(): string {
  return `On this counter laptop (same WiFi as printer), run: node scripts/gumasta-lan-print-bridge.mjs — then test again.`;
}

export async function pingLanPrintBridge(): Promise<boolean> {
  try {
    const res = await fetch(`${LAN_PRINT_BRIDGE_BASE}/health`, {
      method: 'GET',
      signal: AbortSignal.timeout(1200),
    });
    if (!res.ok) return false;
    const j = (await res.json()) as { ok?: boolean };
    return Boolean(j.ok);
  } catch {
    return false;
  }
}

export async function sendEscPosViaLanBridge(
  printerUrl: string,
  data: Uint8Array,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const parsed = parseLanPrinterUrl(printerUrl);
  if (!parsed) return { ok: false, error: 'Invalid printer address' };

  let binary = '';
  for (let i = 0; i < data.length; i++) binary += String.fromCharCode(data[i]);
  const dataBase64 = btoa(binary);

  try {
    const res = await fetch(`${LAN_PRINT_BRIDGE_BASE}/v1/raw`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ printerUrl, dataBase64 }),
      signal: AbortSignal.timeout(15000),
    });
    const j = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    if (res.ok && j.ok) return { ok: true };
    const err = j.error ?? (res.ok ? 'Print failed' : `Bridge error (${res.status})`);
    return { ok: false, error: err };
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Bridge unreachable';
    if (/fetch|failed|network|refused/i.test(msg)) {
      return {
        ok: false,
        error: `LAN print helper not running on this PC. ${lanPrintBridgeInstallHint()}`,
      };
    }
    return { ok: false, error: msg };
  }
}

/** Minimal ESC/POS test slip (counter / kitchen printer test from browser). */
export function buildEscPosTestSlip(title: string): Uint8Array {
  const ESC = 0x1b;
  const GS = 0x1d;
  const lines = ['Gumasta', 'Printer test OK', title, new Date().toLocaleString()];
  const chunks: number[] = [ESC, 0x40];
  for (const line of lines) {
    chunks.push(ESC, 0x61, 1);
    const safe = line.replace(/[^\x20-\x7E]/g, '').slice(0, 32);
    for (const ch of safe) chunks.push(ch.charCodeAt(0));
    chunks.push(0x0a);
    chunks.push(ESC, 0x61, 0);
  }
  chunks.push(ESC, 0x64, 3, GS, 0x56, 0x00);
  return Uint8Array.from(chunks);
}
