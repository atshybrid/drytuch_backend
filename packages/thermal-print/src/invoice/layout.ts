import type { InvoiceData, InvoiceLayoutOptions, InvoiceOp, InvoicePaperWidth } from './types';
import { calcInvoiceTotals, money } from './calc';
import { barcodePayloadFromBillNo } from '../invoice-locale';

/** Printable columns (chars) per roll width. */
export const INVOICE_COLS = { 58: 32, 80: 48 } as const;
/** Printable width in dots (203 dpi). */
export const INVOICE_DOTS = { 58: 384, 80: 576 } as const;
/** Side safe margin — inset text so nothing clips at roll edge. */
export const INVOICE_SIDE_MARGIN_COLS = { 58: 2, 80: 2 } as const;

export const ascii = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[₹]/g, 'Rs ')
    .replace(/[×]/g, 'x')
    .replace(/[–—]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/['']/g, "'")
    .replace(/[^\x20-\x7e]/g, '?');

const pad = (s: string, n: number) => (s.length >= n ? s.slice(0, n) : s + ' '.repeat(n - s.length));
const lpad = (s: string, n: number) => (s.length >= n ? s.slice(-n) : ' '.repeat(n - s.length) + s);
const centerPad = (s: string, n: number) => {
  if (s.length >= n) return s.slice(0, n);
  const left = Math.floor((n - s.length) / 2);
  return ' '.repeat(left) + s + ' '.repeat(n - s.length - left);
};

export const two = (l: string, r: string, cols: number) => {
  const gap = cols - l.length - r.length;
  return gap >= 1 ? l + ' '.repeat(gap) + r : l.slice(0, Math.max(0, cols - r.length - 1)) + ' ' + r;
};

export function wrap(s: string, cols: number): string[] {
  const out: string[] = [];
  let cur = '';
  for (const w of ascii(s).split(/\s+/).filter(Boolean)) {
    let word = w;
    while (word.length > cols) {
      if (cur) {
        out.push(cur);
        cur = '';
      }
      out.push(word.slice(0, cols));
      word = word.slice(cols);
    }
    if (!cur) cur = word;
    else if (cur.length + 1 + word.length <= cols) cur += ' ' + word;
    else {
      out.push(cur);
      cur = word;
    }
  }
  if (cur) out.push(cur);
  return out;
}

export function wrapTokens(tokens: string[], cols: number): string[] {
  const out: string[] = [];
  let cur = '';
  for (const raw of tokens) {
    const t = ascii(raw);
    if (!cur) cur = t;
    else if (cur.length + 1 + t.length <= cols) cur += ' ' + t;
    else {
      out.push(cur);
      cur = t;
    }
  }
  if (cur) out.push(cur);
  return out.flatMap((l) => (l.length > cols ? wrap(l, cols) : [l]));
}

const itemTokens = (name: string, v?: string) => [
  ...name.split(/\s+/).filter(Boolean),
  ...(v ? [`(${v})`] : []),
];

const qtyText = (q: number, u?: string) => String(q) + (u && u !== 'pcs' ? u : '');

export const invoiceBarcodeValue = (d: InvoiceData) => {
  if (d.barcodeValue?.trim()) return d.barcodeValue.trim();
  return barcodePayloadFromBillNo(d.invoiceNo);
};

