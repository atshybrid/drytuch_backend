import * as FileSystem from 'expo-file-system';
import { Alert, Linking, Platform } from 'react-native';
import { API_BASE_URL } from '../config';
import { manufacturingApi, storage } from './api';
import { unwrapData } from './unwrap';

export type HrmLetterKind = 'offer' | 'appointment';

async function authDownloadHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {};
  const token = await storage.getAccessToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const tenantId = await storage.getSelectedTenantId();
  if (tenantId) headers['x-tenant-id'] = tenantId;
  return headers;
}

function branchQuery(retailBranchId?: string): string {
  return retailBranchId ? `?retailBranchId=${encodeURIComponent(retailBranchId)}` : '';
}

export type EmployeeLetterPreviewMeta = {
  html?: string;
  refNo?: string;
  status?: string;
  fileName?: string;
  missingFields?: Array<{ code: string; label: string }>;
  data?: Record<string, unknown>;
  employee?: { fullName?: string; employeeCode?: string };
};

/** Letter GET returns merged studio fields in `data` — do not recurse unwrapData (drops `html`). */
function letterPayloadFromResponse(payload: unknown): EmployeeLetterPreviewMeta {
  if (payload && typeof payload === 'object' && ('html' in payload || 'missingFields' in payload || 'letterType' in payload)) {
    return payload as EmployeeLetterPreviewMeta;
  }
  return unwrapData<EmployeeLetterPreviewMeta>(payload);
}

export async function fetchEmployeeLetterPreview(
  employeeId: string,
  letterType: HrmLetterKind,
  retailBranchId?: string,
): Promise<EmployeeLetterPreviewMeta> {
  const res = await manufacturingApi.hrmEmployeeLetter(employeeId, letterType, retailBranchId);
  const data = letterPayloadFromResponse(res.data);
  if (!data.html?.trim()) {
    throw new Error('Letter preview is empty — restart API and check employee HR data');
  }
  return data;
}

export async function fetchEmployeeLetterMeta(
  employeeId: string,
  letterType: HrmLetterKind,
  retailBranchId?: string,
): Promise<EmployeeLetterPreviewMeta> {
  const res = await manufacturingApi.hrmEmployeeLetter(employeeId, letterType, retailBranchId);
  return letterPayloadFromResponse(res.data);
}

/** Device PDF from server HTML (works when API Puppeteer PDF route fails). */
export async function buildEmployeeLetterPdfOnDevice(html: string, letterType: HrmLetterKind): Promise<string> {
  const Print = await import('expo-print');
  const { uri } = await Print.printToFileAsync({ html });
  const dest = `${FileSystem.cacheDirectory}letter-${letterType}-${Date.now()}.pdf`;
  await FileSystem.copyAsync({ from: uri, to: dest });
  return dest;
}

export async function openLocalPdfUri(fileUri: string): Promise<void> {
  if (Platform.OS === 'android') {
    const contentUri = await FileSystem.getContentUriAsync(fileUri);
    await Linking.openURL(contentUri);
    return;
  }
  await Linking.openURL(fileUri);
}

/** Server PDF when Puppeteer works; falls back to on-device print from HTML. */
export async function resolveEmployeeLetterPdfUri(
  employeeId: string,
  letterType: HrmLetterKind,
  html: string,
  retailBranchId?: string,
): Promise<string> {
  try {
    return await downloadEmployeeLetterPdf(employeeId, letterType, retailBranchId);
  } catch {
    return buildEmployeeLetterPdfOnDevice(html, letterType);
  }
}

export function promptEmployeeLetterActions(
  employeeId: string,
  letterType: HrmLetterKind,
  opts?: {
    employeeName?: string;
    retailBranchId?: string;
    onError?: (message: string) => void;
    onPreview?: () => void;
  },
) {
  const label = letterType === 'offer' ? 'Offer letter' : 'Appointment letter';
  const title = opts?.employeeName ? `${label} · ${opts.employeeName}` : label;
  Alert.alert(title, 'Uses employee profile and pay — update there if anything is missing.', [
    ...(opts?.onPreview ? [{ text: 'Preview', onPress: opts.onPreview }] : []),
    {
      text: 'Share PDF',
      onPress: () => {
        void shareEmployeeLetterPdf(employeeId, letterType, opts?.retailBranchId).catch((e) => {
          const msg = e instanceof Error ? e.message : 'Could not generate PDF';
          opts?.onError?.(msg);
        });
      },
    },
    { text: 'Cancel', style: 'cancel' },
  ]);
}

export async function downloadEmployeeLetterPdf(
  employeeId: string,
  letterType: HrmLetterKind,
  retailBranchId?: string,
): Promise<string> {
  const url = `${API_BASE_URL}/manufacturing/hrm/employees/${encodeURIComponent(employeeId)}/letters/${letterType}.pdf${branchQuery(retailBranchId)}`;
  const dest = `${FileSystem.cacheDirectory}letter-${letterType}-${employeeId}.pdf`;
  const result = await FileSystem.downloadAsync(url, dest, { headers: await authDownloadHeaders() });
  if (result.status < 200 || result.status >= 300) {
    throw new Error(`Could not download letter PDF (${result.status})`);
  }
  return result.uri;
}

export async function shareEmployeeLetterPdf(
  employeeId: string,
  letterType: HrmLetterKind,
  retailBranchId?: string,
  existingPdfUri?: string,
) {
  const Sharing = await import('expo-sharing');
  let uri = existingPdfUri;
  if (!uri) {
    try {
      uri = await downloadEmployeeLetterPdf(employeeId, letterType, retailBranchId);
    } catch {
      const meta = await fetchEmployeeLetterPreview(employeeId, letterType, retailBranchId);
      uri = await buildEmployeeLetterPdfOnDevice(meta.html!, letterType);
    }
  }
  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: letterType === 'offer' ? 'Offer letter PDF' : 'Appointment letter PDF',
      UTI: 'com.adobe.pdf',
    });
    return;
  }
  throw new Error(`PDF saved to ${uri}`);
}
