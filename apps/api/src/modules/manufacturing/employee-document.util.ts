import { createReadStream, existsSync } from 'fs';
import { join } from 'path';
import { ManufactureEmployeeDocType } from '@gumasta/database';

export type EmployeeDocChecklistItem = {
  docType: ManufactureEmployeeDocType;
  label: string;
  required: boolean;
  supportsExpiry: boolean;
  hint?: string;
  /** Hidden on employee mobile app */
  employeeAppHidden?: boolean;
};

/** HR checklist — agreements stay web/HR only. */
export const EMPLOYEE_DOC_CHECKLIST: EmployeeDocChecklistItem[] = [
  {
    docType: ManufactureEmployeeDocType.PHOTO,
    label: 'Profile photo (ID card)',
    required: true,
    supportsExpiry: false,
    hint: 'Passport-style photo for ID card — not the face-attendance selfie.',
  },
  {
    docType: ManufactureEmployeeDocType.AADHAAR,
    label: 'Aadhaar',
    required: true,
    supportsExpiry: true,
  },
  {
    docType: ManufactureEmployeeDocType.PAN,
    label: 'PAN card',
    required: true,
    supportsExpiry: true,
  },
  {
    docType: ManufactureEmployeeDocType.BANK_ACCOUNT,
    label: 'Bank account proof',
    required: true,
    supportsExpiry: true,
  },
  {
    docType: ManufactureEmployeeDocType.AGREEMENT,
    label: 'Employment agreement',
    required: true,
    supportsExpiry: true,
    employeeAppHidden: true,
  },
];

export const MOBILE_EMPLOYEE_DOC_TYPES = new Set<ManufactureEmployeeDocType>([
  ManufactureEmployeeDocType.AADHAAR,
  ManufactureEmployeeDocType.PAN,
  ManufactureEmployeeDocType.BANK_ACCOUNT,
  ManufactureEmployeeDocType.PHOTO,
]);

export type EmployeeDocumentRow = {
  id: string;
  docType: ManufactureEmployeeDocType;
  title: string;
  fileUrl: string;
  fileName?: string | null;
  expiresAt?: Date | null;
  createdAt: Date;
};

export function isDocumentExpired(expiresAt?: Date | null, on = new Date()): boolean {
  if (!expiresAt) return false;
  const end = new Date(expiresAt);
  end.setHours(23, 59, 59, 999);
  return end.getTime() < on.getTime();
}

export function latestDocumentByType(
  documents: EmployeeDocumentRow[],
  docType: ManufactureEmployeeDocType,
): EmployeeDocumentRow | undefined {
  return documents
    .filter((d) => d.docType === docType)
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
}

export function profilePhotoUrlFromDocuments(documents: EmployeeDocumentRow[]): string | null {
  return latestDocumentByType(documents, ManufactureEmployeeDocType.PHOTO)?.fileUrl ?? null;
}

export function employeeDocumentUploadRoot(): string {
  return process.env.STORE_UPLOAD_DIR || join(process.cwd(), 'uploads');
}

export function resolveEmployeeDocumentDiskPath(fileUrl: string, uploadRoot = employeeDocumentUploadRoot()): string {
  const rel = fileUrl.trim().replace(/^\/?uploads\/?/i, '');
  return join(uploadRoot, rel);
}

export function mimeForEmployeeDocument(fileName?: string | null, fileUrl?: string | null): string {
  const hint = `${fileName ?? ''} ${fileUrl ?? ''}`.toLowerCase();
  if (hint.includes('.pdf')) return 'application/pdf';
  if (hint.includes('.png')) return 'image/png';
  if (hint.includes('.webp')) return 'image/webp';
  return 'image/jpeg';
}

export function openEmployeeDocumentReadStream(fileUrl: string) {
  const diskPath = resolveEmployeeDocumentDiskPath(fileUrl);
  if (!existsSync(diskPath)) {
    return null;
  }
  return createReadStream(diskPath);
}

export function buildDocumentChecklist(documents: EmployeeDocumentRow[]) {
  const now = new Date();
  return EMPLOYEE_DOC_CHECKLIST.map((item) => {
    const latest = latestDocumentByType(documents, item.docType);
    const expired = latest ? isDocumentExpired(latest.expiresAt, now) : false;
    let status: 'missing' | 'on_file' | 'expired' = 'missing';
    if (latest) status = expired ? 'expired' : 'on_file';
    return {
      ...item,
      status,
      latest: latest
        ? {
            id: latest.id,
            title: latest.title,
            fileUrl: latest.fileUrl,
            fileName: latest.fileName ?? null,
            expiresAt: latest.expiresAt?.toISOString().slice(0, 10) ?? null,
            uploadedAt: latest.createdAt.toISOString(),
          }
        : null,
    };
  });
}

export function documentsForEmployeeMobileApp(documents: EmployeeDocumentRow[]) {
  return documents
    .filter((d) => MOBILE_EMPLOYEE_DOC_TYPES.has(d.docType))
    .map((d) => ({
      id: d.id,
      docType: d.docType,
      title: d.title,
      expiresAt: d.expiresAt?.toISOString().slice(0, 10) ?? null,
      expired: isDocumentExpired(d.expiresAt),
      previewUrl: d.fileUrl,
    }));
}

export function maskAadhaar(value?: string | null): string | null {
  const digits = (value ?? '').replace(/\D/g, '');
  if (digits.length < 4) return value?.trim() || null;
  const last4 = digits.slice(-4);
  return `XXXX-XXXX-${last4}`;
}

export function maskPan(value?: string | null): string | null {
  const v = (value ?? '').trim().toUpperCase();
  if (v.length < 4) return v || null;
  return `${v.slice(0, 2)}•••••${v.slice(-1)}`;
}

export function maskBankAccount(value?: string | null): string | null {
  const digits = (value ?? '').replace(/\D/g, '');
  if (digits.length < 4) return value?.trim() || null;
  return `•••• ${digits.slice(-4)}`;
}

const AGREEMENT_NOTICE_DAYS = 45;

/** Show employment agreement expiry on employee app only when renewal is due soon. */
export function agreementExpiryNoticeForEmployee(
  agreementEndDate?: Date | string | null,
  withinDays = AGREEMENT_NOTICE_DAYS,
): { expiresAt: string; daysLeft: number } | null {
  if (!agreementEndDate) return null;
  const end = new Date(agreementEndDate);
  if (Number.isNaN(end.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  end.setHours(0, 0, 0, 0);
  const msPerDay = 86400000;
  const daysLeft = Math.ceil((end.getTime() - today.getTime()) / msPerDay);
  if (daysLeft > withinDays) return null;
  return {
    expiresAt: end.toISOString().slice(0, 10),
    daysLeft,
  };
}
