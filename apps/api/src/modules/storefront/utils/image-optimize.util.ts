import sharp from 'sharp';

const MAX_EDGE = 1600;
const WEBP_QUALITY = 82;

/** Resize + WebP for product photos — keeps alpha when present. */
export async function optimizeProductImage(
  input: Buffer,
  mime: string,
): Promise<{ buffer: Buffer; ext: string; mime: string }> {
  if (mime === 'image/gif') {
    return { buffer: input, ext: '.gif', mime: 'image/gif' };
  }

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

  const buffer = await pipeline
    .webp({ quality: WEBP_QUALITY, effort: 4 })
    .toBuffer();

  return { buffer, ext: '.webp', mime: 'image/webp' };
}
