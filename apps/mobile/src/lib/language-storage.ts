import * as SecureStore from 'expo-secure-store';

const KEY = 'gumasta_preferred_language';
const TTS_PROMPT_KEY = 'gumasta_tts_prompt_done';

export type AppLanguage = 'te' | 'hi' | 'en';

/** Default until voice billing detects and saves the user's language */
export const DEFAULT_APP_LANGUAGE: AppLanguage = 'te';

export function isAppLanguage(v: string | null | undefined): v is AppLanguage {
  return v === 'te' || v === 'hi' || v === 'en';
}

export async function getCachedLanguage(): Promise<AppLanguage | null> {
  const v = await SecureStore.getItemAsync(KEY);
  return isAppLanguage(v) ? v : null;
}

export async function setCachedLanguage(lang: AppLanguage) {
  await SecureStore.setItemAsync(KEY, lang);
}

export async function clearCachedLanguage() {
  await SecureStore.deleteItemAsync(KEY);
}

/** Prevent Android TTS installer from opening on every app launch */
export async function wasTtsPromptDone(): Promise<boolean> {
  return (await SecureStore.getItemAsync(TTS_PROMPT_KEY)) === '1';
}

export async function markTtsPromptDone() {
  await SecureStore.setItemAsync(TTS_PROMPT_KEY, '1');
}
