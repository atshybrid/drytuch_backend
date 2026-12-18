import { useCallback, useState } from 'react';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { manufacturingApi } from '../../lib/api';
import { employeeDocumentFileApiUrl } from '../../lib/employee-document-file-url';
import { resolvePublicUrl } from '../../lib/media-url';
import { formatInr, monthStart, todayIso } from '../../lib/format';
import { unwrapData } from '../../lib/unwrap';

type HrmSelfDocApi = {
  hrmAddMyEmployeeDocument: (body: Record<string, unknown>) => Promise<unknown>;
  hrmDeleteMyEmployeeDocument: (docId: string) => Promise<unknown>;
  hrmGetMyEmployeeDocument: (docId: string) => Promise<unknown>;
};

const hrmSelfApi = manufacturingApi as typeof manufacturingApi & HrmSelfDocApi;

function unwrapPayload<T>(res: { data?: unknown } & Partial<T>): T {
  if (res.data != null) return unwrapData<T>(res.data);
  return res as T;
}
import type {
  ProfileDocKey,
  ProfileDocumentRow,
  ProfileScreenData,
  UploadSource,
} from './types';

type ChecklistRow = {
  docType: string;
  label: string;
  status: string;
  latest?: {
    id?: string;
    fileUrl?: string | null;
    fileName?: string | null;
    expiresAt?: string | null;
  } | null;
};

type MeEmployee = {
  fullName?: string;
  employeeCode?: string;
  designationName?: string | null;
  branchStaffRole?: string | null;
  profilePhotoUrl?: string | null;
  mobile?: string | null;
  aadhaarMasked?: string | null;
  panMasked?: string | null;
  bankMasked?: string | null;
  primaryRetailBranch?: { code?: string; name?: string } | null;
  agreementNotice?: { expiresAt: string; daysLeft: number } | null;
  attendanceMonth?: {
    fullDays?: number;
    halfDays?: number;
    leaveDays?: number;
    absentDays?: number;
    paidDays?: number;
  };
  documentChecklist?: ChecklistRow[];
  kycDocuments?: Array<{ id?: string; docType?: string; previewUrl?: string | null }>;
};

const DOC_ORDER: ProfileDocKey[] = ['PHOTO', 'AADHAAR', 'PAN', 'BANK_ACCOUNT'];

const UPLOAD_LABELS: Record<ProfileDocKey, string> = {
  PHOTO: 'Profile photo',
  AADHAAR: 'Aadhaar scan',
  PAN: 'PAN card',
  BANK_ACCOUNT: 'Bank proof',
};

function formatRole(emp: MeEmployee): string {
  const parts = [emp.designationName, emp.branchStaffRole?.replace(/_/g, ' ')].filter(Boolean);
  return parts[0] ?? 'Branch staff';
}

function branchChip(branch: MeEmployee['primaryRetailBranch']): string {
  if (!branch?.code) return branch?.name?.trim() ?? '';
  const slug = (branch.name ?? '').trim().split(/\s+/)[0]?.toLowerCase() ?? '';
  return slug ? `${branch.code}-${slug}` : String(branch.code);
}

function formatMobileDisplay(m: string): string {
  const d = m.replace(/\D/g, '');
  if (d.length === 10) return `${d.slice(0, 5)} ${d.slice(5)}`;
  return m;
}

function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function maskedForDoc(key: ProfileDocKey, emp: MeEmployee): string | null {
  if (key === 'AADHAAR') return emp.aadhaarMasked ?? null;
  if (key === 'PAN') return emp.panMasked ?? null;
  if (key === 'BANK_ACCOUNT') return emp.bankMasked ?? null;
  return null;
}

function kycFileFor(
  emp: MeEmployee,
  key: ProfileDocKey,
  latestId?: string | null,
): string | null {
  const kyc = emp.kycDocuments ?? [];
  if (latestId) {
    const match = kyc.find((k) => k.id === latestId && k.docType === key);
    if (match?.previewUrl) return resolvePublicUrl(match.previewUrl) ?? null;
  }
  const byType = kyc.filter((k) => k.docType === key);
  const url = byType[0]?.previewUrl;
  return url ? resolvePublicUrl(url) ?? null : null;
}

