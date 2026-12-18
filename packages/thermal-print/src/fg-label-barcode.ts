export type FgLabelBarcodeBatch = {
  kind: 'batch';
  productionBatchId: string;
};

export type FgLabelBarcodeVariant = {
  kind: 'variant';
  variantId: string;
  batchNo: string;
};

/** Short code for 50 mm labels when only batch no is known (no production batch id). */
export type FgLabelBarcodeBatchNo = {
  kind: 'batchNo';
  batchNo: string;
};

export type FgLabelBarcodeParsed = FgLabelBarcodeBatch | FgLabelBarcodeVariant | FgLabelBarcodeBatchNo;

export type FgLabelBarcodeFields = {
  batchNo: string;
  variantId?: string;
  productionBatchId?: string | null;
};

function sanitizeBarcodePart(value: string): string {
  return value.trim().replace(/:/g, '-').slice(0, 40);
}

/** CODE128 payload — scan at sale picks item + batch. */
export function buildFgLabelBarcode(data: FgLabelBarcodeFields): string {
  const batchId = data.productionBatchId?.trim();
  if (batchId) return `GFL1:${batchId}`;

  const batchNo = sanitizeBarcodePart(data.batchNo);
  if (batchNo) return `GFL2B:${batchNo}`;

  return '';
}

export function parseFgLabelBarcode(raw: string): FgLabelBarcodeParsed | null {
  const s = raw.trim();
  if (s.startsWith('GFL1:')) {
    const productionBatchId = s.slice(5).trim();
    if (!productionBatchId) return null;
    return { kind: 'batch', productionBatchId };
  }
  if (s.startsWith('GFL2B:')) {
    const batchNo = s.slice(6).trim();
    if (!batchNo) return null;
    return { kind: 'batchNo', batchNo };
  }
  if (s.startsWith('GFL2:')) {
    const rest = s.slice(5);
    const sep = rest.indexOf(':');
    if (sep <= 0) return null;
    const variantId = rest.slice(0, sep).trim();
    const batchNo = rest.slice(sep + 1).trim();
    if (!variantId || !batchNo) return null;
    return { kind: 'variant', variantId, batchNo };
  }
  return null;
}

export function isFgLabelBarcode(raw: string): boolean {
  return parseFgLabelBarcode(raw) != null;
}
