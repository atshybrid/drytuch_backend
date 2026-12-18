import { useEffect } from 'react';
import { warmUpCafeTts } from '../lib/tts-setup';
import { refreshCafeTtsVoice } from '../lib/cafe-speak';
import { useAppLanguage } from '../lib/language-context';

/** Warm TTS engine on launch — never opens Android language download (voice billing prompts once). */
export function TtsBootstrap() {
  const { language } = useAppLanguage();

  useEffect(() => {
    if (language !== 'te') return;
    void warmUpCafeTts().then(() => {
      refreshCafeTtsVoice('te');
      refreshCafeTtsVoice('en');
    });
  }, [language]);

  return null;
}
