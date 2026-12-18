import type { AppLanguage } from './language-storage';
import { speakCafe, stopCafeSpeech } from './cafe-speak';

/** Manufacturing branch manager desk — Telugu / Hindi / English TTS (not Cafe app). */
export async function speakManufacturingDeskBriefing(
  text: string,
  lang?: AppLanguage,
): Promise<void> {
  await speakCafe(text, lang, { strong: true, fluent: true });
}

export function stopManufacturingDeskSpeech() {
  stopCafeSpeech();
}
