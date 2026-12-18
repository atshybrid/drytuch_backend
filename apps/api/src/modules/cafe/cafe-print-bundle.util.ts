/** Combine multiple thermal slips into one print job with page breaks (auto-cut). */
export function buildCafePrintBundleHtml(slips: string[]) {
  const bodies = slips
    .map((s) => {
      const m = s.match(/<body[^>]*>([\s\S]*)<\/body>/i);
      return (m ? m[1] : s).replace(/<script[\s\S]*?<\/script>/gi, '').trim();
    })
    .filter(Boolean);

  if (!bodies.length) return '';

  return `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>Print</title>
<style>
  @page { size: 58mm auto; margin: 3mm; }
  body { font-family: monospace; margin: 0; }
  .slip { page-break-after: always; padding-bottom: 4mm; }
  .slip:last-child { page-break-after: auto; }
  .cut-hint {
    text-align: center;
    font-size: 8px;
    letter-spacing: 1px;
    border-top: 2px dashed #000;
    margin-top: 8px;
    padding-top: 4px;
    color: #333;
  }
</style></head><body>
${bodies
  .map(
    (b, i) =>
      `<div class="slip">${b}${i < bodies.length - 1 ? '<div class="cut-hint">— CUT HERE —</div>' : ''}</div>`,
  )
  .join('\n')}
</body></html>`;
}
