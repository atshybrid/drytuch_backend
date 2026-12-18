export function buildCafeKotPrintHtml(data: {
  cafeName: string;
  kotNo: string;
  tokenNo?: string | null;
  tableNo?: string | null;
  station: string;
  items: Array<{ name: string; qty: number; notes?: string }>;
  createdAt: string;
}) {
  const rows = data.items
    .map(
      (i) =>
        `<tr><td>${i.qty}×</td><td><strong>${i.name}</strong>${i.notes ? `<br/><small>${i.notes}</small>` : ''}</td></tr>`,
    )
    .join('');
  const label = data.tokenNo
    ? `Token ${data.tokenNo}`
    : data.tableNo
      ? `Table ${data.tableNo}`
      : 'Counter';

  return `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>KOT ${data.kotNo}</title>
<style>
  @page { size: 80mm auto; margin: 4mm; }
  body { font-family: monospace; font-size: 12px; margin: 0; }
  h1 { font-size: 14px; margin: 0 0 4px; }
  .meta { font-size: 11px; margin-bottom: 8px; }
  table { width: 100%; border-collapse: collapse; }
  td { padding: 3px 0; vertical-align: top; border-bottom: 1px dashed #ccc; }
  .station { font-weight: bold; text-transform: uppercase; }
</style></head><body>
  <h1>${data.cafeName}</h1>
  <div class="meta">KOT ${data.kotNo} · ${label}<br/>${data.createdAt.slice(11, 16)} · <span class="station">${data.station}</span></div>
  <table>${rows}</table>
</body></html>`;
}
