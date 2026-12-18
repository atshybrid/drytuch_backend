# ID Card Studio (Node.js)

Front + back ID cards → live preview, print-exact PDF, 300 DPI JPG.

## Run
```bash
npm install          # downloads Chrome for Puppeteer
npm start            # http://localhost:3000
```
Already have Chrome? `PUPPETEER_SKIP_DOWNLOAD=1 npm install`, then `CHROME_PATH=/path/to/chrome npm start`.

## Sizes
CR80 portrait/landscape (54 × 85.6 mm, standard PVC), CR100, A7 badge, or custom mm.
Bleed: 0 for desktop PVC printers (Evolis, Zebra); 3 mm adds bleed + crop marks for print shops.

## Batch / CLI
```bash
npm run generate -- scripts/sample.json output --dpi 300
```
Writes `all-cards.pdf` (front, back, front, back…) and `<ID>-front.jpg` / `<ID>-back.jpg`.

## Use in your own app
```js
const { generatePdf, generateJpgs } = require('./lib/generator');
const pdf  = await generatePdf({ name: 'Ravi', idNumber: 'EMP-1', size: 'cr80-portrait' });
const jpgs = await generateJpgs([card1, card2], { dpi: 300 }); // [{ side, card, buffer }]
```

## API
| Endpoint | Body | Returns |
|---|---|---|
| `POST /api/html` | `{ data, side: 'front' \| 'back' }` | preview HTML |
| `POST /api/pdf`  | `{ data }` (object or array for batch) | PDF |
| `POST /api/jpg`  | `{ data, dpi }` | `{ images: [{ side, src }] }` |

Card fields: see `DEFAULTS` in `lib/template.js`. `extraFields` takes `Label: Value` lines.
Photo / logo / signature are data URLs. Layout lives in `lib/template.js` (all units in mm).
Batch PDFs should use one size for all cards.
