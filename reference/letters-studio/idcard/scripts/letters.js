#!/usr/bin/env node
// Batch letters: node scripts/letters.js offer|appointment people.json [outDir]
// people.json = one object or an array (same keys as LETTER_DEFAULTS in lib/letters.js).
const fs = require('fs');
const path = require('path');
const { generateLetterPdf, close } = require('../lib/generator');

(async () => {
  const [type = 'offer', input = path.join(__dirname, 'sample-letter.json'), outDir = 'output'] = process.argv.slice(2);
  if (!['offer', 'appointment'].includes(type)) throw new Error('type must be "offer" or "appointment"');
  const raw = JSON.parse(fs.readFileSync(input, 'utf8'));
  const people = Array.isArray(raw) ? raw : [raw];
  fs.mkdirSync(outDir, { recursive: true });
  for (const p of people) {
    const name = `${type === 'offer' ? 'Offer' : 'Appointment'}-Letter-${(p.candidateName || 'candidate').replace(/[^\w]+/g, '-')}.pdf`;
    fs.writeFileSync(path.join(outDir, name), await generateLetterPdf(type, p));
    console.log('✓', name);
  }
  await close();
})().catch(async (e) => { console.error(e.message); await close(); process.exit(1); });
