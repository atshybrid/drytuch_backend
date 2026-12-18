import type { InvoiceOp, InvoicePaperWidth, LogoBitmap } from './types';
import { INVOICE_DOTS } from './layout';
import { code128Modules, code128Symbols, isNumericEven } from './code128';

const ESC = 0x1b;
const GS = 0x1d;
const LF = 0x0a;

function raster(l: LogoBitmap): number[] {
  const bw = Math.ceil(l.w / 8);
  return [GS, 0x76, 0x30, 0, bw & 0xff, bw >> 8, l.h & 0xff, l.h >> 8, ...l.data];
}

export function encodeInvoiceEscPos(ops: InvoiceOp[], paper: InvoicePaperWidth): Uint8Array {
  const b: number[] = [];
  const push = (...x: number[]) => {
    for (const v of x) b.push(v);
  };
  push(ESC, 0x40, ESC, 0x74, 0);
  for (const op of ops) {
    if (op.t === 'line') {
      push(
        ESC,
        0x61,
        op.align === 'center' ? 1 : op.align === 'right' ? 2 : 0,
        ESC,
        0x45,
        op.bold ? 1 : 0,
        GS,
        0x21,
        op.tall ? 0x01 : 0x00,
      );
      for (let i = 0; i < op.text.length; i++) push(op.text.charCodeAt(i) & 0x7f);
      push(LF);
      push(ESC, 0x45, 0, GS, 0x21, 0, ESC, 0x61, 0);
    } else if (op.t === 'feed') {
      push(ESC, 0x64, op.n);
    } else if (op.t === 'cut') {
      push(GS, 0x56, 0x42, 0x00);
    } else if (op.t === 'logo') {
      push(ESC, 0x61, 1, ...raster(op.bitmap), ESC, 0x61, 0);
    } else if (op.t === 'barcode') {
      const width = code128Modules(op.value) * 2 <= INVOICE_DOTS[paper] ? 2 : 1;
      const data = isNumericEven(op.value)
        ? [0x7b, 0x43, ...code128Symbols(op.value).slice(1, -2)]
        : [0x7b, 0x42, ...[...op.value].map((c) => c.charCodeAt(0))];
      push(
        ESC,
        0x61,
        1,
        GS,
        0x68,
        70,
        GS,
        0x77,
        width,
        GS,
        0x48,
        2,
        GS,
        0x66,
        0,
        GS,
        0x6b,
        73,
        data.length,
        ...data,
        LF,
        ESC,
        0x61,
        0,
      );
    } else if (op.t === 'qr') {
      const v = [...op.value].map((c) => c.charCodeAt(0) & 0xff);
      const n = v.length + 3;
      const size = paper === 58 ? 5 : 6;
      push(
        ESC,
        0x61,
        1,
        GS,
        0x28,
        0x6b,
        4,
        0,
        0x31,
        0x41,
        0x32,
        0,
        GS,
        0x28,
        0x6b,
        3,
        0,
        0x31,
        0x43,
        size,
        GS,
        0x28,
        0x6b,
        3,
        0,
        0x31,
        0x45,
        0x31,
        GS,
        0x28,
        0x6b,
        n & 0xff,
        n >> 8,
        0x31,
        0x50,
        0x30,
        ...v,
        GS,
        0x28,
        0x6b,
        3,
        0,
        0x31,
        0x51,
        0x30,
        LF,
      );
      if (op.caption) {
        push(...[...op.caption].map((c) => c.charCodeAt(0)), LF);
      }
      push(ESC, 0x61, 0);
    }
  }
  return Uint8Array.from(b);
}

export function escPosToBase64(u: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < u.length; i++) binary += String.fromCharCode(u[i]);
  if (typeof btoa !== 'undefined') return btoa(binary);
  return Buffer.from(u).toString('base64');
}
