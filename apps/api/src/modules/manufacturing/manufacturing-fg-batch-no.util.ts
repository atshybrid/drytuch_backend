import type { PrismaService } from '../../common/prisma/prisma.service';
import { istCalendarDate, parseIstCalendarDate } from './manufacturing-date.util';

const COMPACT_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const COMPACT_DIGITS = '0123456789';

function sanitizeAlpha(s: string, max = 12): string {
  return s.replace(/[^A-Za-z0-9]/g, '').slice(0, max).toUpperCase() || 'FG';
}

/** Brand prefix for FG batch numbers (e.g. COFOODS). */
export function fgBatchTagFromProduct(product: {
  code?: string | null;
  tenantBrand?: { code: string } | null;
}): string {
  const brand = product.tenantBrand?.code?.trim();
  if (brand) {
    return sanitizeAlpha(brand, 12);
  }
  const code = product.code?.trim() ?? 'FG';
  const head = code.split('-')[0] ?? code;
  return sanitizeAlpha(head, 12);
}

/** SKU / product alpha segment (e.g. FG-BGO-ROSE-HONEY → ROSE). */
export function fgProductAlphaFromProduct(product: {
  code?: string | null;
  name?: string | null;
}): string {
  const code = product.code?.trim() ?? '';
  if (code) {
    const parts = code.split(/[-_/]/).map((p) => p.trim()).filter(Boolean);
    const skip = new Set(['FG', 'SKU', 'PRD', 'ITEM', 'FIN']);
    const meaningful = parts.filter((p) => !skip.has(p.toUpperCase()));
    const pick = meaningful.length >= 2 ? meaningful[meaningful.length - 2] : meaningful[0] ?? parts[parts.length - 1];
    if (pick) return sanitizeAlpha(pick, 8);
  }
  const name = product.name?.trim() ?? '';
  if (name) {
    const word = name.split(/\s+/).find((w) => w.length >= 3) ?? name;
    return sanitizeAlpha(word, 8);
  }
  return 'FG';
}

/**
 * Compact FG batch like `A4H4N3A` — letter/digit/letter/digit/letter/digit/letter (7 chars).
 * Deterministic from seed; different brand/product/day/serial → different codes.
 */
export function buildCompactFgBatchCode(seed: string): string {
  let h = 2_166_136_261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16_777_619);
  }
  const out: string[] = [];
  for (let i = 0; i < 7; i++) {
    h = Math.imul(h ^ (h >>> 16), 2_246_822_507);
    h = Math.imul(h ^ (h >>> 13), 3_266_489_909);
    const n = (h >>> 0) % 100_000;
    if (i % 2 === 0) {
      out.push(COMPACT_LETTERS[n % COMPACT_LETTERS.length]);
    } else {
      out.push(COMPACT_DIGITS[n % COMPACT_DIGITS.length]);
    }
  }
  return out.join('');
}

export function isCompactFgBatchNo(batchNo: string): boolean {
  return /^[A-Z][0-9][A-Z][0-9][A-Z][0-9][A-Z]$/.test(batchNo.trim().toUpperCase());
}

/** New FG batches: compact alpha-numeric (e.g. A4H4N3A). */
export async function nextFgProductionBatchNo(
  prisma: PrismaService,
  tenantId: string,
  opts: { brandTag: string; productAlpha: string },
): Promise<string> {
  const cal = istCalendarDate();
  const brand = sanitizeAlpha(opts.brandTag || 'GEN', 12);
  const prod = sanitizeAlpha(opts.productAlpha || 'FG', 8);
  const start = parseIstCalendarDate(cal);
  const end = new Date(start.getTime() + 86_400_000);
  const dayCount = await prisma.manufactureProductionBatch.count({
    where: { tenantId, createdAt: { gte: start, lt: end } },
  });

  for (let attempt = 0; attempt < 64; attempt++) {
    const seed = `${tenantId}|${brand}|${prod}|${cal}|${dayCount + attempt}`;
    const code = buildCompactFgBatchCode(seed);
    const dup = await prisma.manufactureProductionBatch.count({
      where: { tenantId, batchNo: code },
    });
    if (dup === 0) return code;
  }

  throw new Error('Could not allocate unique FG batch number');
}

/** Readability for legacy + long + compact FG batch numbers in UI. */
export function formatFgBatchNoDisplay(batchNo: string): string {
  const raw = batchNo.trim();
  if (isCompactFgBatchNo(raw)) {
    return raw.toUpperCase();
  }
  const legacy = /^FG-(\d{4})(\d{2})-(\d+)$/.exec(raw);
  if (legacy) {
    return `FG-${legacy[1]}-${legacy[2]}-${legacy[3].padStart(4, '0')}`;
  }
  const alphaModern = /^([A-Z0-9]+)-FG-([A-Z0-9]+)-(\d{8})-([A-Z])(\d{3})$/.exec(raw);
  if (alphaModern) {
    return `${alphaModern[1]}-FG-${alphaModern[2]}-${alphaModern[3].slice(0, 4)}-${alphaModern[3].slice(4, 6)}-${alphaModern[3].slice(6, 8)}-${alphaModern[4]}${alphaModern[5]}`;
  }
  const modern = /^([A-Z0-9]+)-FG-(\d{4})(\d{2})(\d{2})-(\d+)$/.exec(raw);
  if (modern) {
    return `${modern[1]}-FG-${modern[2]}-${modern[3]}-${modern[4]}-${modern[5].padStart(4, '0')}`;
  }
  const prodModern = /^([A-Z0-9]+)-FG-([A-Z0-9]+)-(\d{4})(\d{2})(\d{2})-(\d+)$/.exec(raw);
  if (prodModern) {
    return `${prodModern[1]}-FG-${prodModern[2]}-${prodModern[3]}-${prodModern[4]}-${prodModern[5]}-${prodModern[6].padStart(4, '0')}`;
  }
  return raw;
}
