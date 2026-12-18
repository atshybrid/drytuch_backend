import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { embedPrintAssetUrl } from './manufacturing-print-media.util';
import type { EmployeeIdCardInput } from './manufacturing-hrm-id-card.types';

function findRepoRoot(startDir: string): string {
  let dir = startDir;
  for (let i = 0; i < 10; i++) {
    if (existsSync(join(dir, 'reference', 'idcard', 'lib', 'template.js'))) return dir;
    const parent = join(dir, '..');
    if (parent === dir) break;
    dir = parent;
  }
  throw new Error('reference/idcard/lib/template.js not found — unzip id-card-studio into reference/idcard');
}

let repoRoot: string | null = null;
function getRepoRoot(): string {
  if (!repoRoot) repoRoot = findRepoRoot(__dirname);
  return repoRoot;
}

function getRequireFromRepo() {
  return createRequire(join(getRepoRoot(), 'package.json'));
}

type StudioTemplateModule = {
  renderHtml: (data: Record<string, unknown>, side?: 'front' | 'back' | 'both') => Promise<string>;
};

type StudioGeneratorModule = {
  generatePdf: (data: Record<string, unknown> | Record<string, unknown>[]) => Promise<Buffer | Uint8Array>;
  generateJpgs: (
    data: Record<string, unknown>,
    opts?: { dpi?: number; quality?: number },
  ) => Promise<Array<{ side: string; card: number; buffer: Buffer }>>;
};

function loadTemplateModule(): StudioTemplateModule {
  const root = getRepoRoot();
  const modPath = join(root, 'reference', 'idcard', 'lib', 'template.js');
  return getRequireFromRepo()(modPath) as StudioTemplateModule;
}

function loadGeneratorModule(): StudioGeneratorModule {
  const root = getRepoRoot();
  const modPath = join(root, 'reference', 'idcard', 'lib', 'generator.js');
  return getRequireFromRepo()(modPath) as StudioGeneratorModule;
}

function formatPhone(m?: string): string {
  if (!m?.trim()) return '';
  const d = m.replace(/\D/g, '');
  if (d.length === 10) return `+91 ${d.slice(0, 5)} ${d.slice(5)}`;
  if (d.length === 12 && d.startsWith('91')) return `+91 ${d.slice(2, 7)} ${d.slice(7)}`;
  return m.trim();
}

/** Local uploads → data URL; remote http(s) → fetch; missing/fail → '' (template shows initials). */
export async function embedIdCardAssetUrl(url: string | undefined): Promise<string> {
  if (!url?.trim()) return '';
  const embedded = embedPrintAssetUrl(url);
  if (embedded?.startsWith('data:')) return embedded;

  const resolved = embedded ?? url.trim();
  if (resolved.startsWith('data:')) return resolved;
  if (!/^https?:\/\//i.test(resolved)) return '';

  try {
    const res = await fetch(resolved, { signal: AbortSignal.timeout(20_000) });
    if (!res.ok) return '';
    const buf = Buffer.from(await res.arrayBuffer());
    const ct = (res.headers.get('content-type') ?? 'image/jpeg').split(';')[0]?.trim() || 'image/jpeg';
    return `data:${ct};base64,${buf.toString('base64')}`;
  } catch {
    return '';
  }
}

/** Map Gumasta employee card payload → ID Card Studio `DEFAULTS` shape. Layout stays in template.js only. */
export function mapEmployeeToIdCardStudioData(input: EmployeeIdCardInput): Record<string, unknown> {
  const extraLines: string[] = [];
  if (input.branchName) {
    extraLines.push(`Work site: ${input.branchName}${input.branchCode ? ` · ${input.branchCode}` : ''}`);
  }
  if (input.placementLabel) extraLines.push(`Role type: ${input.placementLabel}`);
  if (input.extraFieldLines?.length) extraLines.push(...input.extraFieldLines);

  const emergency = [input.emergencyContact, formatPhone(input.emergencyMobile)].filter(Boolean).join(' · ');

  const orientation = input.orientation ?? 'vertical';
  const size = orientation === 'horizontal' ? 'cr80-landscape' : 'cr80-portrait';

  return {
    orgName: input.companyName,
    orgTagline: input.companyTagline ?? '',
    orgAddress: input.companyAddress ?? '',
    orgPhone: formatPhone(input.companyPhone) || '',
    orgWebsite: input.companyEmail ?? '',
    name: input.fullName,
    designation: input.designation ?? '',
    idNumber: input.idCardDisplayNumber?.trim() || input.employeeCode,
    department: input.department ?? '',
    bloodGroup: '',
    phone: formatPhone(input.mobile),
    email: input.email ?? '',
    dob: input.dateOfBirth ?? '',
    issueDate: input.issuedAt,
    validTill: input.validUntil ?? '',
    emergencyContact: emergency,
    holderAddress: '',
    extraFields: extraLines.join('\n'),
    terms: input.termsText ?? '',
    qrText: input.qrVerifyUrl ?? '',
    photo: input.photoUrl ?? '',
    orgLogo: input.logoUrl ?? '',
    signature: input.signatureUrl ?? '',
    primaryColor: input.primaryColor ?? '#0b3d28',
    accentColor: input.accentColor ?? '#f59e0b',
    size,
    bleed: 0,
  };
}

export async function prepareStudioDataForGenerator(
  input: EmployeeIdCardInput,
): Promise<Record<string, unknown>> {
  const base = mapEmployeeToIdCardStudioData(input);
  const [photo, orgLogo, signature] = await Promise.all([
    embedIdCardAssetUrl(input.photoUrl),
    embedIdCardAssetUrl(input.logoUrl),
    embedIdCardAssetUrl(input.signatureUrl),
  ]);
  return { ...base, photo, orgLogo, signature };
}

/** Renders front+back HTML using reference/idcard/lib/template.js unchanged. */
export async function renderEmployeeIdCardHtml(input: EmployeeIdCardInput): Promise<string> {
  const { renderHtml } = loadTemplateModule();
  const data = await prepareStudioDataForGenerator(input);
  return renderHtml(data, 'both');
}

export async function generateEmployeeIdCardPdfBuffer(
  input: EmployeeIdCardInput | EmployeeIdCardInput[],
): Promise<Buffer> {
  const { generatePdf } = loadGeneratorModule();
  if (Array.isArray(input)) {
    const studioList = await Promise.all(input.map(prepareStudioDataForGenerator));
    const raw = await generatePdf(studioList);
    return Buffer.from(raw);
  }
  const studio = await prepareStudioDataForGenerator(input);
  const raw = await generatePdf(studio);
  return Buffer.from(raw);
}

export async function generateEmployeeIdCardJpgs(
  input: EmployeeIdCardInput,
  opts?: { dpi?: number; quality?: number },
): Promise<Array<{ side: 'front' | 'back'; card: number; buffer: Buffer }>> {
  const { generateJpgs } = loadGeneratorModule();
  const studio = await prepareStudioDataForGenerator(input);
  const rows = await generateJpgs(studio, opts);
  return rows.map((r) => ({
    side: r.side as 'front' | 'back',
    card: r.card,
    buffer: Buffer.isBuffer(r.buffer) ? r.buffer : Buffer.from(r.buffer),
  }));
}
