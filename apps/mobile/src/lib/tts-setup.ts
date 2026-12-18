import { Linking, Platform } from 'react-native';
import * as Speech from 'expo-speech';
import { VoiceQuality } from 'expo-speech';
import { markTtsPromptDone, wasTtsPromptDone } from './language-storage';

type TtsVoice = { identifier: string; language: string; quality?: string; name?: string };

/** Wait for Android TTS engine + voice list (first speak was often default chip voice). */
export async function warmUpCafeTts(): Promise<void> {
  try {
    await Speech.getAvailableVoicesAsync();
    await new Promise((r) => setTimeout(r, 400));
    await Speech.getAvailableVoicesAsync();
  } catch {
    // ignore
  }
}

function normalizeTtsLocale(lang: string): string {
  return lang.replace(/_/g, '-').toLowerCase();
}

export function hasTeluguVoice(voices: TtsVoice[]): boolean {
  return voices.some((v) => {
    const lang = normalizeTtsLocale(v.language);
    return lang === 'te-in' || lang.startsWith('te-') || lang === 'te';
  });
}

type EnsureTtsOpts = {
  /** When false, never opens Android “Add a language” (use on app launch / kitchen TTS). */
  allowInstallPrompt?: boolean;
};

/** Ensure Telugu TTS is available; optional one-time Android voice-data installer. */
export async function ensureTeluguTtsVoice(opts?: EnsureTtsOpts): Promise<boolean> {
  const allowInstallPrompt = opts?.allowInstallPrompt ?? false;
  try {
    let voices = await Speech.getAvailableVoicesAsync();
    if (!hasTeluguVoice(voices)) {
      await warmUpCafeTts();
      voices = await Speech.getAvailableVoicesAsync();
    }
    if (hasTeluguVoice(voices)) {
      await markTtsPromptDone();
      return true;
    }

    if (Platform.OS === 'android' && allowInstallPrompt && !(await wasTtsPromptDone())) {
      await markTtsPromptDone();
      try {
        await Linking.sendIntent('android.speech.tts.engine.INSTALL_TTS_DATA');
      } catch {
        // Do not use CHECK_TTS_DATA — it re-opens language settings on many devices.
      }
    }
    return false;
  } catch {
    return false;
  }
}

function voiceQualityScore(v: TtsVoice, locale: string): number {
  const id = v.identifier.toLowerCase();
  const lang = v.language.toLowerCase();
  let s = lang === locale ? 0 : lang.startsWith(locale.split('-')[0]) ? 3 : 20;

  if (v.quality === VoiceQuality.Enhanced) s -= 15;

  // Prefer Google / neural (less robotic on Android)
  if (id.includes('google') || id.includes('com.google.android.tts')) s -= 12;
  if (id.includes('wavenet') || id.includes('neural') || id.includes('network')) s -= 8;
  if (id.includes('premium') || id.includes('enhanced') || id.includes('high')) s -= 5;

  // Avoid legacy chip voices
  if (id.includes('pico') || id.includes('espeak')) s += 15;
  if (id.includes('samsung') && id.includes('locale')) s += 10;
  if (id.includes('robot') || id.includes('synthetic') || id.includes('compact')) s += 8;
  if (id.includes('local') && !id.includes('google')) s += 4;

  return s;
}

export async function pickBestVoice(lang: 'te' | 'hi' | 'en'): Promise<string | undefined> {
  const locale = lang === 'te' ? 'te-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN';
  const prefix = locale.split('-')[0];
  try {
    const voices = await Speech.getAvailableVoicesAsync();
    const ranked = voices
      .filter((v) => v.language.startsWith(prefix) || v.language === locale)
      .sort((a, b) => voiceQualityScore(a, locale) - voiceQualityScore(b, locale));
    return ranked[0]?.identifier;
  } catch {
    return undefined;
  }
}
