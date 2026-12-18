import { buildFgLabelBarcode } from './fg-label-barcode';

/** FG unit sticker — default 50 mm × 25 mm (Seznik / Nivama / Upwade ESC/POS). */

export type FgLabelLayout = {
  widthMm: number;
  heightMm: number;
  /** Dots per inch — 203 is typical for 58 mm/label printers */
  dpi: number;
  /** Die-cut gap between stickers on the roll (mm). */
  gapMm?: number;
};

export const DEFAULT_FG_LABEL_LAYOUT: FgLabelLayout = {
  widthMm: 50,
  heightMm: 25,
  dpi: 203,
  gapMm: 3,
};

export const FG_LABEL_ROLL_PRESETS: { key: string; title: string; layout: FgLabelLayout }[] = [
  { key: '50x25', title: '50 × 25 mm', layout: DEFAULT_FG_LABEL_LAYOUT },
];

export function normalizeFgLabelLayout(
  partial?: Partial<FgLabelLayout> | null,
): FgLabelLayout {
  const widthMm = partial?.widthMm ?? DEFAULT_FG_LABEL_LAYOUT.widthMm;
  const heightMm = partial?.heightMm ?? DEFAULT_FG_LABEL_LAYOUT.heightMm;
  const dpi = partial?.dpi ?? DEFAULT_FG_LABEL_LAYOUT.dpi;
  const gapMm = partial?.gapMm ?? DEFAULT_FG_LABEL_LAYOUT.gapMm ?? 3;
  return { widthMm, heightMm, dpi, gapMm };
}

export function fgLabelLayoutKey(layout?: Partial<FgLabelLayout> | null): string {
  const n = normalizeFgLabelLayout(layout);
  return `${n.widthMm}x${n.heightMm}`;
}

export type FgUnitLabelData = {
  productName: string;
  batchNo: string;
  mrp?: number | null;
  mfgDate?: string | null;
  expiryDate?: string | null;
  /** For GFL2 barcode when no production batch id. */
  variantId?: string;
  /** For GFL1 barcode — sale scan resolves lot by this id. */
  productionBatchId?: string | null;
};

export function formatFgUnitLabelDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: '2-digit' });
}

export function defaultExpiryFromMfg(mfgIso: string, months = 24): string | null {
  const d = new Date(mfgIso);
  if (Number.isNaN(d.getTime())) return null;
  d.setMonth(d.getMonth() + months);
  return formatFgUnitLabelDate(d.toISOString());
}

export function buildFgUnitLabelPlainText(data: FgUnitLabelData): string {
  const name = data.productName.trim().slice(0, 32);
  const lines: string[] = [name];
  if (data.mrp != null && !Number.isNaN(data.mrp)) {
    lines.push(`MRP Rs.${data.mrp.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`);
  }
  lines.push(`Batch ${data.batchNo.trim().slice(0, 24)}`);
  if (data.mfgDate) lines.push(`MFG ${data.mfgDate}`);
  if (data.expiryDate) lines.push(`EXP ${data.expiryDate}`);
  return lines.join('\n');
}

const ESC = 0x1b;
const GS = 0x1d;

function escposTextLine(text: string, opts?: { bold?: boolean; center?: boolean }) {
  const chunks: number[] = [];
  chunks.push(ESC, 0x61, opts?.center ? 1 : 0);
  if (opts?.bold) chunks.push(ESC, 0x45, 1);
  const safe = text
    .replace(/₹/g, 'Rs.')
    .replace(/[^\x20-\x7E\n]/g, '')
    .slice(0, 40);
  for (const ch of safe) chunks.push(ch.charCodeAt(0));
  chunks.push(0x0a);
  if (opts?.bold) chunks.push(ESC, 0x45, 0);
  chunks.push(ESC, 0x61, 0);
  return Uint8Array.from(chunks);
}

export function mmToDots(mm: number, dpi: number): number {
  return Math.max(1, Math.round((mm / 25.4) * dpi));
}

/** One sticker pitch on the roll = label height + gap. */
export function fgLabelPitchDots(layout: FgLabelLayout = DEFAULT_FG_LABEL_LAYOUT): number {
  const gap = layout.gapMm ?? 3;
  return mmToDots(layout.heightMm + gap, layout.dpi);
}

const LABEL_LINE_DOTS = 28;
const LABEL_BARCODE_DOTS = 58;

