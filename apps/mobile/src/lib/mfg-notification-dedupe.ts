import * as SecureStore from 'expo-secure-store';

const PREFIX = 'mfg_notify_dedupe_';
const MIN_GAP_MS = 90_000;

type Stored = { fp: string; at: number };

function storeKey(dedupeKey: string, userId: string) {
  return `${PREFIX}${userId}_${dedupeKey}`;
}

/** Skip duplicate alerts for the same event fingerprint within ~90s. */
export async function shouldSkipMfgNotifyDedupe(
  userId: string,
  dedupeKey: string,
  fingerprint: string,
): Promise<boolean> {
  if (!userId || !dedupeKey) return false;
  try {
    const raw = await SecureStore.getItemAsync(storeKey(dedupeKey, userId));
    if (!raw) return false;
    const prev = JSON.parse(raw) as Stored;
    if (prev.fp !== fingerprint) return false;
    return Date.now() - prev.at < MIN_GAP_MS;
  } catch {
    return false;
  }
}

export async function markMfgNotifyDedupe(userId: string, dedupeKey: string, fingerprint: string) {
  if (!userId || !dedupeKey) return;
  try {
    const payload: Stored = { fp: fingerprint, at: Date.now() };
    await SecureStore.setItemAsync(storeKey(dedupeKey, userId), JSON.stringify(payload));
  } catch {
    /* ignore */
  }
}
