/**
 * Sample CR80 portrait ID card for print/PDF testing (no DB).
 * Run: pnpm --filter @gumasta/api exec tsx scripts/id-card-preview.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderEmployeeIdCardHtml } from '../src/modules/manufacturing/manufacturing-hrm-id-card.util';

const root = join(__dirname, '../../..');
const outDir = join(root, 'tmp');
const outFile = join(outDir, 'id-card-test.html');

async function main() {
  const verifyUrl =
    'https://cofoods.amoghnya.in/manufacturing/public/employee/00000000-0000-4000-8000-000000000003?v=demo';

  const demoLogoSvg =
    'data:image/svg+xml,' +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#0b3d28"/><text x="32" y="40" text-anchor="middle" font-family="system-ui,sans-serif" font-size="22" font-weight="800" fill="#ecfdf5">VH</text></svg>`,
    );

  const html = await renderEmployeeIdCardHtml({
  companyName: 'STAGING VEDIC HIVERY AP PVT LTD',
  companyTagline: 'Pure honey — farm to jar',
  logoUrl: demoLogoSvg,
  branchName: 'kesava',
  branchCode: 'NELLORE-2',
  fullName: 'MALAVYA',
  employeeCode: 'EMP-0003',
  designation: 'Branch Manager',
  department: 'Store & Inventory',
  mobile: '8686688966',
  companyPhone: '6305919042',
  companyAddress:
    'MODHERLA, OLD ASSESSMENT NO-1114, NEW ASSESSMENT NO-1114008680, KESAVA, NELLORE, ANDHRA PRADESH — 524313',
  issuedAt: '20 Sept 2026',
  validUntil: '20 Sept 2026',
  placementLabel: 'Retail outlet',
  orientation: 'vertical',
  qrVerifyUrl: verifyUrl,
  });

const toolbar = `<style>
@media screen {
  body { margin: 0; background: #e7e5e4; font-family: system-ui, sans-serif; }
  .bar { position: sticky; top: 0; z-index: 9; display: flex; gap: 10px; align-items: center; padding: 12px 16px; background: #1c1917; color: #fff; }
  .bar button { padding: 8px 16px; border-radius: 8px; border: none; background: #047857; color: #fff; font-weight: 600; cursor: pointer; }
  .wrap { padding: 24px; display: flex; justify-content: center; }
}
@media print { .bar { display: none !important; } }
</style>
<div class="bar">
  <strong>ID card test · CR80 portrait</strong>
  <button type="button" onclick="window.print()">Print / Save as PDF</button>
</div>
<div class="wrap">`;

const doc = html.replace(/<body>/i, `<body>${toolbar}`).replace(/<\/body>/i, '</div></body>');

mkdirSync(outDir, { recursive: true });
writeFileSync(outFile, doc, 'utf8');

console.log('');
console.log('ID card test file:');
console.log(outFile);
console.log('');
console.log(`file://${outFile}`);
console.log('');
console.log('HTTP: from repo root → python3 -m http.server 8765');
console.log('      → http://localhost:8765/tmp/id-card-test.html');
}

void main().catch((e) => {
  console.error(e);
  process.exit(1);
});
