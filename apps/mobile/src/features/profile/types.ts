export type ProfileDocKey = 'PHOTO' | 'AADHAAR' | 'PAN' | 'BANK_ACCOUNT';

export type ProfileDocStatus = 'missing' | 'on_file' | 'expired';

export type ProfileDocumentRow = {
  key: ProfileDocKey;
  label: string;
  status: ProfileDocStatus;
  maskedLine?: string | null;
  latestId?: string | null;
  fileUrl?: string | null;
  fileName?: string | null;
  expiresAt?: string | null;
  canRemove: boolean;
};

export type ProfileAttendanceMonth = {
  present: number;
  halfDay: number;
  leave: number;
  absent: number;
  paidDays: number;
  daysLogged: number;
};

export type ProfileScreenData = {
  fullName: string;
  employeeCode: string;
  roleLabel: string;
  branchChip: string;
  photoUrl: string | null;
  initials: string;
  mobile: string;
  mobileDisplay: string;
  contactName: string;
  documents: ProfileDocumentRow[];
  docsOnFile: number;
  docsTotal: number;
  attendance: ProfileAttendanceMonth;
  monthNetPay: number | null;
  agreementNotice: { expiresAt: string; daysLeft: number } | null;
};

export type UploadSource = 'camera' | 'gallery' | 'pdf';

export type ProfileNav = {
  attendance: () => void;
  salary: () => void;
  leave?: () => void;
};
