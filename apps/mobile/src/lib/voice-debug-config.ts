/** Dev-only voice billing diagnostics — never enabled in production builds. */
export const VOICE_FIXED_RECORDING_DEBUG =
  typeof __DEV__ !== 'undefined' &&
  __DEV__ &&
  process.env.EXPO_PUBLIC_VOICE_FIXED_RECORDING_DEBUG === 'true';

const FIXED_RECORD_MS = 3000;

export function voiceFixedRecordingMs(): number {
  return FIXED_RECORD_MS;
}

export function voiceDebugLog(fields: Record<string, string | number | boolean | null | undefined>) {
  if (typeof __DEV__ === 'undefined' || !__DEV__) return;
  console.log('VOICE_DEBUG', JSON.stringify(fields));
}
