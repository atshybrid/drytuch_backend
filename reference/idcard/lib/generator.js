// PDF + JPG generation with one shared headless Chrome.
const resolveDep = require('./resolve-dep');
const puppeteer = resolveDep('puppeteer');
const { renderLetterHtml, pdfChrome } = require('./letters');

function templateModule() {
  return require('./template');
}

let browserPromise;
function getBrowser() {
  if (!browserPromise) {
    browserPromise = puppeteer.launch({
      headless: true,
      executablePath: process.env.CHROME_PATH || undefined, // leave unset to use Puppeteer's bundled Chrome
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--font-render-hinting=none'],
    });
  }
  return browserPromise;
}

async function withPage(html, scale, fn) {
  const browser = await getBrowser();
  const page = await browser.newPage();
  try {
    await page.setViewport({ width: 800, height: 800, deviceScaleFactor: scale });
    await page.setContent(html, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    return await fn(page);
  } finally {
    await page.close();
  }
}

/** Print-ready PDF: page size = card size (+ bleed). Front then back for each card. */
async function generatePdf(data) {
  const { renderHtml, buildContext } = templateModule();
  const html = await renderHtml(data, 'both');
  const first = await buildContext(Array.isArray(data) ? data[0] : data);
  const W = first.w + 2 * first.bleed, H = first.h + 2 * first.bleed;
  return withPage(html, 1, (page) => page.pdf({
    width: `${W}mm`, height: `${H}mm`, printBackground: true,
    margin: { top: 0, right: 0, bottom: 0, left: 0 }, preferCSSPageSize: true,
  }));
}

/** JPGs at the given DPI (300 = print quality). Returns [{side, buffer}] per card side. */
async function generateJpgs(data, { dpi = 300, quality = 95 } = {}) {
  const { renderHtml } = templateModule();
  const html = await renderHtml(data, 'both');
  return withPage(html, dpi / 96, async (page) => {
    const sheets = await page.$$('.sheet');
    const out = [];
    for (let i = 0; i < sheets.length; i++) {
      const buffer = await sheets[i].screenshot({ type: 'jpeg', quality });
      out.push({ side: i % 2 === 0 ? 'front' : 'back', card: Math.floor(i / 2), buffer: Buffer.from(buffer) });
    }
    return out;
  });
}

/** A4 letter PDF. type = 'offer' | 'appointment' */
async function generateLetterPdf(type, data) {
  const html = renderLetterHtml(type, data);
  return withPage(html, 1, (page) => page.pdf({
    format: 'A4', printBackground: true, displayHeaderFooter: true, ...pdfChrome(data),
    margin: { top: '14mm', bottom: '16mm', left: '0', right: '0' },
  }));
}

async function close() { if (browserPromise) (await browserPromise).close(); browserPromise = null; }

module.exports = {
  generatePdf,
  generateJpgs,
  generateLetterPdf,
  renderHtml: (...args) => templateModule().renderHtml(...args),
  renderLetterHtml,
  close,
};
