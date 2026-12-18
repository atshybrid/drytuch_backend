export function buildCafeTokenSlipHtml(data: {
  cafeName: string;
  billNo: string;
  tokenNo?: string | null;
  customerName?: string | null;
  tableNo?: string | null;
  payMethod: string;
  lines: Array<{ name: string; qty: number }>;
  total: number;
  createdAt: string;
  slipLabel?: string;
}) {
  const rows = data.lines.map((l) => `<tr><td>${l.qty}× ${l.name}</td></tr>`).join('');
  const who = data.customerName || (data.tableNo ? `Table ${data.tableNo}` : 'Walk-in');

  return `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>${data.billNo}</title>
<style>
  @page { size: 58mm auto; margin: 3mm; }
  body { font-family: monospace; font-size: 11px; margin: 0; text-align: center; }
  .token { font-size: 28px; font-weight: bold; margin: 8px 0; letter-spacing: 1px; }
  .name { font-size: 12px; margin-bottom: 6px; }
  table { width: 100%; text-align: left; font-size: 10px; margin-top: 6px; }
  td { padding: 2px 0; border-bottom: 1px dotted #ccc; }
  .total { font-size: 13px; font-weight: bold; margin-top: 8px; }
</style></head><body>
  <div style="font-size:12px;font-weight:bold">${data.cafeName}</div>
  <div class="token">${data.tokenNo ?? '—'}</div>
  <div class="name">${who}</div>
  <div style="font-size:9px;color:#555">${data.billNo} · ${data.createdAt.slice(11, 16)} · ${data.payMethod}</div>
  <table>${rows}</table>
  <div class="total">₹${data.total.toFixed(2)}</div>
  <div style="margin-top:8px;font-size:9px">${data.slipLabel ?? 'Thank you!'}</div>
</body></html>`;
}
