import * as FileSystem from 'expo-file-system';
import { Alert } from 'react-native';
import { API_BASE_URL } from '../config';
import { manufacturingApi, storage } from './api';
import { unwrapData } from './unwrap';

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

/** Branch manager / HR — server Puppeteer PDF/JPG then share. */
export function promptEmployeeIdCardShare(
  employeeId: string,
  opts?: {
    employeeName?: string;
    retailBranchId?: string;
    onError?: (message: string) => void;
    onPreview?: () => void;
  },
) {
  const title = opts?.employeeName ? `ID card · ${opts.employeeName}` : 'Employee ID card';
  const previewBtn = opts?.onPreview
    ? [{ text: 'Preview', onPress: opts.onPreview }]
    : [];
  Alert.alert(title, 'Regenerates from latest profile photo and HR data.', [
    ...previewBtn,
    {
      text: 'PDF (print)',
      onPress: () => {
        void shareEmployeeIdCardPdf(employeeId, opts?.retailBranchId).catch((e) => {
          const msg = e instanceof Error ? e.message : 'Could not generate PDF';
          opts?.onError?.(msg);
        });
      },
    },
    {
      text: 'Verify QR only',
      onPress: () => {
        void shareEmployeeIdCardQr(employeeId, opts?.retailBranchId).catch((e) => {
          const msg = e instanceof Error ? e.message : 'Could not generate QR';
          opts?.onError?.(msg);
        });
      },
    },
    { text: 'Cancel', style: 'cancel' },
  ]);
}

export async function shareEmployeeIdCardQr(employeeId: string, retailBranchId?: string) {
  const Sharing = await import('expo-sharing');
  const res = await manufacturingApi.hrmEmployeeIdCard(employeeId, retailBranchId);
  const data = unwrapData<{ qrPngDataUrl?: string; employee?: { employeeCode?: string } }>(res.data);
  const dataUrl = data.qrPngDataUrl;
  if (!dataUrl?.startsWith('data:image')) throw new Error('QR not available');

  const base64 = dataUrl.replace(/^data:image\/\w+;base64,/, '');
  const dest = `${FileSystem.cacheDirectory}employee-qr-${data.employee?.employeeCode ?? employeeId}.png`;
  await FileSystem.writeAsStringAsync(dest, base64, { encoding: FileSystem.EncodingType.Base64 });
  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(dest, {
      mimeType: 'image/png',
      dialogTitle: 'Employee verify QR',
    });
    return;
  }
  throw new Error('Sharing not available on this device');
}

export async function shareEmployeeIdCardPdf(employeeId: string, retailBranchId?: string) {
  const Sharing = await import('expo-sharing');
  const url = `${API_BASE_URL}/manufacturing/hrm/employees/${encodeURIComponent(employeeId)}/id-card.pdf${branchQuery(retailBranchId)}`;
  const dest = `${FileSystem.cacheDirectory}id-${employeeId}.pdf`;
  const result = await FileSystem.downloadAsync(url, dest, { headers: await authDownloadHeaders() });
  if (result.status < 200 || result.status >= 300) {
    throw new Error(`Could not download ID card PDF (${result.status})`);
  }
  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(result.uri, {
      mimeType: 'application/pdf',
      dialogTitle: 'Employee ID card (CR80 PDF)',
      UTI: 'com.adobe.pdf',
    });
    return;
  }
  throw new Error(`PDF saved to ${result.uri}`);
}

export async function downloadEmployeeIdCardJpg(
  employeeId: string,
  side: 'front' | 'back',
  retailBranchId?: string,
  dpi = 300,
): Promise<string> {
  const q = new URLSearchParams({ side, dpi: String(dpi) });
  if (retailBranchId) q.set('retailBranchId', retailBranchId);
  const url = `${API_BASE_URL}/manufacturing/hrm/employees/${encodeURIComponent(employeeId)}/id-card.jpg?${q}`;
  const dest = `${FileSystem.cacheDirectory}id-${employeeId}-${side}.jpg`;
  const result = await FileSystem.downloadAsync(url, dest, { headers: await authDownloadHeaders() });
  if (result.status < 200 || result.status >= 300) {
    throw new Error(`Could not download ID card JPG (${result.status})`);
  }
  return result.uri;
}

export async function shareEmployeeIdCardJpg(
  employeeId: string,
  side: 'front' | 'back',
  retailBranchId?: string,
  dpi = 300,
) {
  const Sharing = await import('expo-sharing');
  const uri = await downloadEmployeeIdCardJpg(employeeId, side, retailBranchId, dpi);
  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(uri, {
      mimeType: 'image/jpeg',
      dialogTitle: `ID card ${side}`,
    });
    return;
  }
  throw new Error(`JPG saved to ${uri}`);
}
