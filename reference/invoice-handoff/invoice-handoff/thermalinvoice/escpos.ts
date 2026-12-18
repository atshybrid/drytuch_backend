// ESC/POS encoder. Op[] -> bytes. Works with any 58 mm / 80 mm ESC/POS thermal printer (Epson TM-T20/T82 compatible, Xprinter, TVS, Rongta, Everycom, etc.).
import { LogoBitmap, Op, PaperWidth } from './types';
import { DOTS } from './layout';
import { code128Modules, code128Symbols, isNumericEven } from './code128';

const ESC = 0x1b, GS = 0x1d, LF = 0x0a;
export function encode(ops: Op[], paper: PaperWidth): Uint8Array {
  const b: number[] = []; const push = (...x: number[]) => { for (const v of x) b.push(v); };
  push(ESC, 0x40, ESC, 0x74, 0);                                  // init, code page PC437
  for (const op of ops) {
    if (op.t === 'line') {
      push(ESC, 0x61, op.align === 'center' ? 1 : op.align === 'right' ? 2 : 0, ESC, 0x45, op.bold ? 1 : 0, GS, 0x21, op.tall ? 0x01 : 0x00);
      for (let i = 0; i < op.text.length; i++) push(op.text.charCodeAt(i) & 0x7f); push(LF);
      push(ESC, 0x45, 0, GS, 0x21, 0, ESC, 0x61, 0);
    } else if (op.t === 'feed') push(ESC, 0x64, op.n);
    else if (op.t === 'cut') push(GS, 0x56, 0x42, 0x00);              // feed to cut position, partial cut
    else if (op.t === 'logo') { push(ESC, 0x61, 1, ...raster(op.bitmap, paper), ESC, 0x61, 0); }
    else if (op.t === 'barcode') {
      const width = code128Modules(op.value) * 2 <= DOTS[paper] ? 2 : 1;      // module width in dots, shrink if too long for the roll
      const data = isNumericEven(op.value) ? [0x7b, 0x43, ...code128Symbols(op.value).slice(1, -2).map(x => x)] : [0x7b, 0x42, ...[...op.value].map(c => c.charCodeAt(0))];
      push(ESC, 0x61, 1, GS, 0x68, 70, GS, 0x77, width, GS, 0x48, 2, GS, 0x66, 0, GS, 0x6b, 73, data.length, ...data, LF, ESC, 0x61, 0);   // height 70, HRI below
    } else if (op.t === 'qr') {
      const v = [...op.value].map(c => c.charCodeAt(0) & 0xff), n = v.length + 3, size = paper === 58 ? 5 : 6;
      push(ESC, 0x61, 1, GS, 0x28, 0x6b, 4, 0, 0x31, 0x41, 0x32, 0, GS, 0x28, 0x6b, 3, 0, 0x31, 0x43, size, GS, 0x28, 0x6b, 3, 0, 0x31, 0x45, 0x31,
        GS, 0x28, 0x6b, n & 0xff, n >> 8, 0x31, 0x50, 0x30, ...v, GS, 0x28, 0x6b, 3, 0, 0x31, 0x51, 0x30, LF);
      if (op.caption) { push(...[...op.caption].map(c => c.charCodeAt(0)), LF); } push(ESC, 0x61, 0);
    }
  }
  return Uint8Array.from(b);
}
/** GS v 0 raster image. Image is centered by ESC a 1. Width is clamped to the paper's printable dots by the adapter. */
function raster(l: LogoBitmap, _paper: PaperWidth): number[] {
  const bw = Math.ceil(l.w / 8); return [GS, 0x76, 0x30, 0, bw & 0xff, bw >> 8, l.h & 0xff, l.h >> 8, ...l.data];
}
/** React Native has no Buffer. Most printer libs want base64 raw data. */
export function toBase64(u: Uint8Array): string {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'; let s = '';
  for (let i = 0; i < u.length; i += 3) { const a = u[i], c = u[i + 1], d = u[i + 2], n = (a << 16) | ((c || 0) << 8) | (d || 0); s += A[(n >> 18) & 63] + A[(n >> 12) & 63] + (i + 1 < u.length ? A[(n >> 6) & 63] : '=') + (i + 2 < u.length ? A[n & 63] : '='); }
  return s;
}