export function buildInvoiceLayout(d: InvoiceData, o: InvoiceLayoutOptions): InvoiceOp[] {
  const fullCols = INVOICE_COLS[o.paper];
  const margin = INVOICE_SIDE_MARGIN_COLS[o.paper];
  const cols = fullCols - margin;
  const inset = ' '.repeat(Math.ceil(margin / 2));
  const T = calcInvoiceTotals(d);
  const ops: InvoiceOp[] = [];
  const wide = o.paper === 80;

  const line = (
    text: string,
    x: { align?: 'left' | 'center' | 'right'; bold?: boolean; tall?: boolean } = {},
  ) => {
    const body = ascii(text);
    if (x.align === 'center') {
      const chunk = body.slice(0, fullCols);
      ops.push({ t: 'line', text: chunk, ...x });
      return;
    }
    if (x.align === 'right') {
      const chunk = body.slice(0, fullCols);
      ops.push({ t: 'line', text: lpad(chunk, fullCols), ...x });
      return;
    }
    const chunk = body.slice(0, cols);
    ops.push({ t: 'line', text: inset + chunk, ...x });
  };

  const rule = (ch = '-') => line(ch.repeat(fullCols), { align: 'center' });
  const S = d.seller;
  const legal = o.useLegalName && S.legalName;

  const logo = S.logo?.[o.paper];
  if (o.showLogo && logo) ops.push({ t: 'logo', bitmap: logo });

  wrap(legal ? S.legalName! : S.branchName, fullCols).forEach((l) =>
    line(l, { align: 'center', bold: true, tall: true }),
  );
  if (legal) wrap(S.branchName, fullCols).forEach((l) => line(l, { align: 'center', bold: true }));
  wrap(S.address, fullCols).forEach((l) => line(l, { align: 'center' }));
  if (S.phone) line(`Ph: ${S.phone}`, { align: 'center' });
  line(`GSTIN: ${S.gstin?.trim() || '-'}`, { align: 'center', bold: true });
  line(`FSSAI Lic No: ${S.fssai?.trim() || '-'}`, { align: 'center' });
  rule('=');
  line('TAX INVOICE', { align: 'center', bold: true });
  rule('=');

  const cust = d.customer?.name
    ? d.customer.name + (d.customer.phone ? ` ${d.customer.phone}` : '')
    : '';
  if (wide) {
    line(`Invoice : ${d.invoiceNo}`, { bold: true });
    line(two(`Biller  : ${d.biller}`, `Date: ${d.dateTime}`, cols));
    if (cust) line(`Customer: ${cust}`);
  } else {
    line(`Inv No : ${d.invoiceNo}`, { bold: true });
    line(`Date   : ${d.dateTime}`);
    line(`Biller : ${d.biller}`);
    if (cust) line(`Cust   : ${cust.slice(0, cols - 9)}`);
  }
  rule('-');

  if (wide) {
    line(
      pad('Item', 20) +
        ' ' +
        lpad('Qty', 4) +
        ' ' +
        lpad('Rate', 10) +
        ' ' +
        lpad('Amount', 11),
      { bold: true },
    );
  } else {
    line(two('Item / Qty x Rate (incl)', 'Amount', cols), { bold: true });
  }
  rule('-');

  T.lines.forEach(({ it, gross, disc, net }) => {
    const toks = itemTokens(it.name, it.variation);
    const hasExp = it.expiry && it.expiry !== '-';
    const lineAmt = net ?? gross;

    if (wide) {
      wrapTokens(toks, 20).forEach((l, i) => {
        if (i === 0) {
          line(
            pad(l, 20) +
              ' ' +
              lpad(qtyText(it.qty, it.unit), 4) +
              ' ' +
              lpad(money(it.mrp), 10) +
              ' ' +
              lpad(money(lineAmt), 11),
          );
        } else {
          line(l);
        }
      });
      if (disc > 0) line(lpad(`Discount -${money(disc)}`, cols));
    } else {
      wrapTokens(toks, cols).forEach((l) => line(l, { bold: true }));
      line(two(`${qtyText(it.qty, it.unit)} x ${money(it.mrp)}`, money(lineAmt), cols));
      if (disc > 0) line(two('  Discount', `-${money(disc)}`, cols));
    }
    if (o.showBatchExpiry) {
      line(`  Batch: ${it.batch?.trim() || '-'}`);
      if (hasExp) line(`  Exp: ${it.expiry}`);
    }
  });
  rule('-');

  line(two(`Items: ${T.lines.length}  Qty: ${T.qty}`, '', cols).trimEnd());
  line(two('Subtotal (incl. GST)', money(T.gross), cols));
  if (d.billDiscount && d.billDiscount.amount > 0) {
    const discLabel = ascii(d.billDiscount.label.slice(0, wide ? 22 : 16));
    line(two(discLabel, `-${money(d.billDiscount.amount)}`, cols));
  } else if (T.discount > 0) {
    line(two('Discount', `-${money(T.discount)}`, cols));
  }
  if (T.roundOff !== 0) {
    line(two('Round off', `${T.roundOff > 0 ? '+' : '-'}${money(Math.abs(T.roundOff))}`, cols));
  }
  rule('=');
  line(two('TOTAL', `Rs ${money(T.total)}`, cols), { bold: true, tall: true });
  rule('=');
  d.payments.forEach((p) => line(two(`Paid by ${p.mode}`, money(p.amount), cols)));
  if (o.showSavings && T.discount > 0) {
    line('');
    line(`You saved Rs ${money(T.discount)} on this bill`, { align: 'center', bold: true });
  }

  if (o.showGstSummary && T.totalTax > 0) {
    line('');
    line('GST SUMMARY (incl. in price)', { align: 'center', bold: true });
    rule('-');
    if (wide) {
      line(
        lpad('Rate', 5) +
          lpad('Taxable', 11) +
          lpad('CGST', 10) +
          lpad('SGST', 10) +
          lpad('Tax', 12),
        { bold: true },
      );
      T.slabs.forEach((s) =>
        line(
          lpad(`${s.rate}%`, 5) +
            lpad(money(s.taxable), 11) +
            lpad(money(s.cgst), 10) +
            lpad(money(s.sgst), 10) +
            lpad(money(s.tax), 12),
        ),
      );
    } else {
      T.slabs.forEach((s) => {
        line(two(`GST ${s.rate}%`, '', cols), { bold: true });
        line(two(`  Taxable value`, money(s.taxable), cols));
        line(two(`  CGST ${s.rate / 2}%`, money(s.cgst), cols));
        line(two(`  SGST ${s.rate / 2}%`, money(s.sgst), cols));
        line(two(`  Total tax`, money(s.tax), cols));
      });
    }
    line(two('Total GST', money(T.totalTax), cols), { bold: true });
  }

  rule('-');
  if (d.returnPolicy) wrap(d.returnPolicy, cols).forEach((l) => line(l, { align: 'center' }));
  line('Thank you! Visit again', { align: 'center', bold: true });
  if (o.showBarcode) {
    ops.push({ t: 'feed', n: 1 });
    ops.push({ t: 'barcode', value: invoiceBarcodeValue(d) });
  }
  if (o.showQr && d.qrValue) {
    ops.push({ t: 'feed', n: 1 });
    ops.push({ t: 'qr', value: d.qrValue, caption: 'Scan for e-bill' });
  }
  ops.push({ t: 'feed', n: 4 });
  ops.push({ t: 'cut' });
  return ops;
}

export function invoiceOpsToPlainText(ops: InvoiceOp[]): string {
  const lines: string[] = [];
  for (const op of ops) {
    if (op.t === 'line') {
      if (op.align === 'center') {
        lines.push(centerPad(op.text, 32));
      } else {
        lines.push(op.text);
      }
    } else if (op.t === 'feed') {
      for (let i = 0; i < op.n; i++) lines.push('');
    } else if (op.t === 'barcode') lines.push(`[BARCODE ${op.value}]`);
    else if (op.t === 'qr') lines.push(`[QR ${op.caption ?? ''}]`);
  }
  return lines.join('\n');
}

export function estimateInvoicePaperMm(ops: InvoiceOp[], paper: InvoicePaperWidth): number {
  const lineMm = 4.23;
  let lines = 0;
  for (const op of ops) {
    if (op.t === 'line') lines += op.tall ? 2 : 1;
    else if (op.t === 'feed') lines += op.n;
    else if (op.t === 'barcode') lines += 5;
    else if (op.t === 'qr') lines += 8;
    else if (op.t === 'logo') lines += Math.ceil(op.bitmap.h / 24);
  }
  return Math.round(lines * lineMm + (paper === 58 ? 8 : 10));
}
