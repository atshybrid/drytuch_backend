import { normalizeVoiceMenuText } from './cafe-voice-normalize.util';

/** Common Whisper romanization mistakes at a Telugu cafe counter. */
const TOKEN_FIX: Record<string, string> = {
  idly: 'idli',
  idle: 'idli',
  idlee: 'idli',
  idlis: 'idli',
  wada: 'vada',
  vade: 'vada',
  wade: 'vada',
  vadai: 'vada',
  dosai: 'dosa',
  dosha: 'dosa',
  poori: 'puri',
  puri: 'poori',
  chai: 'tea',
  chay: 'tea',
};

/** Light cleanup after STT — keeps Telugu, fixes frequent English food spellings. */
export function normalizeCafeVoiceTranscript(transcript: string): string {
  const trimmed = transcript.trim();
  if (!trimmed) return trimmed;
  const tokens = trimmed.split(/\s+/);
  const fixed = tokens.map((tok) => {
    const norm = normalizeVoiceMenuText(tok);
    const latin = TOKEN_FIX[norm];
    if (latin) return latin;
    return tok;
  });
  return fixed.join(' ').replace(/\s+/g, ' ').trim();
}