function mapDocuments(emp: MeEmployee): ProfileDocumentRow[] {
  const byType = new Map((emp.documentChecklist ?? []).map((c) => [c.docType, c]));
  return DOC_ORDER.map((key) => {
    const row = byType.get(key);
    const status = (row?.status ?? 'missing') as ProfileDocumentRow['status'];
    const onFile = status === 'on_file' || status === 'expired';
    const latestId = row?.latest?.id ?? null;
    let fileUrl: string | null = null;
    if (onFile) {
      if (latestId) {
        fileUrl = employeeDocumentFileApiUrl(latestId);
      } else {
        fileUrl =
          resolvePublicUrl(row?.latest?.fileUrl) ??
          kycFileFor(emp, key, latestId) ??
          (key === 'PHOTO' ? resolvePublicUrl(emp.profilePhotoUrl) ?? null : null);
      }
    }
    return {
      key,
      label: row?.label ?? UPLOAD_LABELS[key],
      status,
      maskedLine: onFile ? maskedForDoc(key, emp) : null,
      latestId,
      fileUrl,
      fileName: onFile ? row?.latest?.fileName ?? null : null,
      expiresAt: row?.latest?.expiresAt ?? null,
      canRemove: key !== 'PHOTO',
    };
  });
}

function mapEmployeeToProfile(emp: MeEmployee, monthNetPay: number | null): ProfileScreenData {
  const att = emp.attendanceMonth ?? {};
  const recorded =
    (att.fullDays ?? 0) + (att.halfDays ?? 0) + (att.leaveDays ?? 0) + (att.absentDays ?? 0);
  const documents = mapDocuments(emp);
  const docsOnFile = documents.filter((d) => d.status !== 'missing').length;
  const name = emp.fullName?.trim() || 'Employee';
  const mobile = emp.mobile?.trim() || '';

  return {
    fullName: name,
    employeeCode: emp.employeeCode?.trim() || '—',
    roleLabel: formatRole(emp),
    branchChip: branchChip(emp.primaryRetailBranch),
    photoUrl: resolvePublicUrl(emp.profilePhotoUrl) ?? null,
    initials: initialsFromName(name),
    mobile,
    mobileDisplay: mobile ? formatMobileDisplay(mobile) : '—',
    contactName: name.toUpperCase(),
    documents,
    docsOnFile,
    docsTotal: DOC_ORDER.length,
    attendance: {
      present: att.fullDays ?? 0,
      halfDay: att.halfDays ?? 0,
      leave: att.leaveDays ?? 0,
      absent: att.absentDays ?? 0,
      paidDays: att.paidDays ?? 0,
      daysLogged: recorded,
    },
    monthNetPay,
    agreementNotice: emp.agreementNotice ?? null,
  };
}

async function pickAsset(key: ProfileDocKey, source: UploadSource) {
  if (source === 'pdf') {
    const picked = await DocumentPicker.getDocumentAsync({
      type: 'application/pdf',
      copyToCacheDirectory: true,
    });
    if (picked.canceled || !picked.assets[0]?.uri) return null;
    const asset = picked.assets[0];
    return {
      uri: asset.uri,
      name: asset.name ?? 'document.pdf',
      mimeType: asset.mimeType ?? 'application/pdf',
    };
  }
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) throw new Error('Allow camera access to take a photo.');
    const picked = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.8,
    });
    if (picked.canceled || !picked.assets[0]?.uri) return null;
    const asset = picked.assets[0];
    return {
      uri: asset.uri,
      name: asset.fileName ?? `${key.toLowerCase()}.jpg`,
      mimeType: asset.mimeType ?? 'image/jpeg',
    };
  }
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new Error('Allow photo access to upload documents.');
  const picked = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ImagePicker.MediaTypeOptions.Images,
    quality: 0.75,
  });
  if (picked.canceled || !picked.assets[0]?.uri) return null;
  const asset = picked.assets[0];
  return {
    uri: asset.uri,
    name: asset.fileName ?? `${key.toLowerCase()}.jpg`,
    mimeType: asset.mimeType ?? 'image/jpeg',
  };
}

