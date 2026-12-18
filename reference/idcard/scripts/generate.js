#!/usr/bin/env node
// CLI / batch: node scripts/generate.js cards.json [outDir] [--dpi 300]
// cards.json = one card object or an array of card objects (same keys as the web form).
const fs = require('fs');
const path = require('path');
const { generatePdf, generateJpgs, close } = require('../lib/generator');

(async () => {
  const args = process.argv.slice(2);
  const dpiIdx = args.indexOf('--dpi');
  const dpi = dpiIdx > -1 ? +args.splice(dpiIdx, 2)[1] : 300;
  const [input = path.join(__dirname, 'sample.json'), outDir = 'output'] = args;
  const data = JSON.parse(fs.readFileSync(input, 'utf8'));
  const cards = Array.isArray(data) ? data : [data];
  fs.mkdirSync(outDir, { recursive: true });

  fs.writeFileSync(path.join(outDir, 'all-cards.pdf'), await generatePdf(cards));
  for (const img of await generateJpgs(cards, { dpi })) {
    const id = (cards[img.card].idNumber || `card-${img.card + 1}`).replace(/[^\w-]/g, '_');
    fs.writeFileSync(path.join(outDir, `${id}-${img.side}.jpg`), img.buffer);
  }
  console.log(`Done → ${path.resolve(outDir)} (${cards.length} card(s), PDF + JPG @ ${dpi} DPI)`);
  await close();
})().catch(async (e) => { console.error(e); await close(); process.exit(1); });
