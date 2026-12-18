// THE layout engine. InvoiceData + options -> Op[]. Both the preview and the ESC/POS encoder consume this, so what you see is what prints.
// Printer limits: no rupee glyph and no Telugu in the printer's built-in code page. Text is ASCII only (Rs, transliterated names). Telugu / logo are printed as images.
import { InvoiceData, InvoiceOptions, Op } from './types';
import { calc, money } from './calc';

export const COLS = { 58: 32, 80: 48 } as const;
export const DOTS = { 58: 384, 80: 576 } as const;
export const ascii = (s: string) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[₹]/g, 'Rs ').replace(/[×]/g, 'x').replace(/[–—]/g, '-').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[^\x20-\x7e]/g, '?');
const pad = (s: string, n: number) => (s.length >= n ? s.slice(0, n) : s + ' '.repeat(n - s.length));
const lpad = (s: string, n: number) => (s.length >= n ? s.slice(-n) : ' '.repeat(n - s.length) + s);
/** left text and right text on one line, right aligned to the last column. */
export const two = (l: string, r: string, cols: number) => { const gap = cols - l.length - r.length; return gap >= 1 ? l + ' '.repeat(gap) + r : l.slice(0, Math.max(0, cols - r.length - 1)) + ' ' + r; };
export function wrap(s: string, cols: number): string[] {
  const out: string[] = []; let cur = '';
  for (const w of ascii(s).split(/\s+/).filter(Boolean)) {
    let word = w;
    while (word.length > cols) { if (cur) { out.push(cur); cur = ''; } out.push(word.slice(0, cols)); word = word.slice(cols); }
    if (!cur) cur = word; else if (cur.length + 1 + word.length <= cols) cur += ' ' + word; else { out.push(cur); cur = word; }
  }
  if (cur) out.push(cur); return out;
}
/** Wrap whole tokens (so "(500 g)" never splits). */
export function wrapTokens(tokens: string[], cols: number): string[] {
  const out: string[] = []; let cur = '';
  for (const raw of tokens) { const t = ascii(raw); if (!cur) cur = t; else if (cur.length + 1 + t.length <= cols) cur += ' ' + t; else { out.push(cur); cur = t; } }
  if (cur) out.push(cur); return out.flatMap(l => (l.length > cols ? wrap(l, cols) : [l]));
}
const itemTokens = (name: string, v?: string) => [...name.split(/\s+/).filter(Boolean), ...(v ? ['(' + v + ')'] : [])];
const qtyText = (q: number, u?: string) => String(q) + (u && u !== 'pcs' ? u : '');