export function useProfileAdapter() {
  const [data, setData] = useState<ProfileScreenData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<ProfileDocKey | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);

  const load = useCallback(async () => {
    try {
      const from = monthStart();
      const to = todayIso();
      const [meRes, compRes] = await Promise.all([
        manufacturingApi.hrmMyEmployee(),
        manufacturingApi.hrmMyCompensation(from, to).catch(() => null),
      ]);
      const meRaw = unwrapPayload<{ employee?: MeEmployee }>(meRes);
      const emp = meRaw.employee ?? null;
      if (!emp) {
        setData(null);
        return;
      }
      let monthNetPay: number | null = null;
      if (compRes) {
        const compRaw = unwrapPayload<{ summary?: { netPay?: number }; payroll?: { netPay?: number } }>(compRes);
        const net = compRaw.summary?.netPay ?? compRaw.payroll?.netPay;
        monthNetPay = typeof net === 'number' ? net : null;
      }
      setData(mapEmployeeToProfile(emp, monthNetPay));
    } catch {
      setData(null);
    } finally {
      setLoading(false);
      setRefreshing(false);
      setUploadProgress(0);
    }
  }, []);

  const upload = useCallback(
    async (key: ProfileDocKey, source: UploadSource) => {
      setUploadingKey(key);
      setUploadProgress(0.15);
      try {
        const asset = await pickAsset(key, source);
        if (!asset) return;
        setUploadProgress(0.45);
        const up = await manufacturingApi.uploadHrmDocument({
          uri: asset.uri,
          name: asset.name,
          type: asset.mimeType,
        });
        setUploadProgress(0.75);
        const upPayload = up.data != null ? unwrapData<{ url?: string }>(up.data) : (up as { url?: string });
        const fileUrl = upPayload.url;
        if (!fileUrl) throw new Error('Upload failed');
        await hrmSelfApi.hrmAddMyEmployeeDocument({
          docType: key,
          title: UPLOAD_LABELS[key],
          fileUrl,
          fileName: asset.name,
        });
        setUploadProgress(1);
        await load();
      } finally {
        setUploadingKey(null);
        setUploadProgress(0);
      }
    },
    [load],
  );

  const remove = useCallback(
    async (docId: string) => {
      await hrmSelfApi.hrmDeleteMyEmployeeDocument(docId);
      await load();
    },
    [load],
  );

  const fetchDocumentPreview = useCallback(async (row: ProfileDocumentRow) => {
    try {
      if (row.fileUrl) {
        return { fileUrl: row.fileUrl, fileName: row.fileName ?? null };
      }

      let docId = row.latestId;
      let fileName = row.fileName ?? null;

      if (!docId) {
        const meRes = await manufacturingApi.hrmMyEmployee();
        const emp = unwrapPayload<{ employee?: MeEmployee }>(meRes).employee;
        const cl = emp?.documentChecklist?.find((c) => c.docType === row.key);
        docId = cl?.latest?.id ?? null;
        fileName = cl?.latest?.fileName ?? fileName;
      }

      if (!docId) return null;
      return { fileUrl: employeeDocumentFileApiUrl(docId), fileName };
    } catch {
      return null;
    }
  }, []);

  return {
    data,
    loading,
    refreshing,
    uploadingKey,
    uploadProgress,
    load,
    upload,
    remove,
    fetchDocumentPreview,
    setRefreshing,
    formatSalaryHint: (net: number | null) => (net != null ? `Est. ${formatInr(net)}` : 'Payslips & incentives'),
  };
}
