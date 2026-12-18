/** Client-side fallback — keep in sync with API fleet-odometer-ocr.util.ts */
export function extractOdometerCandidatesFromText(raw: string, lastKnownKm?: number): number[] {
  if (!raw?.trim()) return [];
  const cleaned = raw
    .replace(/\u00a0/g, ' ')
    .replace(/[oO]/g, '0')
    .replace(/[lI|]/g, '1');
  const found = new Set<number>();
  for (const g of cleaned.match(/\d{1,3}(?:[,\s]\d{3})+/g) ?? []) {
    const n = Number(g.replace(/[,\s]/g, ''));
    if (n >= 10 && n <= 9_999_999) found.add(n);
  }
  for (const p of cleaned.match(/\d{3,7}/g) ?? []) {
    const n = Number(p);
    if (n >= 10 && n <= 9_999_999) {
      found.add(n);
      if (n >= 100_000 && n <= 999_999) {
        const main = Math.floor(n / 10);
        if (main >= 1000 && main <= 999_999) found.add(main);
      }
    }
  }
  for (const m of cleaned.match(/(\d{4,6})\s*[.,]?\s*(\d)\b/g) ?? []) {
    const parts = m.match(/(\d{4,6})/);
    if (parts) {
      const n = Number(parts[1]);
      if (n >= 1000 && n <= 9_999_999) found.add(n);
    }
  }
  let list = [...found];
  const anchor = lastKnownKm != null && lastKnownKm > 0 ? lastKnownKm : null;
  if (anchor != null) {
    const near = list.filter((n) => n >= anchor - 500 && n <= anchor + 120_000);
    if (near.length) list = near;
  }
  list.sort((a, b) => {
    if (anchor != null) {
      const da = Math.abs(a - anchor);
      const db = Math.abs(b - anchor);
      if (da !== db) return da - db;
    }
    return b - a;
  });
  return list.slice(0, 12);
}
