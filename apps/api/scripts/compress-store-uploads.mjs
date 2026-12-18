/**
 * One-off: recompress existing store product images (PNG/JPEG → WebP).
 * Run on server: node apps/api/scripts/compress-store-uploads.mjs
 */
import { promises as fs } from 'fs';
import path from 'path';
import sharp from 'sharp';

const UPLOAD_ROOT = process.env.STORE_UPLOAD_DIR || path.join(process.cwd(), 'uploads');
const STORE_DIR = path.join(UPLOAD_ROOT, 'store');
const MIN_BYTES = 180_000;
const MAX_EDGE = 1600;

async function walk(dir) {
  const out = [];
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(full)));
    else out.push(full);
  }
  return out;
}

async function compressFile(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (!['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) return null;

  const stat = await fs.stat(filePath);
  if (stat.size < MIN_BYTES && ext === '.webp') return null;

  const input = await fs.readFile(filePath);
  let pipeline = sharp(input, { failOn: 'none' }).rotate();
  const meta = await pipeline.metadata();
  const w = meta.width ?? MAX_EDGE;
  const h = meta.height ?? MAX_EDGE;
  if (w > MAX_EDGE || h > MAX_EDGE) {
    pipeline = pipeline.resize(MAX_EDGE, MAX_EDGE, {
      fit: 'inside',
      withoutEnlargement: true,
    });
  }
  const out = await pipeline.webp({ quality: 82, effort: 4 }).toBuffer();
  if (out.length >= stat.size && ext === '.webp') return null;

  const webpPath =
    ext === '.webp' ? filePath : filePath.replace(/\.(png|jpe?g)$/i, '.webp');

  await fs.writeFile(webpPath, out);
  if (webpPath !== filePath) await fs.unlink(filePath).catch(() => {});

  const relOld = filePath.slice(UPLOAD_ROOT.length).replace(/\\/g, '/');
  const relNew = webpPath.slice(UPLOAD_ROOT.length).replace(/\\/g, '/');
  return { relOld, relNew, before: stat.size, after: out.length };
}

async function main() {
  const files = await walk(STORE_DIR);
  let saved = 0;
  const mappings = [];

  for (const f of files) {
    const r = await compressFile(f);
    if (!r) continue;
    mappings.push(r);
    saved += r.before - r.after;
    console.log(`OK ${r.relOld} → ${r.relNew} (${r.before} → ${r.after} bytes)`);
  }

  console.log(`Done. ${mappings.length} files optimized, ~${Math.round(saved / 1024)} KB saved.`);
  if (mappings.length) {
    console.log('\nUpdate DB image paths if extensions changed (run in psql):');
    for (const { relOld, relNew } of mappings) {
      if (relOld === relNew) continue;
      const oldUrl = relOld;
      const newUrl = relNew;
      console.log(
        `UPDATE ecommerce.store_products SET image = replace(image, '${oldUrl}', '${newUrl}') WHERE image LIKE '%${path.basename(relOld)}%';`,
      );
    }
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
