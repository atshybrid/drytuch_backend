/** ESC/POS builders for 58/80mm thermal printers (port 9100 RAW). */

const ESC = 0x1b;
const GS = 0x1d;

const CMD = {
  init: Buffer.from([ESC, 0x40]),
  alignCenter: Buffer.from([ESC, 0x61, 1]),
  alignLeft: Buffer.from([ESC, 0x61, 0]),
  boldOn: Buffer.from([ESC, 0x45, 1]),
  boldOff: Buffer.from([ESC, 0x45, 0]),
  doubleOn: Buffer.from([GS, 0x21, 0x11]),
  normal: Buffer.from([GS, 0x21, 0x00]),
  feed: (n = 3) => Buffer.from([ESC, 0x64, Math.min(n, 10)]),
  cut: Buffer.from([GS, 0x56, 0x00]),
};

function sanitize(text: string) {
  return text
    .replace(/₹/g, 'Rs.')
    .replace(/[^\x20-\x7E\n]/g, '')
    .slice(0, 200);
}

function concat(...parts: Buffer[]) {
  return Buffer.concat(parts);
}

function textLine(text: string, opts?: { bold?: boolean; double?: boolean; center?: boolean }) {
  const chunks: Buffer[] = [];
  if (opts?.center) chunks.push(CMD.alignCenter);
  else chunks.push(CMD.alignLeft);
  if (opts?.bold) chunks.push(CMD.boldOn);
  if (opts?.double) chunks.push(CMD.doubleOn);
  chunks.push(Buffer.from(sanitize(text) + '\n', 'ascii'));
  chunks.push(CMD.normal, CMD.boldOff, CMD.alignLeft);
  return concat(...chunks);
}

function divider(width = 32) {
  return textLine('-'.repeat(width));
}

export function buildEscPosCustomerToken(data: {
  cafeName: string;
  tokenNo: string;
  customerName?: string | null;
  tableNo?: string | null;
  time: string;
}) {
  const who = data.customerName || (data.tableNo ? `Table ${data.tableNo}` : 'Walk-in');
  return concat(
    CMD.init,
    textLine(data.cafeName, { bold: true, center: true }),
    textLine(''),
    textLine(data.tokenNo, { bold: true, double: true, center: true }),
    textLine(who, { bold: true, center: true }),
    textLine(data.time, { center: true }),
    divider(),
    textLine('CUSTOMER TOKEN', { center: true }),
    textLine('Please wait for your order', { center: true }),
    CMD.feed(3),
    CMD.cut,
  );
}

export function buildEscPosKot(data: {
  cafeName: string;
  kotNo: string;
  tokenNo?: string | null;
  tableNo?: string | null;
  station: string;
  items: Array<{ name: string; qty: number; notes?: string }>;
  time: string;
}) {
  const label = data.tokenNo
    ? `Token ${data.tokenNo}`
    : data.tableNo
      ? `Table ${data.tableNo}`
      : 'Counter';
  const parts: Buffer[] = [
    CMD.init,
    textLine(data.cafeName, { bold: true, center: true }),
    textLine(`KOT ${data.kotNo} · ${label}`, { center: true }),
    textLine(`${data.time} · ${data.station}`, { center: true }),
    divider(),
    CMD.alignLeft,
    CMD.boldOn,
  ];
  for (const item of data.items) {
    parts.push(Buffer.from(sanitize(`${item.qty} x ${item.name}`) + '\n', 'ascii'));
    if (item.notes) parts.push(Buffer.from(`   ${sanitize(item.notes)}\n`, 'ascii'));
  }
  parts.push(CMD.boldOff, divider(), CMD.feed(3), CMD.cut);
  return concat(...parts);
}

export function buildEscPosPaymentSlip(data: {
  cafeName: string;
  billNo: string;
  tokenNo?: string | null;
  customerName?: string | null;
  tableNo?: string | null;
  payMethod: string;
  lines: Array<{ name: string; qty: number }>;
  total: number;
  time: string;
  compact?: boolean;
}) {
  const who = data.customerName || (data.tableNo ? `Table ${data.tableNo}` : 'Walk-in');
  const parts: Buffer[] = [
    CMD.init,
    textLine(data.cafeName, { bold: true, center: true }),
  ];
  if (data.tokenNo) {
    parts.push(textLine(data.tokenNo, { bold: true, double: true, center: true }));
  }
  parts.push(
    textLine(who, { center: true }),
    textLine(`${data.billNo} · ${data.time} · ${data.payMethod}`, { center: true }),
    divider(),
  );
  for (const line of data.lines) {
    parts.push(Buffer.from(sanitize(`${line.qty} x ${line.name}`) + '\n', 'ascii'));
  }
  parts.push(
    divider(),
    textLine(`TOTAL  Rs.${data.total.toFixed(2)}`, { bold: true, double: !data.compact }),
    textLine('PAYMENT RECEIPT', { center: true }),
    textLine('Thank you!', { center: true }),
    CMD.feed(3),
    CMD.cut,
  );
  return concat(...parts);
}

export function buildEscPosBill(data: {
  cafeName: string;
  billNo: string;
  tokenNo?: string | null;
  tableNo?: string | null;
  payMethod: string;
  lines: Array<{ name: string; qty: number; total: number }>;
  subtotal: number;
  taxAmount: number;
  total: number;
  time: string;
}) {
  const label = data.tokenNo ? `Token ${data.tokenNo}` : data.tableNo ? `Table ${data.tableNo}` : '';
  const parts: Buffer[] = [
    CMD.init,
    textLine(data.cafeName, { bold: true, center: true }),
    textLine(`${data.billNo}${label ? ' · ' + label : ''}`, { center: true }),
    textLine(`${data.payMethod} · ${data.time}`, { center: true }),
    divider(),
  ];
  for (const line of data.lines) {
    const row = `${line.qty} x ${line.name}`.padEnd(24).slice(0, 24);
    const amt = `Rs.${line.total.toFixed(0)}`.padStart(8);
    parts.push(Buffer.from(sanitize(row + amt) + '\n', 'ascii'));
  }
  parts.push(
    divider(),
    textLine(`Subtotal  Rs.${data.subtotal.toFixed(2)}`),
    textLine(`Tax       Rs.${data.taxAmount.toFixed(2)}`),
    textLine(`TOTAL     Rs.${data.total.toFixed(2)}`, { bold: true, double: true }),
    textLine('Thank you!', { center: true }),
    CMD.feed(3),
    CMD.cut,
  );
  return concat(...parts);
}

export function buildEscPosTest(label: string) {
  return concat(
    CMD.init,
    textLine('Gumasta Cafe', { bold: true, center: true }),
    textLine('Printer test OK', { center: true }),
    textLine(label, { center: true }),
    textLine(new Date().toLocaleString(), { center: true }),
    CMD.feed(3),
    CMD.cut,
  );
}

/** Join multiple slips with cut between each (single printer). */
export function buildEscPosBundle(slips: Buffer[]) {
  if (!slips.length) return Buffer.alloc(0);
  if (slips.length === 1) return slips[0];
  const parts: Buffer[] = [];
  for (let i = 0; i < slips.length; i++) {
    parts.push(slips[i]);
    if (i < slips.length - 1) {
      parts.push(textLine('--- CUT HERE ---', { center: true }));
    }
  }
  return concat(...parts);
}
