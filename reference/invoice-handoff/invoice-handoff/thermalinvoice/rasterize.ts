// Turn RGBA pixels (logo already scaled to the paper's width) into a 1-bit bitmap with Floyd-Steinberg dithering. Recommended: do this ONCE per branch logo
// (on the server or at upload), store the two bitmaps (58: 192-384 dots wide, 80: 256-576), and send them in InvoiceData.seller.logo.
import { LogoBitmap } from './types';
export function rasterize(rgba: ArrayLike<number>, w: number, h: number, threshold = 160): LogoBitmap {
  const g = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) { const a = rgba[i * 4 + 3] / 255; g[i] = (0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2]) * a + 255 * (1 - a); }
  const bw = Math.ceil(w / 8), data = new Uint8Array(bw * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, old = g[i], nu = old < threshold ? 0 : 255, err = old - nu;
    if (nu === 0) data[y * bw + (x >> 3)] |= 0x80 >> (x & 7);
    if (x + 1 < w) g[i + 1] += (err * 7) / 16; if (y + 1 < h) { if (x > 0) g[i + w - 1] += (err * 3) / 16; g[i + w] += (err * 5) / 16; if (x + 1 < w) g[i + w + 1] += err / 16; }
  }
  return { w, h, data };
}
