import TextRecognition from '@react-native-ml-kit/text-recognition';
import { extractOdometerCandidatesFromText } from './fleet-odometer-parse';

function normalizePhotoUri(path: string): string {
  if (path.startsWith('file://') || path.startsWith('content://')) return path;
  return `file://${path}`;
}

/** Google ML Kit on-device OCR (no network). */
export async function recognizeOdometerWithMlKit(
  photoPath: string,
  lastKnownKm?: number,
): Promise<{ text: string; candidates: number[] }> {
  const uri = normalizePhotoUri(photoPath);
  const result = await TextRecognition.recognize(uri);
  const text = result.text?.trim() ?? '';
  const candidates = extractOdometerCandidatesFromText(text, lastKnownKm);
  return { text, candidates };
}
