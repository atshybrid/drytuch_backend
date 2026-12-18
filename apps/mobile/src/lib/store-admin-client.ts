import * as SecureStore from 'expo-secure-store';
import { StoreAdminApi } from '@gumasta/mobile-api';
import { STORE_SLUG } from '../config';
import { storeApiClient } from './api';

const STORE_SLUG_KEY = 'gumasta_store_slug';

export async function persistStoreSlug(slug: string) {
  await SecureStore.setItemAsync(STORE_SLUG_KEY, slug);
}

export async function getPersistedStoreSlug(): Promise<string> {
  const saved = await SecureStore.getItemAsync(STORE_SLUG_KEY);
  return saved?.trim() || STORE_SLUG;
}

export async function clearPersistedStoreSlug() {
  await SecureStore.deleteItemAsync(STORE_SLUG_KEY);
}

export async function getStoreAdminApi(): Promise<StoreAdminApi> {
  const slug = await getPersistedStoreSlug();
  return new StoreAdminApi(storeApiClient, slug);
}
