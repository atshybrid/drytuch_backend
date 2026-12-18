import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { manufacturingApi } from '../../lib/api';
import { employeeDocumentFileApiUrl } from '../../lib/employee-document-file-url';
import { resolvePublicUrl } from '../../lib/media-url';
import { unwrapData } from '../../lib/unwrap';
import type { DocType } from './types';

export type HrUploadSource = 'camera' | 'gallery' | 'pdf';

export type HrDocChecklistRow = {
  key: DocType;
  label: string;
  status: 'missing' | 'on_file' | 'expired';
  latestId: string | null;
  fileUrl: string | null;
  fileName: string | null;
  expiresAt: string | null;
  canRemove: boolean;
  hint?: string;
};

const UPLOAD_TITLES: Record<DocType, string> = {
  PHOTO: 'Profile photo (ID card)',
  AADHAAR: 'Aadhaar',
  PAN: 'PAN card',
  BANK_ACCOUNT: 'Bank account proof',
  OFFER_LETTER: 'Offer letter',
  AGREEMENT: 'Employment agreement',
  EXPERIENCE_CERTIFICATE: 'Experience certificate',
  OTHER: 'Document',
};

export function hrDocUploadTitle(docType: DocType): string {
  return UPLOAD_TITLES[docType] ?? docType;
}

export function mapHrDocumentChecklist(employee: Record<string, unknown> | null | undefined): HrDocChecklistRow[] {
  const rows = (employee?.documentChecklist as Array<Record<string, unknown>> | undefined) ?? [];
  if (rows.length) {
    return rows.map((item) => {
      const docType = String(item.docType ?? 'OTHER') as DocType;
      const latest = item.latest as Record<string, unknown> | null | undefined;
      const status = (item.status as HrDocChecklistRow['status']) ?? 'missing';
      const onFile = status === 'on_file' || status === 'expired';
      const latestId = latest?.id ? String(latest.id) : null;
      let fileUrl: string | null = null;
      if (onFile && latestId) {
        fileUrl = employeeDocumentFileApiUrl(latestId);
      } else if (onFile && latest?.fileUrl) {
        fileUrl = resolvePublicUrl(String(latest.fileUrl)) ?? null;
      }
      return {
        key: docType,
        label: String(item.label ?? hrDocUploadTitle(docType)),
        status,
        latestId,
        fileUrl,
        fileName: latest?.fileName ? String(latest.fileName) : null,
        expiresAt: latest?.expiresAt ? String(latest.expiresAt) : null,
        canRemove: docType !== 'PHOTO',
        hint: item.hint ? String(item.hint) : undefined,
      };
    });
  }
  return [];
}

export async function pickHrDocumentAsset(docType: DocType, source: HrUploadSource) {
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
      quality: 0.85,
    });
    if (picked.canceled || !picked.assets[0]?.uri) return null;
    const asset = picked.assets[0];
    return {
      uri: asset.uri,
      name: asset.fileName ?? `${docType.toLowerCase()}.jpg`,
      mimeType: asset.mimeType ?? 'image/jpeg',
    };
  }
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new Error('Allow photo access to upload.');
  const picked = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ImagePicker.MediaTypeOptions.Images,
    quality: docType === 'PHOTO' ? 0.85 : 0.75,
  });
  if (picked.canceled || !picked.assets[0]?.uri) return null;
  const asset = picked.assets[0];
  return {
    uri: asset.uri,
    name: asset.fileName ?? `${docType.toLowerCase()}.jpg`,
    mimeType: asset.mimeType ?? 'image/jpeg',
  };
}

export async function uploadHrEmployeeDocument(
  employeeId: string,
  docType: DocType,
  source: HrUploadSource,
  opts?: { expiresAt?: string },
) {
  const asset = await pickHrDocumentAsset(docType, source);
  if (!asset) return false;
  const up = await manufacturingApi.uploadHrmDocument({
    uri: asset.uri,
    name: asset.name,
    type: asset.mimeType,
  });
  const fileUrl = unwrapData<{ url?: string }>(up.data)?.url;
  if (!fileUrl) throw new Error('Upload failed');
  await manufacturingApi.hrmAddEmployeeDocument(employeeId, {
    docType,
    title: hrDocUploadTitle(docType),
    fileUrl,
    fileName: asset.name,
    ...(opts?.expiresAt ? { expiresAt: opts.expiresAt } : {}),
  });
  return true;
}
