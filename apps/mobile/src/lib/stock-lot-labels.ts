/** User-facing batch traceability labels (branch counter stock + sales). */

/** Sealed tank trace lot (TL-…) — not the FG batch number shown at counter. */
export function isTankTraceLot(code: string): boolean {
  return /^TL-/i.test(code.trim());
}

/** FG batch code for display (counter / sales / stock). Prefers production batchNo over tank TL. */
export function resolveLotCode(
  batchNo?: string | null,
  lotNo?: string | null,
): string {
  const batch = (batchNo ?? '').trim();
  const lot = (lotNo ?? '').trim();
  if (batch && !isTankTraceLot(batch)) return batch;
  if (lot && !isTankTraceLot(lot)) return lot;
  return '';
}

/** Stock list / picker title — e.g. "Batch A4H4N3A". */
export function formatLotNumberTitle(
  batchNo?: string | null,
  lotNo?: string | null,
): string {
  const code = resolveLotCode(batchNo, lotNo);
  return code ? `Batch ${code}` : 'Batch —';
}

/** Alias for clearer imports at call sites. */
export const formatBatchNumberTitle = formatLotNumberTitle;

/** Subtitle with expiry — e.g. "Batch A4H4N3A · Exp … · 4 pcs". */
export function formatLotExpirySubtitle(
  batchOrLotNo?: string | null,
  expiryDate?: string | null,
  qty?: number,
) {
  const batch = batchOrLotNo?.trim();
  let exp = '—';
  if (expiryDate) {
    const d = new Date(String(expiryDate).slice(0, 10));
    exp = Number.isNaN(d.getTime())
      ? String(expiryDate).slice(0, 10)
      : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }
  if (batch) {
    const qtyPart = qty != null && qty > 0 ? ` · ${qty} pcs` : '';
    return `Batch ${batch} · Exp ${exp}${qtyPart}`;
  }
  if (expiryDate) return `Exp ${exp}`;
  return '';
}

/** Cart / review one-liner prefix. */
export function formatLotNumberPrefix(batchOrLotNo?: string | null): string {
  const batch = batchOrLotNo?.trim();
  return batch ? `Batch ${batch} · ` : '';
}

export const formatBatchNumberPrefix = formatLotNumberPrefix;
