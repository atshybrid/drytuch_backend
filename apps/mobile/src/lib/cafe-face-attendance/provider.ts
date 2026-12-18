import type { CafeFaceAttendanceProvider } from './types';

/**
 * On-device face SDK hook (FaceAISDK / VisionCamera pipeline).
 * Set `EXPO_PUBLIC_CAFE_FACE_SDK=faceaisdk` after native integration + `expo prebuild`.
 */
export function getCafeFaceAttendanceProvider(): CafeFaceAttendanceProvider | null {
  const mode = process.env.EXPO_PUBLIC_CAFE_FACE_SDK?.toLowerCase();
  if (mode === 'faceaisdk') {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const mod = require('./provider-faceaisdk') as { createFaceAiSdkProvider: () => CafeFaceAttendanceProvider };
      return mod.createFaceAiSdkProvider();
    } catch {
      return null;
    }
  }
  return null;
}