/** Digits of the invoice number, left-padded to even length so Code128-C (half the width) can be used. */
export const barcodeOf = (d: InvoiceData) => { if (d.barcodeValue) return d.barcodeValue; const g = d.invoiceNo.replace(/\D/g, ''); return g ? (g.length % 2 ? '0' + g : g) : d.invoiceNo; };
export function buildInvoice(d: InvoiceData, o: InvoiceOptions): Op[] {
  const cols = COLS[o.paper], T = calc(d), ops: Op[] = [], wide = o.paper === 80;
  const line = (text: string, x: { align?: 'left' | 'center' | 'right'; bold?: boolean; tall?: boolean } = {}) => ops.push({ t: 'line', text: ascii(text), ...x });
  const rule = (ch = '-') => line(ch.repeat(cols));
  const S = d.seller, legal = o.useLegalName && S.legalName;

  // 1. Header: optional logo, legal name (or branch name), address, GST and FSSAI
  const logo = S.logo?.[o.paper]; if (o.showLogo && logo) ops.push({ t: 'logo', bitmap: logo });
  wrap(legal ? S.legalName! : S.branchName, cols).forEach(l => line(l, { align: 'center', bold: true, tall: true }));
  if (legal) wrap(S.branchName, cols).forEach(l => line(l, { align: 'center', bold: true }));
  wrap(S.address, cols).forEach(l => line(l, { align: 'center' }));
  if (S.phone) line('Ph: ' + S.phone, { align: 'center' });
  if (S.gstin) line('GSTIN: ' + S.gstin, { align: 'center', bold: true });
  if (S.fssai) line('FSSAI Lic: ' + S.fssai, { align: 'center' });
  rule('='); line('TAX INVOICE', { align: 'center', bold: true }); rule('=');

  // 2. Invoice number, date and time, biller, customer
  const cust = d.customer?.name ? d.customer.name + (d.customer.phone ? ' ' + d.customer.phone : '') : '';
  if (wide) { line('Invoice : ' + d.invoiceNo, { bold: true }); line(two('Biller  : ' + d.biller, 'Date: ' + d.dateTime, cols)); if (cust) line('Customer: ' + cust); }
  else { line('Inv No : ' + d.invoiceNo, { bold: true }); line('Date   : ' + d.dateTime); line('Biller : ' + d.biller); if (cust) line('Cust   : ' + cust.slice(0, cols - 9)); }
  rule('-');

  // 3. Items: name + variation, qty x rate, amount, then batch / expiry / GST
  if (wide) line(pad('Item', 20) + ' ' + lpad('Qty', 4) + ' ' + lpad('Rate', 10) + ' ' + lpad('Amount', 11), { bold: true });
  else line(two('Item / Qty x Rate', 'Amt(Rs)', cols), { bold: true });
  rule('-');
  T.lines.forEach(({ it, gross, disc }) => {
    const toks = itemTokens(it.name, it.variation), hasExp = it.expiry && it.expiry !== '-';
    const meta = [o.showBatchExpiry && it.batch ? (wide ? 'Batch ' : 'B:') + it.batch : '', o.showBatchExpiry && hasExp ? (wide ? 'Exp ' : 'E:') + it.expiry : '', o.showHsn && it.hsn ? 'HSN ' + it.hsn : ''].filter(Boolean).join(wide ? '  ' : ' ');
    if (wide) {
      wrapTokens(toks, 20).forEach((l, i) => line(i === 0 ? pad(l, 20) + ' ' + lpad(qtyText(it.qty, it.unit), 4) + ' ' + lpad(money(it.mrp), 10) + ' ' + lpad(money(gross), 11) : l));
      if (disc > 0) line(lpad('Discount -' + money(disc), cols));
      line(two(meta ? '  ' + meta : '', 'GST ' + it.gstRate + '%', cols));
    } else {
      wrapTokens(toks, cols).forEach(l => line(l, { bold: true }));
      line(two(qtyText(it.qty, it.unit) + ' x ' + money(it.mrp), money(gross), cols));
      if (disc > 0) line(two('  Discount', '-' + money(disc), cols));
      line(two(meta, 'GST ' + it.gstRate + '%', cols));
    }
  });
  rule('-');

  // 4. Totals
  line(two('Items: ' + T.lines.length + '  Qty: ' + T.qty, '', cols).trimEnd());
  line(two('Sub total (MRP)', money(T.gross), cols));
  if (T.discount > 0) line(two('Discount', '-' + money(T.discount), cols));
  if (T.roundOff !== 0) line(two('Round off', (T.roundOff > 0 ? '+' : '-') + money(Math.abs(T.roundOff)), cols));
  rule('='); line(two('TOTAL', 'Rs ' + money(T.total), cols), { bold: true, tall: true }); rule('=');
  d.payments.forEach(p => line(two('Paid by ' + p.mode, money(p.amount), cols)));
  if (o.showSavings && T.discount > 0) { line(''); line('You saved Rs ' + money(T.discount) + ' on this bill', { align: 'center', bold: true }); }

  // 5. GST summary (prices are inclusive of GST)
  if (o.showGstSummary) {
    line(''); line('GST SUMMARY (incl. in price)', { align: 'center', bold: true }); rule('-');
    if (wide) {
      line(lpad('Rate', 5) + lpad('Taxable', 11) + lpad('CGST', 10) + lpad('SGST', 10) + lpad('Tax', 12), { bold: true });
      T.slabs.forEach(s => line(lpad(s.rate + '%', 5) + lpad(money(s.taxable), 11) + lpad(money(s.cgst), 10) + lpad(money(s.sgst), 10) + lpad(money(s.tax), 12)));
    } else T.slabs.forEach(s => { line(two('GST ' + s.rate + '%  Taxable', money(s.taxable), cols)); line(two(' CGST ' + money(s.cgst), 'SGST ' + money(s.sgst), cols)); });
    line(two('Total GST', money(T.totalTax), cols), { bold: true });
  }

  // 6. Footer, barcode, QR
  rule('-'); if (d.returnPolicy) wrap(d.returnPolicy, cols).forEach(l => line(l, { align: 'center' }));
  line('Thank you! Visit again', { align: 'center', bold: true });
  if (o.showBarcode) { ops.push({ t: 'feed', n: 1 }); ops.push({ t: 'barcode', value: barcodeOf(d) }); }
  if (o.showQr && d.qrValue) { ops.push({ t: 'feed', n: 1 }); ops.push({ t: 'qr', value: d.qrValue, caption: 'Scan for e-bill' }); }
  ops.push({ t: 'feed', n: 4 }); ops.push({ t: 'cut' });
  return ops;
}
