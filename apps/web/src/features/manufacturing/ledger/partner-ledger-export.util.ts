/** Open detailed partner ledger statement HTML in a new window for Print / Save as PDF. */
export function openPartnerLedgerStatementPdf(html: string, title = 'Partner Ledger'): boolean {
  const w = window.open('', '_blank');
  if (!w) return false;
  w.document.write(html);
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 300);
  return true;
}
