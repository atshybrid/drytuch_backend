'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

type SpeechRecognitionResultList = {
  length: number;
  [index: number]: { isFinal: boolean; 0?: { transcript?: string } };
};

type SpeechRecognitionResultEvent = {
  resultIndex: number;
  results: SpeechRecognitionResultList;
};

type SpeechRecognitionInstance = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((ev: SpeechRecognitionResultEvent) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
};

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

function getSpeechRecognition(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as Window & {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function useMfgAgentVoice(opts: {
  onFinalTranscript: (text: string) => void;
  onInterim?: (text: string) => void;
  /** BCP-47 speech recognition language */
  recognitionLang?: string;
}) {
  const [listening, setListening] = useState(false);
  const [supported, setSupported] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const recRef = useRef<SpeechRecognitionInstance | null>(null);
  const onFinalRef = useRef(opts.onFinalTranscript);
  const onInterimRef = useRef(opts.onInterim);
  onFinalRef.current = opts.onFinalTranscript;
  onInterimRef.current = opts.onInterim;

  useEffect(() => {
    setSupported(Boolean(getSpeechRecognition()));
  }, []);

  const stop = useCallback(() => {
    try {
      recRef.current?.stop();
    } catch {
      /* already stopped */
    }
    setListening(false);
  }, []);

  const start = useCallback(() => {
    const Ctor = getSpeechRecognition();
    if (!Ctor) {
      setVoiceError('Voice input needs Chrome or Edge (Safari has limited support).');
      return;
    }
    setVoiceError(null);
    try {
      recRef.current?.stop();
    } catch {
      /* ignore */
    }
    const rec = new Ctor();
    rec.lang = opts.recognitionLang ?? 'te-IN';
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    rec.onresult = (ev) => {
      let interim = '';
      let final = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const r = ev.results[i];
        const t = r[0]?.transcript ?? '';
        if (r.isFinal) final += t;
        else interim += t;
      }
      const trimmedInterim = interim.trim();
      const trimmedFinal = final.trim();
      if (trimmedInterim && onInterimRef.current) onInterimRef.current(trimmedInterim);
      if (trimmedFinal) onFinalRef.current(trimmedFinal);
    };
    rec.onerror = (ev) => {
      const code = ev.error;
      if (code === 'not-allowed') {
        setVoiceError('Microphone blocked — allow mic for localhost in browser settings.');
      } else if (code !== 'aborted') {
        setVoiceError(`Voice error: ${code}`);
      }
      setListening(false);
    };
    rec.onend = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    try {
      rec.start();
    } catch {
      setVoiceError('Could not start microphone — try again.');
      setListening(false);
    }
  }, [opts.recognitionLang]);

  const speak = useCallback((text: string) => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const plain = text.replace(/[₹#*]/g, ' ').replace(/\s+/g, ' ').trim();
    const u = new SpeechSynthesisUtterance(plain.slice(0, 800));
    u.lang = /[\u0C00-\u0C7F]/.test(text) ? 'te-IN' : 'en-IN';
    u.rate = 1;
    window.speechSynthesis.speak(u);
  }, []);

  return { listening, supported, voiceError, start, stop, speak, clearError: () => setVoiceError(null) };
}
