import {
  buildCompactFgBatchCode,
  fgProductAlphaFromProduct,
  formatFgBatchNoDisplay,
  isCompactFgBatchNo,
} from './manufacturing-fg-batch-no.util';

describe('compact FG batch', () => {
  it('matches letter-digit pattern like A4H4N3A', () => {
    const code = buildCompactFgBatchCode('tenant|COFOODS|ROSE|2026-10-22|1');
    expect(code).toMatch(/^[A-Z][0-9][A-Z][0-9][A-Z][0-9][A-Z]$/);
    expect(isCompactFgBatchNo(code)).toBe(true);
  });

  it('varies by product alpha', () => {
    const a = buildCompactFgBatchCode('t|CF|ROSE|2026-10-22|0');
    const b = buildCompactFgBatchCode('t|CF|WILD|2026-10-22|0');
    expect(a).not.toBe(b);
  });

  it('extracts product alpha from SKU code', () => {
    expect(fgProductAlphaFromProduct({ code: 'FG-BGO-ROSE-HONEY' })).toBe('ROSE');
  });

  it('displays compact batch as-is', () => {
    expect(formatFgBatchNoDisplay('A4H4N3A')).toBe('A4H4N3A');
  });
});
