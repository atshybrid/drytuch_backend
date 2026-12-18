export type EmployeeDocType =
  | 'PHOTO'
  | 'AADHAAR'
  | 'PAN'
  | 'BANK_ACCOUNT'
  | 'AGREEMENT'
  | 'OFFER_LETTER'
  | 'EXPERIENCE_CERTIFICATE'
  | 'OTHER';

export type EmployeeDocChecklistDef = {
  docType: EmployeeDocType;
  label: string;
  required: boolean;
  supportsExpiry: boolean;
  hint?: string;
};

export const EMPLOYEE_KYC_CHECKLIST: EmployeeDocChecklistDef[] = [
  {
    docType: 'PHOTO',
    label: 'Profile photo',
    required: true,
    supportsExpiry: false,
    hint: 'Passport-style photo for ID card — not the face-attendance selfie.',
  },
  { docType: 'AADHAAR', label: 'Aadhaar', required: true, supportsExpiry: true },
  { docType: 'PAN', label: 'PAN card', required: true, supportsExpiry: true },
  { docType: 'BANK_ACCOUNT', label: 'Bank account proof', required: true, supportsExpiry: true },
  {
    docType: 'AGREEMENT',
    label: 'Employment agreement',
    required: true,
    supportsExpiry: true,
    hint: 'HR only — not shown on employee mobile app.',
  },
];

export const EMPLOYEE_EXTRA_DOC_TYPES: { value: EmployeeDocType; label: string }[] = [
  { value: 'OFFER_LETTER', label: 'Offer letter' },
  { value: 'EXPERIENCE_CERTIFICATE', label: 'Experience certificate' },
  { value: 'OTHER', label: 'Other' },
];

export type StoredEmployeeDoc = {
  id: string;
  docType: string;
  title: string;
  fileUrl: string;
  fileName?: string;
  expiresAt?: string | null;
  createdAt?: string;
};

export function docExpiryStatus(expiresAt?: string | null): 'none' | 'ok' | 'expired' | 'soon' {
  if (!expiresAt) return 'none';
  const end = new Date(expiresAt);
  end.setHours(23, 59, 59, 999);
  const now = new Date();
  if (end.getTime() < now.getTime()) return 'expired';
  const soon = new Date(now);
  soon.setDate(soon.getDate() + 45);
  if (end.getTime() <= soon.getTime()) return 'soon';
  return 'ok';
}

export function latestDocByType(docs: StoredEmployeeDoc[], docType: string): StoredEmployeeDoc | undefined {
  return docs
    .filter((d) => d.docType === docType)
    .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))[0];
}

export function buildChecklistRows(docs: StoredEmployeeDoc[]) {
  return EMPLOYEE_KYC_CHECKLIST.map((item) => {
    const latest = latestDocByType(docs, item.docType);
    const expiry = docExpiryStatus(latest?.expiresAt);
    const status =
      !latest ? 'missing' : expiry === 'expired' ? 'expired' : 'on_file';
    return { ...item, status, expiry, latest };
  });
}
