/** Extract gate pass token from raw QR scan (hex token or app URL). */
export function normalizeGateQrToken(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';

  const hexOnly = trimmed.replace(/\s/g, '');
  if (/^[a-f0-9]{48}$/i.test(hexOnly)) return hexOnly.toLowerCase();

  try {
    const url = trimmed.startsWith('http') || trimmed.startsWith('/')
      ? new URL(trimmed, 'https://gate.local')
      : null;
    if (url) {
      const fromQuery = url.searchParams.get('token') || url.searchParams.get('t');
      if (fromQuery?.trim()) return fromQuery.trim().toLowerCase();
      const last = url.pathname.split('/').filter(Boolean).pop();
      if (last && /^[a-f0-9]{48}$/i.test(last)) return last.toLowerCase();
    }
  } catch {
    // not a URL — fall through
  }

  return hexOnly.toLowerCase();
}

export function buildGateScanUrl(webBaseUrl: string, qrToken: string): string {
  const base = webBaseUrl.replace(/\/$/, '');
  return `${base}/manufacturing/gate?token=${encodeURIComponent(qrToken)}`;
}
