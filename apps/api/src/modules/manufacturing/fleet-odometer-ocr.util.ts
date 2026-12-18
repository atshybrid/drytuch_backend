/** Extract likely odometer km values from OCR text (multiple candidates for user pick). */
export function extractOdometerCandidates(raw: string, lastKnownKm?: number): number[] {
  if (!raw?.trim()) return [];

  const cleaned = raw
    .replace(/\u00a0/g, ' ')
    .replace(/[oO]/g, '0')
    .replace(/[lI|]/g, '1');

  const found = new Set<number>();

  const grouped = cleaned.match(/\d{1,3}(?:[,\s]\d{3})+/g) ?? [];
  for (const g of grouped) {
    const n = Number(g.replace(/[,\s]/g, ''));
    if (n >= 10 && n <= 9_999_999) found.add(n);
  }

  const plain = cleaned.match(/\d{3,7}/g) ?? [];
  for (const p of plain) {
    const n = Number(p);
    if (n >= 10 && n <= 9_999_999) {
      found.add(n);
      // OCR merges main digits + rolling tenth: 288507 → also 28850
      if (n >= 100_000 && n <= 999_999) {
        const main = Math.floor(n / 10);
        if (main >= 1000 && main <= 999_999) found.add(main);
      }
    }
  }

  // Mechanical odometer: "68555 9" or "68555.9" → treat as 68555 (ignore rolling tenth digit)
  const roller = cleaned.match(/(\d{4,6})\s*[.,]?\s*(\d)\b/g);
  if (roller) {
    for (const m of roller) {
      const parts = m.match(/(\d{4,6})/);
      if (parts) {
        const n = Number(parts[1]);
        if (n >= 1000 && n <= 9_999_999) found.add(n);
      }
    }
  }

  const loose = cleaned.replace(/[^\d]/g, ' ');
  for (const chunk of loose.split(/\s+/)) {
    if (chunk.length >= 3 && chunk.length <= 7) {
      const n = Number(chunk);
      if (n >= 10 && n <= 9_999_999) found.add(n);
    }
  }

  let list = [...found];
  const kmLike = list.filter((n) => n >= 1000);
  if (kmLike.length) list = kmLike;
  else list = list.filter((n) => n >= 100);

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

export function parseOdometerKmFromOcrText(
  raw: string,
  lastKnownKm?: number,
): { km: number | null; confidence: number; candidates: number[] } {
  const candidates = extractOdometerCandidates(raw, lastKnownKm);
  if (!candidates.length) return { km: null, confidence: 0, candidates: [] };

  const km = candidates[0];
  const confidence = Math.min(0.95, 0.5 + Math.min(candidates.length, 4) * 0.1);
  return { km, confidence, candidates };
}
