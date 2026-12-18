/**
 * Puppeteer PDF + JPG export smoke test (no DB).
 * Run: cd apps/api && pnpm exec tsx scripts/id-card-export-test.ts
 * Requires Chrome/Puppeteer (CHROME_PATH optional).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  generateEmployeeIdCardJpgs,
  generateEmployeeIdCardPdfBuffer,
} from '../src/modules/manufacturing/manufacturing-hrm-id-card-template.bridge';
import type { EmployeeIdCardInput } from '../src/modules/manufacturing/manufacturing-hrm-id-card.types';

const root = join(__dirname, '../../..');
const outDir = join(root, 'tmp');

const demoLogoSvg =
  'data:image/svg+xml,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#0b3d28"/><text x="32" y="40" text-anchor="middle" font-family="system-ui,sans-serif" font-size="22" font-weight="800" fill="#ecfdf5">VH</text></svg>`,
  );

const sample: EmployeeIdCardInput = {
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
  validUntil: '20 Sept 2028',
  placementLabel: 'Retail outlet',
  orientation: 'vertical',
  qrVerifyUrl: 'https://cofoods.amoghnya.in/manufacturing/public/employee/demo?v=test',
};

async function main() {
  mkdirSync(outDir, { recursive: true });

  const pdf = await generateEmployeeIdCardPdfBuffer(sample);
  const pdfPath = join(outDir, 'id-card-test.pdf');
  writeFileSync(pdfPath, pdf);

  const jpgs = await generateEmployeeIdCardJpgs(sample, { dpi: 300 });
  const front = jpgs.find((j) => j.side === 'front' && j.card === 0);
  const back = jpgs.find((j) => j.side === 'back' && j.card === 0);
  if (!front || !back) throw new Error('Expected front and back JPG from generator');

  const frontPath = join(outDir, 'id-card-test-front.jpg');
  const backPath = join(outDir, 'id-card-test-back.jpg');
  writeFileSync(frontPath, front.buffer);
  writeFileSync(backPath, back.buffer);

  console.log('');
  console.log('Wrote:');
  console.log(' ', pdfPath, `(${pdf.length} bytes)`);
  console.log(' ', frontPath, `(${front.buffer.length} bytes)`);
  console.log(' ', backPath, `(${back.buffer.length} bytes)`);
  console.log('');
}

void main().catch((e) => {
  console.error(e);
  process.exit(1);
});
