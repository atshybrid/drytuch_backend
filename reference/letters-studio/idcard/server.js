const express = require('express');
const path = require('path');
const { generatePdf, generateJpgs, generateLetterPdf, renderHtml } = require('./lib/generator');
const { renderLetterHtml, computeSalary, LETTER_DEFAULTS, LETTER_TYPES } = require('./lib/letters');
const { SIZES, DEFAULTS } = require('./lib/template');

const app = express();
app.use(express.json({ limit: '25mb' })); // photos/logos arrive as data URLs
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/config', (req, res) => res.json({ sizes: SIZES, defaults: DEFAULTS }));

// Live preview HTML (same template as the PDF/JPG — what you see is what prints)
app.post('/api/html', async (req, res, next) => {
  try { res.type('html').send(await renderHtml(req.body.data, req.body.side || 'front')); } catch (e) { next(e); }
});

// PDF — body: { data } or { data: [card, card, ...] } for batch
app.post('/api/pdf', async (req, res, next) => {
  try {
    const pdf = await generatePdf(req.body.data);
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': 'inline; filename="id-card.pdf"' }).send(pdf);
  } catch (e) { next(e); }
});

// JPG — returns data URLs so the UI can preview and download them
app.post('/api/jpg', async (req, res, next) => {
  try {
    const dpi = Math.min(600, Math.max(72, +req.body.dpi || 300));
    const imgs = await generateJpgs(req.body.data, { dpi });
    res.json({ dpi, images: imgs.map((i) => ({ side: i.side, card: i.card, src: 'data:image/jpeg;base64,' + i.buffer.toString('base64') })) });
  } catch (e) { next(e); }
});

// ---------- Offer / Appointment letters ----------
app.get('/api/letter/config', (req, res) => res.json({ types: LETTER_TYPES, defaults: LETTER_DEFAULTS }));

app.post('/api/letter/:type/html', (req, res, next) => {
  try { res.type('html').send(renderLetterHtml(req.params.type, req.body.data || {})); } catch (e) { next(e); }
});

app.post('/api/letter/salary', (req, res) => res.json(computeSalary({ ...LETTER_DEFAULTS, ...req.body.data })));

app.post('/api/letter/:type/pdf', async (req, res, next) => {
  try {
    const pdf = await generateLetterPdf(req.params.type, req.body.data || {});
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${req.params.type}-letter.pdf"` }).send(pdf);
  } catch (e) { next(e); }
});

app.use((err, req, res, next) => { console.error(err); res.status(500).json({ error: err.message }); });

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`ID Card Studio → http://localhost:${PORT}`));
