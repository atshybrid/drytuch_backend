// Code 128 encoder (sets B and C). Used by the on-screen preview; the printer's own firmware prints the barcode from the same value.
const P = ['212222','222122','222221','121223','121322','131222','122213','122312','132212','221213','221312','231212','112232','122132','122231','113222','123122','123221','223211','221132','221231','213212','223112','312131','311222','321122','321221','312212','322112','322211','212123','212321','232121','111323','131123','131321','112313','132113','132311','211313','231113','231311','112133','112331','132131','113123','113321','133121','313121','211331','231131','213113','213311','213131','311123','311321','331121','312113','312311','332111','314111','221411','431111','111224','111422','121124','121421','141122','141221','112214','112412','122114','122411','142112','142211','241211','221114','413111','241112','134111','111242','121142','121241','114212','124112','124211','411212','421112','421211','212141','214121','412121','111143','111341','131141','114113','114311','411113','411311','113141','114131','311141','411131','211412','211214','211232','2331112'];
export const isNumericEven = (v: string) => /^\d+$/.test(v) && v.length % 2 === 0;
/** Returns the symbol values (start, data..., checksum, stop). Numeric even-length values use set C (two digits per symbol), everything else set B. */
export function code128Symbols(value: string): number[] {
  const c = isNumericEven(value), out: number[] = [c ? 105 : 104];
  if (c) for (let i = 0; i < value.length; i += 2) out.push(parseInt(value.slice(i, i + 2), 10)); else for (const ch of value) out.push(ch.charCodeAt(0) - 32);
  let sum = out[0]; for (let i = 1; i < out.length; i++) sum += out[i] * i;
  out.push(sum % 103, 106); return out;
}
/** Bar widths in modules, alternating bar/space starting with a bar. */
export const code128Bars = (value: string): number[] => code128Symbols(value).flatMap(s => P[s].split('').map(Number));
export const code128Modules = (value: string) => code128Bars(value).reduce((a, b) => a + b, 0);
