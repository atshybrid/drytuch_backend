/** Small slip handed to customer when order is placed (before payment). */
export function buildCafeCustomerWaitingTokenHtml(data: {
  cafeName: string;
  tokenNo: string;
  customerName?: string | null;
  tableNo?: string | null;
  createdAt: string;
}) {
  const who = data.customerName || (data.tableNo ? `Table ${data.tableNo}` : 'Walk-in');

  return `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>${data.tokenNo}</title>
<style>
  @page { size: 58mm auto; margin: 3mm; }
  body { font-family: monospace; font-size: 11px; margin: 0; text-align: center; }
  .token { font-size: 36px; font-weight: bold; margin: 10px 0; letter-spacing: 2px; }
  .label { font-size: 9px; letter-spacing: 1px; margin-top: 10px; color: #444; }
</style></head><body>
  <div style="font-size:12px;font-weight:bold">${data.cafeName}</div>
  <div class="token">${data.tokenNo}</div>
  <div style="font-size:13px;font-weight:bold">${who}</div>
  <div style="font-size:10px;color:#555;margin-top:4px">${data.createdAt.slice(11, 16)}</div>
  <div class="label">— CUSTOMER TOKEN —</div>
  <div style="font-size:10px;margin-top:6px">Please wait for your order</div>
</body></html>`;
}
