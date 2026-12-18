import * as path from 'path';
import sharp from 'sharp';

const GRID = 32;

/** Vertical crop search for portrait selfies (face position varies between enroll and punch). */
const PORTRAIT_TOP_FRACTIONS = [0, 0.06, 0.12, 0.18, 0.24];

/** Square crop tuned for mobile selfies (face in upper frame) vs square images. */
export function selfieSquareCrop(w: number, h: number): { left: number; top: number; size: number } {
  if (h > w * 1.05) {
    const size = w;
    let top = Math.floor(h * 0.06);
    if (top + size > h) top = Math.max(0, h - size);
    return { left: 0, top, size };
  }
  const size = Math.min(w, h);
  return {
    left: Math.floor((w - size) / 2),
    top: Math.floor((h - size) / 2),
    size,
  };
}

async function hashFromSharpPipeline(
  pipeline: sharp.Sharp,
  w: number,
  h: number,
): Promise<number[]> {
  const { left, top, size } = selfieSquareCrop(w, h);
  const { data } = await pipeline
    .extract({ left, top, width: size, height: size })
    .resize(GRID, GRID, { fit: 'fill' })
    .grayscale()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const pixels = Array.from(data);
  const mean = pixels.reduce((a, b) => a + b, 0) / pixels.length;
  const variance = pixels.reduce((a, b) => a + (b - mean) ** 2, 0) / pixels.length;
  const std = Math.sqrt(variance) || 1;
  return pixels.map((p) => (p - mean) / std);
}

/** Cheap local face fingerprint — no cloud API cost. Portrait-aware crop + normalized grayscale grid. */
export async function computeFaceImageHash(imagePath: string): Promise<number[]> {
  const meta = await sharp(imagePath).metadata();
  const w = meta.width ?? GRID;
  const h = meta.height ?? GRID;
  return hashFromSharpPipeline(sharp(imagePath), w, h);
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || a.length !== b.length) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i]! * b[i]!;
    na += a[i]! * a[i]!;
    nb += b[i]! * b[i]!;
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom ? dot / denom : 0;
}

export function uploadUrlToLocalPath(uploadRoot: string, url: string): string {
  if (url.startsWith('/uploads/')) {
    return path.join(uploadRoot, url.replace(/^\/uploads\/?/, ''));
  }
  if (url.startsWith('uploads/')) {
    return path.join(uploadRoot, url.replace(/^uploads\/?/, ''));
  }
  return url;
}

