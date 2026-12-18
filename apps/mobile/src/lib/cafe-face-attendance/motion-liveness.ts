import * as FileSystem from 'expo-file-system';

/** Two frames ~450ms apart — rejects identical/static captures (photo held to camera). */
export async function assertMotionBetweenPhotos(uriA: string, uriB: string): Promise<void> {
  const [fpA, fpB] = await Promise.all([fingerprintFile(uriA), fingerprintFile(uriB)]);
  if (fpA === fpB) {
    throw new Error('Move slightly or blink — live face required (not a still photo).');
  }
}

async function fingerprintFile(uri: string): Promise<string> {
  const b64 = await FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  const len = await FileSystem.getInfoAsync(uri, { size: true });
  const size = len.exists && 'size' in len ? String(len.size) : '0';
  return `${size}:${b64.slice(0, 4096)}`;
}
