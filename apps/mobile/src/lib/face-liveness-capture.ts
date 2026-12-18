import * as FileSystem from 'expo-file-system';

export type LivenessStep = 'center' | 'left' | 'right';

export const LIVENESS_PROMPTS: Record<LivenessStep, string> = {
  center: 'Look straight at the camera',
  left: 'Slowly turn your head left',
  right: 'Slowly turn your head right',
};

/** Rough motion check between two JPEG file URIs (blocks static photo replay). */
export async function frameMotionScore(uriA: string, uriB: string): Promise<number> {
  const a = await FileSystem.readAsStringAsync(uriA, { encoding: FileSystem.EncodingType.Base64 });
  const b = await FileSystem.readAsStringAsync(uriB, { encoding: FileSystem.EncodingType.Base64 });
  const len = Math.min(a.length, b.length);
  if (len < 100) return 0;
  let diff = 0;
  const step = Math.max(1, Math.floor(len / 400));
  for (let i = 0; i < len; i += step) {
    if (a[i] !== b[i]) diff += 1;
  }
  return diff / Math.floor(len / step);
}

export async function validateLivenessFrames(uris: string[]): Promise<void> {
  if (uris.length < 3) throw new Error('Complete all face poses');
  const m1 = await frameMotionScore(uris[0], uris[1]);
  const m2 = await frameMotionScore(uris[1], uris[2]);
  if (m1 < 0.006 && m2 < 0.006) {
    throw new Error('Turn your head left and right between photos, then try again');
  }
}

/** Camera JPEG from takePictureAsync — ready for multipart upload (no extra native module). */
export async function prepareFaceUploadUri(uri: string): Promise<{ uri: string; name: string; type: string }> {
  return { uri, name: `face-${Date.now()}.jpg`, type: 'image/jpeg' };
}
