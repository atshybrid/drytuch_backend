export function rowsToCsv(headers: string[], rows: (string | number)[][]): string {
  const escCell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  return [headers.map(escCell).join(','), ...rows.map((r) => r.map(escCell).join(','))].join('\n');
}

export function downloadCsv(csv: string, filename: string) {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function writePrintDocument(w: Window, title: string, bodyHtml: string, autoPrint: boolean) {
  w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"/><title>${title}</title>
    <style>
      body { font-family: system-ui, sans-serif; padding: 24px; color: #1c1917; }
      h1 { font-size: 20px; margin: 0 0 8px; }
      .meta { color: #57534e; font-size: 13px; margin-bottom: 16px; }
      .pdf-hint { background: #ecfdf5; border: 1px solid #a7f3d0; padding: 8px 12px; border-radius: 8px; font-size: 12px; margin-bottom: 16px; }
      table { width: 100%; border-collapse: collapse; font-size: 12px; }
      th, td { border: 1px solid #e7e5e4; padding: 6px 8px; text-align: left; }
      th { background: #ecfdf5; }
      .num { text-align: right; }
      .num.in { color: #047857; }
      .num.out { color: #b91c1c; }
      .num.muted { color: #78716c; font-size: 11px; }
      tr.opening td { background: #f5f5f4; }
      @media print { .pdf-hint { display: none; } body { padding: 12px; } }
    </style>
  </head><body>${bodyHtml}</body></html>`);
  w.document.close();
  w.focus();
  if (autoPrint) w.print();
}

export function openPrintReport(title: string, bodyHtml: string): boolean {
  const w = window.open('', '_blank');
  if (!w) return false;
  writePrintDocument(w, title, bodyHtml, true);
  return true;
}

/** Opens print preview — choose "Save as PDF" in the dialog. */
export function openPdfReport(title: string, bodyHtml: string): boolean {
  const w = window.open('', '_blank');
  if (!w) return false;
  const hint = `<p class="pdf-hint">Use <strong>Print → Save as PDF</strong> (or Export as PDF) to download this report.</p>`;
  writePrintDocument(w, title, hint + bodyHtml, true);
  return true;
}
