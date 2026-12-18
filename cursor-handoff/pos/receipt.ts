/**
 * receipt.ts: one source of truth for the receipt. The on-screen animation and the real printer both use these rows.
 * 58 mm paper = 32 characters per line (use 48 for 80 mm).
 */
import { Bill, Item } from './store';

export const COLS = 32;
export type Row = { k: 'center' | 'big' | 'hr' | 'lr' | 'text' | 'tot' | 'te' | 'bars' | 'bold-lr'; a?: string; b?: string };

const money = (n: number) => n.toLocaleString('en-IN');
const lr = (a: string, b: string) => a + ' '.repeat(Math.max(1, COLS - a.length - b.length)) + b;

export function receiptRows(bill: Bill, items: Item[]): Row[] {
  const by = (id: number) => items.find((i) => i.id === id)!;
  const R: Row[] = [
    { k: 'big', a: 'VEDIC HIVERY' }, { k: 'center', a: 'Pure honey & natural gifts' }, { k: 'center', a: 'Branch 20111-VEDIKAA' }, { k: 'hr' },
    { k: 'lr', a: 'Bill', b: bill.no }, { k: 'lr', a: 'Date', b: `12 Oct 2026 ${bill.t}` }, { k: 'lr', a: 'Cashier', b: 'Appisetty' },
    { k: 'lr', a: 'Customer', b: bill.c.length > 16 ? bill.c.slice(0, 15) + '.' : bill.c }, { k: 'hr' }, { k: 'bold-lr', a: 'ITEM', b: 'AMOUNT' },
  ];
  bill.lines.forEach(([id, q]) => {
    const it = by(id);
    R.push({ k: 'text', a: `${it.n} ${it.z}` }, { k: 'lr', a: `  ${q} x ${it.p}`, b: money(it.p * q) });
  });
  R.push({ k: 'hr' }, { k: 'lr', a: 'Subtotal', b: money(bill.sub) });
  if (bill.disc) R.push({ k: 'lr', a: `Discount${bill.dtype === 'pct' ? ` ${bill.dval}%` : ''}`, b: `-${money(bill.disc)}` });
  R.push({ k: 'tot', a: 'TOTAL', b: `Rs ${money(bill.tot)}` }, { k: 'hr' }, { k: 'bold-lr', a: 'Paid by', b: bill.m.toUpperCase() });
  if (bill.recv != null) R.push({ k: 'lr', a: 'Received', b: money(bill.recv) }, { k: 'lr', a: 'Change', b: money(Math.max(0, bill.chg ?? 0)) });
  if (bill.sc != null) R.push({ k: 'lr', a: 'Cash', b: money(bill.sc) }, { k: 'lr', a: 'UPI', b: money(bill.su ?? 0) });
  R.push({ k: 'hr' }, { k: 'te', a: 'ధన్యవాదాలు! మళ్ళీ రండి' }, { k: 'center', a: 'Thank you, visit again' }, { k: 'bars', a: bill.no }, { k: 'center', a: bill.no });
  return R;
}

/** Plain-text version for ESC/POS. Telugu is skipped here; print it as an image (see printer.ts). */
export function receiptText(rows: Row[]): string {
  return rows.map((r) => {
    switch (r.k) {
      case 'hr': return '-'.repeat(COLS);
      case 'center': case 'big': return ' '.repeat(Math.max(0, Math.floor((COLS - (r.a ?? '').length) / 2))) + r.a;
      case 'lr': case 'bold-lr': case 'tot': return lr(r.a ?? '', r.b ?? '');
      case 'text': return r.a ?? '';
      default: return '';
    }
  }).filter((x, i, a) => !(x === '' && a[i - 1] === '')).join('\n');
}
