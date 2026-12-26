// Turns the Blender PNGs into the small WebP files in apps/web/public/hexbee.
// node reference/hexbee-2026/render/to-web.mjs <folder with fly/ and packs/> [name filter]
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, statSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../../..');
const sharp = createRequire(path.join(root, 'node_modules/.pnpm/node_modules/x.js'))('sharp');
const [, , src, only = ''] = process.argv;
const out = path.join(root, 'apps/web/public/hexbee');
for (const d of ['bee', 'packs', 'hero']) mkdirSync(path.join(out, d), { recursive: true });

const smooth = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** Honey renders a little pink through the glass: push it back to amber. Only orange pixels move. */
function golden(data, amount = 1, from = 0) {
  for (let i = from; i < data.length; i += 4) {
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
    if (r <= g || g < b || r < 60) continue;
    const hue = (60 * (g - b)) / (r - b);
    const sat = (r - b) / r;
    const k = amount * smooth(6, 14, hue) * smooth(36, 28, hue) * smooth(0.35, 0.55, sat);
    data[i] = Math.min(255, r * (1 + 0.05 * k));
    data[i + 1] = Math.min(255, g * (1 + 0.13 * k));
    data[i + 2] = b * (1 - 0.72 * k);
  }
}
/**
 * Keep only a soft contact shadow round the foot: the rest of the rendered floor shows an edge on the page.
 * Shadow pixels are pure black and see-through, the product is not.
 */
function contactShadow(data, { width, height }) {
  const top = Math.round(height * 0.45);
  const isShadow = (i) => data[i] + data[i + 1] + data[i + 2] < 30 && data[i + 3] < 235;
  let lo = width;
  let hi = 0;
  let foot = 0;
  for (let y = top; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (data[i + 3] < 200 || data[i] < 90) continue;
      lo = Math.min(lo, x);
      hi = Math.max(hi, x);
      foot = y;
    }
  }
  const mid = (lo + hi) / 2;
  const w = hi - lo;
  for (let y = top; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (x >= lo - 2 && x <= hi + 2 && y <= foot + 2 && !isShadow(i)) continue;
      const r = Math.hypot((x - mid) / (w * 0.98), (y - foot + w * 0.05) / (w * 0.27));
      const edge = smooth(0, 40, height - 1 - y) * smooth(0, 40, Math.min(x, width - 1 - x));
      data[i + 3] = Math.round(data[i + 3] * (1 - smooth(0.45, 1, r)) * edge);
      // warm brown, because a black shadow turns olive on yellow
      data[i] = 96;
      data[i + 1] = 44;
      data[i + 2] = 0;
    }
  }
}
async function save(img, name, quality) {
  if (only && !name.includes(only)) return;
  const info = await img.webp({ quality, alphaQuality: 88, effort: 6 }).toFile(path.join(out, name));
  console.log(name, info.width, info.height, `${Math.round(info.size / 1024)}KB`);
}

