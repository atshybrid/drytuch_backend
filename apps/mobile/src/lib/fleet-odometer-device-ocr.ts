import { manufacturingApi } from './api';
import { fleetOdometerPersistPhotoUri } from './fleet-odometer-capture-service';
import { extractOdometerCandidatesFromText } from './fleet-odometer-parse';
import { recognizeOdometerWithMlKit } from './fleet-odometer-on-device-ocr';
import { unwrapData } from './unwrap';

export type DeviceOcrResult = {
  text: string;
  candidates: number[];
  hint?: string;
  engine?: string;
};

/** After scan: local ML Kit first; cloud OCR only if local finds no km options. */
export async function recognizeOdometerForManagerPick(
  uri: string,
  lastKnownKm?: number,
): Promise<DeviceOcrResult> {
  try {
    const local = await recognizeOdometerWithMlKit(uri, lastKnownKm);
    if (local.candidates.length > 0) {
      return {
        text: local.text,
        candidates: local.candidates,
        engine: 'mlkit',
      };
    }
    if (local.text.trim()) {
      const fromText = extractOdometerCandidatesFromText(local.text, lastKnownKm);
      if (fromText.length > 0) {
        return { text: local.text, candidates: fromText, engine: 'mlkit' };
      }
    }
  } catch {
    /* fall through */
  }

  return recognizeOdometerFromCloud(uri, lastKnownKm);
}

async function recognizeOdometerFromCloud(
  uri: string,
  lastKnownKm?: number,
): Promise<DeviceOcrResult> {
  const fields: Record<string, string> = {};
  if (lastKnownKm != null && lastKnownKm > 0) fields.lastKnownKm = String(lastKnownKm);

  const uploadUri = await fleetOdometerPersistPhotoUri(uri);
  const res = await manufacturingApi.fleetPreviewOdometerOcr(
    { uri: uploadUri, name: 'odometer-live.jpg', type: 'image/jpeg' },
    fields,
  );
  const data = unwrapData<{
    ocrRawPreview?: string;
    ocrCandidates?: number[];
    ocrHint?: string;
    ocrEngine?: string;
  }>(res.data);
  const text = data.ocrRawPreview ?? '';
  const fromApi = (data.ocrCandidates ?? []).filter((n) => n > 0);
  const candidates = fromApi.length
    ? fromApi
    : extractOdometerCandidatesFromText(text, lastKnownKm);
  return {
    text,
    candidates,
    hint: data.ocrHint,
    engine: data.ocrEngine ?? 'api',
  };
}

/** @deprecated Use recognizeOdometerForManagerPick */
export async function recognizeOdometerFromPhotoUri(
  uri: string,
  lastKnownKm?: number,
): Promise<DeviceOcrResult> {
  return recognizeOdometerForManagerPick(uri, lastKnownKm);
}
