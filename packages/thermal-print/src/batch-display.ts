/** FG batch on invoice / receipt — not tank trace TL- lots. */

export function isTankTraceLot(code: string): boolean {
  return /^TL-/i.test(code.trim());
}

export function resolveDisplayBatchNo(
  batchNo?: string | null,
  lotNo?: string | null,
): string {
  const batch = (batchNo ?? '').trim();
  const lot = (lotNo ?? '').trim();
  if (batch && !isTankTraceLot(batch)) return batch;
  if (lot && !isTankTraceLot(lot)) return lot;
  return batch || lot;
}

/** Thermal invoice — FG batch only (never tank TL- trace lot). */
export function resolveInvoiceBatchNo(
  batchNo?: string | null,
  lotNo?: string | null,
): string | undefined {
  const batch = (batchNo ?? '').trim();
  if (batch && !isTankTraceLot(batch)) return batch;
  const lot = (lotNo ?? '').trim();
  if (lot && !isTankTraceLot(lot)) return lot;
  return undefined;
}