const PHASES = 6;
for (const yaw of [38, 66, 90]) {
  // the turning views are only on screen for a moment
  const CELL = yaw === 38 ? 420 : 300;
  const files = Array.from({ length: PHASES }, (_, i) => path.join(src, 'fly', `fly_${yaw}_${i}.png`));
  if (!files.every((f) => existsSync(f) && statSync(f).size > 0)) continue;
  const cells = await Promise.all(files.map((f) => sharp(f).resize(CELL, CELL).png().toBuffer()));
  const strip = sharp({ create: { width: CELL * PHASES, height: CELL, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(
    cells.map((input, i) => ({ input, left: i * CELL, top: 0 })),
  );
  await save(strip, `bee/fly_${yaw}.webp`, yaw === 38 ? 74 : 66);
  if (yaw === 38) await save(sharp(cells[0]), 'bee/still.webp', 78);
}
const land = path.join(src, 'fly', 'land_0.png');
if (existsSync(land)) await save(sharp(land).resize(540, 540), 'bee/land.webp', 80);

// The hero: an empty jar, the same jar full (only the part that is drawn over it), and the comb above.
const HERO = { left: 230, top: 380, width: 340, height: 520 };
for (const k of ['jar_empty', 'jar_full']) {
  const f = path.join(src, 'packs', `${k}.png`);
  if (!existsSync(f)) continue;
  const { data, info } = await sharp(f).resize(800, 1000).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  if (k === 'jar_full') {
    // The honey bends the view down to the floor, which is see-through in the render: put honey there.
    for (let y = 575; y < 885; y++) {
      for (let x = 238; x < 562; x++) {
        const i = (y * info.width + x) * 4;
        if (data[i + 3] > 252 || data[i] < 40) continue;
        const side = smooth(50, 150, Math.abs(x - 400));
        const mix = 0.85 * smooth(255, 215, data[i + 3]);
        [240 - 74 * side, 136 - 38 * side, 54 - 6 * side].forEach((v, c) => (data[i + c] += (v - data[i + c]) * mix));
        data[i + 3] = 255;
      }
    }
  }
  if (k === 'jar_full') golden(data, 0.8, 530 * info.width * 4);
  contactShadow(data, info);
  const img = sharp(data, { raw: info });
  if (k === 'jar_full') await save(img.clone(), 'hero/jar-still.webp', 80); // for reduced motion
  await save(k === 'jar_full' ? img.extract(HERO) : img, `hero/${k.replace('_', '-')}.webp`, 84);
}
const comb = path.join(src, 'packs', 'frame_comb.png');
if (existsSync(comb)) {
  const { data, info } = await sharp(comb).resize(800, 1000).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  golden(data, 0.7, 90 * info.width * 4);
  await save(sharp(data, { raw: info }).extract({ left: 0, top: 0, width: 800, height: 350 }), 'hero/comb.webp', 84);
}
const steps = [0, 1, 2, 3].map((i) => path.join(src, 'fly', `walk_${i}.png`));
if (steps.every((f) => existsSync(f) && statSync(f).size > 0)) {
  const C = 220;
  const cells = [];
  for (const f of steps) {
    const bee = await sharp(f).resize(C, C).png().toBuffer();
    const alpha = await sharp(bee).extractChannel(3).blur(5).linear(0.5, 0).toBuffer();
    const shade = await sharp({ create: { width: C, height: C, channels: 3, background: { r: 60, g: 22, b: 0 } } }).joinChannel(alpha).png().toBuffer();
    cells.push(await sharp(shade).composite([{ input: bee }]).png().toBuffer());
  }
  const strip = sharp({ create: { width: C * 4, height: C, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(
    cells.map((input, i) => ({ input, left: i * C, top: 0 })),
  );
  await save(strip, 'bee/walk.webp', 78);
}
const packs = ['honey500', 'honey250', 'ghee500', 'ghee1000', 'oil_groundnut', 'oil_sesame', 'oil_coconut', 'plain_honey', 'plain_ghee', 'plain_oil'];
for (const p of packs) {
  const f = path.join(src, 'packs', `${p}.png`);
  if (!existsSync(f)) continue;
  const { data, info } = await sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  // from just under the lid, so the wood and brass keep their colour
  const lid = p === 'honey250' ? 0.44 : 0.3;
  if (/honey|ghee/.test(p)) golden(data, p.includes('honey') ? 0.8 : 0.45, Math.round(info.height * lid) * info.width * 4);
  contactShadow(data, info);
  await save(sharp(data, { raw: info }), `packs/${p}.webp`, 82);
}
const more = { flower: ['flower.webp', 82], bg: ['meadow.webp', 72], comb: ['comb.webp', 78] };
for (const [k, [name, q]] of Object.entries(more)) {
  const f = path.join(src, 'packs', `${k}.png`);
  if (existsSync(f)) {
    // the flower came out a little flat, and the meadow wants a warmer sun
    let img = sharp(f);
    if (k === 'flower') img = img.modulate({ brightness: 1.1, saturation: 1.22 });
    if (k === 'bg') {
      img = img
        .modulate({ brightness: 1.14, saturation: 1.22 })
        .recomb([
          [1.1, 0.03, 0],
          [0.02, 1.04, 0],
          [0, 0.02, 0.84],
        ]);
    }
    await save(img, name, q);
  }
}
