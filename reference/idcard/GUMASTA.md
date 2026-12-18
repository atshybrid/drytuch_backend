# ID Card Studio (reference)

Design source of truth: **`lib/template.js`** + **`lib/generator.js`**.

- Visual reference: `samples/front.jpg`, `samples/back.jpg`
- Card ID on print: `{child company}-{branch code}-{seq}` (not internal `EMP-…` code). Logic: `manufacturing-hrm-id-card-number.util.ts`
- Cursor rule: repo root `.cursor/rules/idcard-design.mdc`

When updating from a new zip: replace `lib/template.js` and `lib/generator.js` **unchanged**, refresh samples, then re-run:

```bash
cd apps/api && pnpm exec tsx scripts/id-card-preview.ts
cd apps/api && pnpm exec tsx scripts/id-card-export-test.ts   # needs Chrome — see below
```

**Puppeteer / Chrome:** `generator.js` reads `CHROME_PATH` (optional). Install bundled browser once:

```bash
cd apps/api && pnpm exec puppeteer browsers install chrome
# or export CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
```

Standalone dev server (optional): `npm install && npm start` in this folder → http://localhost:3000
