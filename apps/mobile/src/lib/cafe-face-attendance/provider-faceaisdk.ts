import type { CafeFaceAttendanceProvider } from './types';

/** Wire `@faceaisdk/react-native-face-sdk` here after `pnpm add` + native rebuild. */
export function createFaceAiSdkProvider(): CafeFaceAttendanceProvider {
  throw new Error(
    'Install @faceaisdk/react-native-face-sdk, run expo prebuild / expo run:android, then implement createFaceAiSdkProvider.',
  );
}
