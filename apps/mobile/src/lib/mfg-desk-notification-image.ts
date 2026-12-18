import { Asset } from 'expo-asset';
import * as FileSystem from 'expo-file-system';

const cache = new Map<number, string>();

/** Local file:// path for notification big-picture / iOS attachment. */
export async function resolveMfgNotifyImageFile(moduleId: number): Promise<string | null> {
  const hit = cache.get(moduleId);
  if (hit) {
    const info = await FileSystem.getInfoAsync(hit);
    if (info.exists) return hit;
  }
  try {
    const asset = Asset.fromModule(moduleId);
    await asset.downloadAsync();
    if (!asset.localUri) return null;
    const dest = `${FileSystem.cacheDirectory}mfg-notify-${asset.hash}.png`;
    const info = await FileSystem.getInfoAsync(dest);
    if (!info.exists) {
      await FileSystem.copyAsync({ from: asset.localUri, to: dest });
    }
    cache.set(moduleId, dest);
    return dest;
  } catch {
    return null;
  }
}
