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

---

# Offer Letter & Appointment Letter

Open http://localhost:3000/letters.html (tabs on top switch ID Card / Offer / Appointment).
A4 PDF with letterhead, colour bar on every page, page numbers, acceptance block and
**Annexure A** salary breakup (monthly + annual, CTC in words, indicative take-home).

Company name, colours and logo entered on the ID card page are reused automatically (same browser).

## Salary breakup (auto from annual CTC)
| Component | Rule (editable) |
|---|---|
| Basic | `basicPct` % of CTC (default 40) |
| HRA | `hraPct` % of Basic (40; use 50 for Delhi/Mumbai/Kolkata/Chennai) |
| Employer PF | 12% of Basic, capped ₹1,800/month when `pfCapped` |
| Gratuity | 4.81% of Basic |
| Special Allowance | balance of CTC |
| Take-home | Gross − employee PF − professional tax (₹200/mo above ₹20,000 gross) |

Need a custom structure? Pass `components: [{ label, annual }]` and the table uses exactly those.

## Batch / CLI
```bash
npm run letters -- offer scripts/sample-letter.json output
npm run letters -- appointment scripts/sample-letter.json output
```

## Code / API
```js
const { generateLetterPdf } = require('./lib/generator');
const pdf = await generateLetterPdf('offer', { candidateName: 'Ravi Kumar', designation: 'Developer', ctc: 900000 });
```
| Endpoint | Body | Returns |
|---|---|---|
| `POST /api/letter/:type/html` | `{ data }` | preview HTML (`type` = `offer` \| `appointment`) |
| `POST /api/letter/:type/pdf` | `{ data }` | A4 PDF |
| `POST /api/letter/salary` | `{ data }` | salary breakup JSON |

Fields: see `LETTER_DEFAULTS` in `lib/letters.js`. Company-specific terms go in
`workingHours`, `leavePolicy`, `noticeProbation`, `noticeConfirmed`, and `extraClauses`
(`Heading: text`, one per line — added as numbered clauses).

> The clause wording is a general Indian private-sector template. Have your HR / labour-law
> adviser review it once, especially for factory workers covered by Standing Orders or the
> Factories Act, before you start issuing letters.
