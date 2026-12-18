import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { embedIdCardAssetUrl } from './manufacturing-hrm-id-card-template.bridge';
import type { EmployeeIdCardInput } from './manufacturing-hrm-id-card.types';

function findRepoRoot(startDir: string): string {
  let dir = startDir;
  for (let i = 0; i < 8; i++) {
    if (existsSync(join(dir, 'reference', 'idcard', 'lib', 'letters.js'))) return dir;
    const parent = join(dir, '..');
    if (parent === dir) break;
    dir = parent;
  }
  throw new Error('reference/idcard/lib/letters.js not found');
}

const REPO_ROOT = findRepoRoot(__dirname);
const requireFromRepo = createRequire(join(REPO_ROOT, 'package.json'));

type LettersModule = {
  renderLetterHtml: (type: 'offer' | 'appointment', data: Record<string, unknown>) => string;
  computeSalary: (data: Record<string, unknown>) => Record<string, unknown>;
};

type GeneratorModule = {
  generateLetterPdf: (type: 'offer' | 'appointment', data: Record<string, unknown>) => Promise<Buffer | Uint8Array>;
};

function loadLettersModule(): LettersModule {
  return requireFromRepo(join(REPO_ROOT, 'reference', 'idcard', 'lib', 'letters.js')) as LettersModule;
}

function loadGeneratorModule(): GeneratorModule {
  return requireFromRepo(join(REPO_ROOT, 'reference', 'idcard', 'lib', 'generator.js')) as GeneratorModule;
}

export type HrmLetterType = 'offer' | 'appointment';

function formatLetterDate(d: Date = new Date()): string {
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
}

function guessSalutation(fullName: string): string {
  const first = fullName.trim().split(/\s+/)[0]?.toLowerCase() ?? '';
  const female = ['lakshmi', 'priya', 'sita', 'radha', 'anjali', 'niharika', 'prasanna', 'devi', 'kumari'];
  if (female.some((n) => first.includes(n))) return 'Ms.';
  return 'Mr.';
}

export function mapEmployeeToLetterStudioData(
  card: EmployeeIdCardInput,
  opts: {
    letterType: HrmLetterType;
    refNo: string;
    ctcAnnual: number;
    pfEnabled: boolean;
    noticePeriodDays?: number | null;
    overrides?: Record<string, unknown>;
  },
): Record<string, unknown> {
  const offerValid = new Date();
  offerValid.setDate(offerValid.getDate() + 14);

  const base: Record<string, unknown> = {
    orgName: card.companyName,
    orgTagline: card.companyTagline ?? '',
    orgAddress: card.companyAddress ?? '',
    orgPhone: card.companyPhone ?? '',
    orgEmail: card.companyEmail ?? '',
    orgWebsite: card.companyEmail ?? '',
    orgLogo: card.logoUrl ?? '',
    primaryColor: card.primaryColor ?? '#0b3d28',
    accentColor: card.accentColor ?? '#f59e0b',
    refNo: opts.refNo,
    letterDate: formatLetterDate(),
    salutation: guessSalutation(card.fullName),
    candidateName: card.fullName,
    candidateAddress: card.employeeAddress?.trim() ?? '',
    candidateEmail: card.email ?? '',
    employeeId: card.idCardDisplayNumber ?? card.employeeCode,
    designation: card.designation ?? '',
    department: card.department ?? '',
    reportingTo: card.designation ? `${card.department ?? 'Department'} head` : 'Reporting manager',
    workLocation: card.branchName ?? 'Hyderabad',
    employmentType: 'Full-time, permanent',
    joiningDate: card.issuedAt ?? formatLetterDate(),
    offerValidTill: formatLetterDate(offerValid),
    ctc: opts.ctcAnnual,
    basicPct: 40,
    hraPct: 40,
    pfEnabled: opts.pfEnabled,
    pfCapped: true,
    gratuityEnabled: true,
    ptMonthly: 200,
    showTakeHome: true,
    probationMonths: 6,
    noticeProbation: '15 days',
    noticeConfirmed: opts.noticePeriodDays ? `${opts.noticePeriodDays} days` : '60 days',
    signatoryName: card.signatoryName ?? 'Head – Human Resources',
    signatoryTitle: 'Head – Human Resources',
    signature: card.signatureUrl ?? '',
  };

  return { ...base, ...(opts.overrides ?? {}) };
}

export async function prepareLetterDataForRender(
  data: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const [orgLogo, signature] = await Promise.all([
    embedIdCardAssetUrl(String(data.orgLogo ?? '')),
    embedIdCardAssetUrl(String(data.signature ?? '')),
  ]);
  return { ...data, orgLogo, signature };
}

export async function renderEmployeeLetterHtml(
  letterType: HrmLetterType,
  data: Record<string, unknown>,
): Promise<string> {
  const { renderLetterHtml } = loadLettersModule();
  const prepared = await prepareLetterDataForRender(data);
  return renderLetterHtml(letterType, prepared);
}

export async function generateEmployeeLetterPdfBuffer(
  letterType: HrmLetterType,
  data: Record<string, unknown>,
): Promise<Buffer> {
  const { generateLetterPdf } = loadGeneratorModule();
  const prepared = await prepareLetterDataForRender(data);
  const raw = await generateLetterPdf(letterType, prepared);
  return Buffer.from(raw);
}

export function computeEmployeeLetterSalary(data: Record<string, unknown>) {
  const { computeSalary } = loadLettersModule();
  return computeSalary(data);
}

export function normalizeHrmLetterTypeParam(raw: string): HrmLetterType | null {
  const t = raw.trim().toLowerCase();
  if (t === 'offer' || t === 'appointment') return t;
  return null;
}