/** Dots consumed by text lines + barcode on Bluetooth plain-text labels. */
export function estimateFgLabelContentDots(lineCount: number, hasBarcode: boolean): number {
  const lines = Math.max(1, lineCount);
  return lines * LABEL_LINE_DOTS + (hasBarcode ? LABEL_BARCODE_DOTS : 0) + 16;
}

/** Feed after print so the next sticker starts at the top (gap included). */
export function fgLabelAdvanceDotsAfterPrint(
  layout: FgLabelLayout,
  printedContentDots: number,
): number {
  const pitch = fgLabelPitchDots(layout);
  const gapDots = mmToDots(layout.gapMm ?? 3, layout.dpi);
  const remaining = pitch - printedContentDots;
  return Math.max(gapDots, Math.min(pitch, remaining));
}

function escposFeedDots(dots: number): Uint8Array {
  const chunks: number[] = [];
  let left = Math.max(0, dots);
  while (left > 0) {
    const step = Math.min(255, left);
    chunks.push(ESC, 0x4a, step);
    left -= step;
  }
  return Uint8Array.from(chunks);
}

/** Advance to next 50×25 (+ gap) sticker — no full cut (gap / tear rolls). */
export function buildFgUnitLabelAdvanceEscPos(
  layout: FgLabelLayout = DEFAULT_FG_LABEL_LAYOUT,
  printedContentDots?: number,
): Uint8Array {
  const advance =
    printedContentDots != null
      ? fgLabelAdvanceDotsAfterPrint(layout, printedContentDots)
      : fgLabelPitchDots(layout);
  return escposFeedDots(advance);
}

function escposLabelPreamble(layout: FgLabelLayout): Uint8Array {
  const widthDots = mmToDots(layout.widthMm, layout.dpi);
  const nL = widthDots & 0xff;
  const nH = (widthDots >> 8) & 0xff;
  return Uint8Array.from([ESC, 0x40, ESC, 0x4d, 1, ESC, 0x33, 0x12, GS, 0x57, nL, nH]);
}

function escposLabelFeedAndCut(
  layout: FgLabelLayout,
  printedContentDots: number,
): Uint8Array {
  return buildFgUnitLabelAdvanceEscPos(layout, printedContentDots);
}

/** ESC/POS CODE128 (type 73). */
function escposCode128Barcode(data: string): Uint8Array | null {
  const safe = data.replace(/[^\x20-\x7E]/g, '').slice(0, 48);
  if (safe.length < 4) return null;
  const bytes = [...safe].map((ch) => ch.charCodeAt(0));
  return Uint8Array.from([ESC, 0x61, 1, GS, 0x68, 48, GS, 0x77, 2, GS, 0x6b, 73, bytes.length, ...bytes]);
}

/** Compact label for WiFi/BT ESC/POS (feed + cut). */
export function buildFgUnitLabelEscPos(
  data: FgUnitLabelData,
  copies = 1,
  layout: FgLabelLayout = DEFAULT_FG_LABEL_LAYOUT,
): Uint8Array {
  const parts: Uint8Array[] = [];
  const n = Math.min(Math.max(copies, 1), 50);
  const nameMax = layout.widthMm <= 50 ? 24 : 28;
  for (let i = 0; i < n; i++) {
    let lineCount = 0;
    parts.push(escposLabelPreamble(layout));
    parts.push(escposTextLine(data.productName.trim().slice(0, nameMax), { bold: true, center: true }));
    lineCount += 1;
    if (data.mrp != null) {
      parts.push(
        escposTextLine(
          `MRP Rs.${data.mrp.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`,
          { bold: true, center: true },
        ),
      );
      lineCount += 1;
    }
    parts.push(escposTextLine(`Batch ${data.batchNo.trim().slice(0, 20)}`, { center: true }));
    lineCount += 1;
    const mfg = data.mfgDate?.trim();
    const exp = data.expiryDate?.trim();
    if (mfg && exp) {
      parts.push(escposTextLine(`MFG ${mfg}  EXP ${exp}`, { center: true }));
      lineCount += 1;
    } else if (mfg) {
      parts.push(escposTextLine(`MFG ${mfg}`, { center: true }));
      lineCount += 1;
    } else if (exp) {
      parts.push(escposTextLine(`EXP ${exp}`, { center: true }));
      lineCount += 1;
    }
    const barcode = buildFgLabelBarcode(data);
    const bar = barcode ? escposCode128Barcode(barcode) : null;
    if (bar) parts.push(bar);
    const printedDots = estimateFgLabelContentDots(lineCount, Boolean(bar));
    parts.push(escposLabelFeedAndCut(layout, printedDots));
  }
  const total = parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