function localPathFromPublicUrl(uploadRoot: string, url: string): string | null {
  try {
    if (!/^https?:\/\//i.test(url)) return null;
    const u = new URL(url);
    const marker = '/uploads/';
    const idx = u.pathname.indexOf(marker);
    if (idx < 0) return null;
    const sub = u.pathname.slice(idx + marker.length);
    return path.join(uploadRoot, sub);
  } catch {
    return null;
  }
}

export async function hashFromUploadUrl(uploadRoot: string, url: string): Promise<number[]> {
  if (/^https?:\/\//i.test(url)) {
    const mapped = localPathFromPublicUrl(uploadRoot, url);
    if (mapped) {
      try {
        return await computeFaceImageHash(mapped);
      } catch {
        /* fall through to fetch */
      }
    }
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Failed to load image from ${url} (${res.status})`);
    }
    return hashFromBuffer(Buffer.from(await res.arrayBuffer()));
  }
  const local = uploadUrlToLocalPath(uploadRoot, url);
  return computeFaceImageHash(local);
}

export async function hashFromBuffer(buffer: Buffer): Promise<number[]> {
  const meta = await sharp(buffer, { failOn: 'none' }).rotate().metadata();
  const w = meta.width ?? GRID;
  const h = meta.height ?? GRID;
  return hashFromSharpPipeline(sharp(buffer, { failOn: 'none' }).rotate(), w, h);
}

async function hashPortraitVariant(buffer: Buffer, topFrac: number | null): Promise<number[]> {
  const meta = await sharp(buffer, { failOn: 'none' }).rotate().metadata();
  const w = meta.width ?? GRID;
  const h = meta.height ?? GRID;
  let left: number;
  let top: number;
  let size: number;
  if (topFrac != null && h > w * 1.05) {
    size = w;
    left = 0;
    top = Math.floor(h * topFrac);
    if (top + size > h) top = Math.max(0, h - size);
  } else {
    ({ left, top, size } = selfieSquareCrop(w, h));
  }
  const { data } = await sharp(buffer, { failOn: 'none' })
    .rotate()
    .extract({ left, top, width: size, height: size })
    .resize(GRID, GRID, { fit: 'fill' })
    .grayscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const pixels = Array.from(data);
  const mean = pixels.reduce((a, b) => a + b, 0) / pixels.length;
  const std = Math.sqrt(pixels.reduce((a, b) => a + (b - mean) ** 2, 0) / pixels.length) || 1;
  return pixels.map((p) => (p - mean) / std);
}

export async function hashPortraitVariantsFromBuffer(buffer: Buffer): Promise<number[][]> {
  const meta = await sharp(buffer, { failOn: 'none' }).rotate().metadata();
  const w = meta.width ?? GRID;
  const h = meta.height ?? GRID;
  const fractions = h > w * 1.05 ? PORTRAIT_TOP_FRACTIONS : [null];
  return Promise.all(fractions.map((frac) => hashPortraitVariant(buffer, frac)));
}

export function maxCosineAcrossVariants(a: number[][], b: number[][]): number {
  let max = 0;
  for (const ha of a) {
    for (const hb of b) {
      max = Math.max(max, cosineSimilarity(ha, hb));
    }
  }
  return max;
}

function uploadRootCandidates(primary: string): string[] {
  const seen = new Set<string>();
  const add = (p: string) => {
    const abs = path.resolve(p);
    if (!seen.has(abs)) seen.add(abs);
  };
  add(primary);
  add(path.join(process.cwd(), 'uploads'));
  add(path.join(process.cwd(), '..', 'uploads'));
  add(path.join(process.cwd(), '..', '..', 'uploads'));
  add(path.join(process.cwd(), 'apps', 'api', 'uploads'));
  return [...seen];
}

async function readLocalUploadFile(localPath: string): Promise<Buffer> {
  const fs = await import('fs/promises');
  try {
    return await fs.readFile(localPath);
  } catch (e) {
    const err = e as NodeJS.ErrnoException;
    if (err.code === 'ENOENT') {
      throw new Error(
        'Face photo file missing on server — ask HR to re-enroll your face, then try punch again.',
      );
    }
    throw e;
  }
}

export async function loadImageBytesFromUploadUrl(uploadRoot: string, url: string): Promise<Buffer> {
  if (/^https?:\/\//i.test(url)) {
    for (const root of uploadRootCandidates(uploadRoot)) {
      const mapped = localPathFromPublicUrl(root, url);
      if (!mapped) continue;
      try {
        return await readLocalUploadFile(mapped);
      } catch (e) {
        const msg = e instanceof Error ? e.message : '';
        if (msg.includes('missing on server')) throw e;
      }
    }
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Failed to load image from ${url} (${res.status})`);
    }
    return Buffer.from(await res.arrayBuffer());
  }
  for (const root of uploadRootCandidates(uploadRoot)) {
    const localPath = uploadUrlToLocalPath(root, url);
    try {
      return await readLocalUploadFile(localPath);
    } catch (e) {
      const msg = e instanceof Error ? e.message : '';
      if (msg.includes('missing on server')) {
        continue;
      }
      throw e;
    }
  }
  throw new Error(
    'Face photo file missing on server — ask HR to re-enroll your face, then try punch again.',
  );
}

/** Best-effort match score for two upload URLs (portrait crop search). */
export async function portraitMatchScoreFromUploadUrls(
  uploadRoot: string,
  enrollUrl: string,
  punchUrl: string,
): Promise<number> {
  const [enrollBuf, punchBuf] = await Promise.all([
    loadImageBytesFromUploadUrl(uploadRoot, enrollUrl),
    loadImageBytesFromUploadUrl(uploadRoot, punchUrl),
  ]);
  const [enrollVariants, punchVariants] = await Promise.all([
    hashPortraitVariantsFromBuffer(enrollBuf),
    hashPortraitVariantsFromBuffer(punchBuf),
  ]);
  return maxCosineAcrossVariants(enrollVariants, punchVariants);
}
