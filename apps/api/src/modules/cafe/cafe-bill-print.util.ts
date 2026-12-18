export function buildCafeBillPrintHtml(data: {
  cafeName: string;
  billNo: string;
  tokenNo?: string | null;
  tableNo?: string | null;
  payMethod: string;
  lines: Array<{ name: string; qty: number; total: number }>;
  subtotal: number;
  taxAmount: number;
  total: number;
  createdAt: string;
}) {
  const rows = data.lines
    .map((l) => `<tr><td>${l.qty}× ${l.name}</td><td align="right">₹${l.total.toFixed(2)}</td></tr>`)
    .join('');
  const label = data.tokenNo ? `Token ${data.tokenNo}` : data.tableNo ? `Table ${data.tableNo}` : '';

  return `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>${data.billNo}</title>
<style>
  @page { size: 80mm auto; margin: 4mm; }
  body { font-family: monospace; font-size: 12px; margin: 0; }
  h1 { font-size: 14px; margin: 0 0 4px; text-align: center; }
  table { width: 100%; border-collapse: collapse; }
  td { padding: 2px 0; }
  .total { font-weight: bold; font-size: 14px; border-top: 1px dashed #000; padding-top: 4px; }
</style></head><body>
  <h1>${data.cafeName}</h1>
  <p style="text-align:center;margin:0 0 8px">${data.billNo}${label ? ' · ' + label : ''}<br/>${data.payMethod} · ${data.createdAt.slice(11, 16)}</p>
  <table>${rows}</table>
  <p class="total" style="text-align:right">Total: ₹${data.total.toFixed(2)}</p>
  <p style="text-align:center;margin-top:8px">Thank you!</p>
</body></html>`;
}
