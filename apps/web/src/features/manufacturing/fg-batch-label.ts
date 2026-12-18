/** Display FG batch numbers (compact, legacy + long formats). */

function isCompact(batchNo: string) {
  return /^[A-Z][0-9][A-Z][0-9][A-Z][0-9][A-Z]$/i.test(batchNo.trim());
}

export function formatFgBatchNoDisplay(batchNo: string): string {
  const raw = batchNo.trim().split('#')[0]?.trim() ?? batchNo.trim();
  if (isCompact(raw)) return raw.toUpperCase();

  const legacy = /^FG-(\d{4})(\d{2})-(\d+)$/.exec(raw);
  if (legacy) {
    return `FG-${legacy[1]}-${legacy[2]}-${legacy[3].padStart(4, '0')}`;
  }
  const alphaModern = /^([A-Z0-9]+)-FG-([A-Z0-9]+)-(\d{8})-([A-Z])(\d{3})$/.exec(batchNo);
  if (alphaModern) {
    const d = alphaModern[3];
    return `${alphaModern[1]}-FG-${alphaModern[2]}-${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}-${alphaModern[4]}${alphaModern[5]}`;
  }
  const modern = /^([A-Z0-9]+)-FG-(\d{4})(\d{2})(\d{2})-(\d+)$/.exec(batchNo);
  if (modern) {
    return `${modern[1]}-FG-${modern[2]}-${modern[3]}-${modern[4]}-${modern[5].padStart(4, '0')}`;
  }
  const prodModern = /^([A-Z0-9]+)-FG-([A-Z0-9]+)-(\d{4})(\d{2})(\d{2})-(\d+)$/.exec(batchNo);
  if (prodModern) {
    return `${prodModern[1]}-FG-${prodModern[2]}-${prodModern[3]}-${prodModern[4]}-${prodModern[5]}-${prodModern[6].padStart(4, '0')}`;
  }
  return raw;
}
