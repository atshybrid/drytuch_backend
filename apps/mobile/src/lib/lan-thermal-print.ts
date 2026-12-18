import { API_BASE_URL, API_HOST, isPlatformProductionHost } from '../config';

const BRIDGE_KEY = 'mfg-lan-print-bridge-url';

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

/** True when the app talks to Gumasta cloud API (cannot open TCP to shop printer). */
export function apiRunsOnRemoteHost(): boolean {
  const host = API_HOST.toLowerCase();
  if (host === 'localhost' || host === '127.0.0.1') return false;
  if (isPlatformProductionHost(host)) return true;
  try {
    const apiHost = new URL(API_BASE_URL).hostname.toLowerCase();
    return isPlatformProductionHost(apiHost);
  } catch {
    return true;
  }
}

export function shouldUseLanPrintBridge(printerUrl: string): boolean {
  const parsed = parseLanPrinterUrl(printerUrl);
  if (!parsed) return false;
  if (!isPrivateLanHost(parsed.host)) return false;
  return apiRunsOnRemoteHost();
}

export function defaultLanPrintBridgeBase(): string {
  return process.env.EXPO_PUBLIC_LAN_PRINT_BRIDGE_URL?.replace(/\/$/, '') ?? 'http://127.0.0.1:9277';
}

export async function pingLanPrintBridge(baseUrl: string): Promise<boolean> {
  const base = baseUrl.replace(/\/$/, '');
  try {
    const res = await fetch(`${base}/health`, { method: 'GET' });
    if (!res.ok) return false;
    const j = (await res.json()) as { ok?: boolean };
    return Boolean(j.ok);
  } catch {
    return false;
  }
}

function bytesToBase64(data: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < data.length; i++) binary += String.fromCharCode(data[i]);
  return globalThis.btoa(binary);
}

export async function sendEscPosViaLanBridge(
  bridgeBaseUrl: string,
  printerUrl: string,
  data: Uint8Array,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const parsed = parseLanPrinterUrl(printerUrl);
  if (!parsed) return { ok: false, error: 'Invalid printer address' };
  const base = bridgeBaseUrl.replace(/\/$/, '');
  try {
    const res = await fetch(`${base}/v1/raw`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ printerUrl, dataBase64: bytesToBase64(data) }),
    });
    const j = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    if (res.ok && j.ok) return { ok: true };
    return { ok: false, error: j.error ?? `Bridge error (${res.status})` };
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Bridge unreachable';
    return {
      ok: false,
      error: `${msg}. Run gumasta-lan-print-bridge on a PC on the same WiFi as the printer.`,
    };
  }
}

export { BRIDGE_KEY };
