import { fetchStoreConfigForClient } from '@/lib/api/server';
import { storeFacts, type StoreFacts } from '@/lib/store-facts';

/** Store facts for server-rendered pages; falls back to neutral defaults. */
export async function serverStoreFacts(): Promise<StoreFacts> {
  const store = await fetchStoreConfigForClient().catch(() => null);
  return storeFacts(store);
}
