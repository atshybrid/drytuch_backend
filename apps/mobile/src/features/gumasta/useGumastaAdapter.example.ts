// EXAMPLE ONLY. Cursor: wire to the app's REAL speech + backend. Keep the returned shape (GumastaProps).
// STT: expo-speech-recognition (or the app's existing Gemini Realtime / voice-billing pipeline). TTS: expo-speech or the model's audio.
import { useState } from 'react';
import type { GumastaProps, GumastaReply } from './types';
export function useGumastaAdapter(nav: any): GumastaProps {
  const [lang, setLang] = useState<'te' | 'en'>('te');
  return {
    branchName: 'Nani Honey', lang, onLangChange: setLang,
    suggestions: lang === 'te' ? ['Ee vaaram sales entha?', 'Rajesh ki entha due undi?', 'SB-2026-00008 bill chupinchu', 'Stock takkuva unna items?'] : ['How much did we sell this week?', 'How much does Rajesh owe?', 'Show bill SB-2026-00008', 'Which items are low on stock?'],
    listen: (onPartial, onLevel) => {
      // TODO start recognizer; call onPartial(liveText) and onLevel(0..1) from metering
      return { stop: async () => 'final transcript', cancel: () => {} };
    },
    ask: async (q): Promise<GumastaReply> => {
      // TODO POST q to your agent endpoint (tools: sales summary, customer ledger, bill lookup, stock). Map result -> GumastaReply (+ card).
      return { text: 'Last 7 days sales are **₹4,990** across **7 bills**.', followUps: ['Day wise'] };
    },
    speak: async (t) => { /* TODO Speech.speak(t) and resolve on done */ },
    onAction: (a) => { /* 'reminder' | 'ledger' | 'reprint' | 'share' | 'create_order' → existing flows */ },
    onBack: () => nav.goBack(),
  };
}
