import { requireOptionalNativeModule } from 'expo';
import type { Lang } from '../features/gumasta/types';

type ResultEvent = {
  isFinal?: boolean;
  results?: Array<{ transcript?: string }>;
};

type VolumeEvent = { value?: number };

type SpeechNative = {
  isRecognitionAvailable: () => boolean;
  requestPermissionsAsync: () => Promise<{ granted: boolean }>;
  start: (options: Record<string, unknown>) => void;
  stop: () => void;
  abort: () => void;
  addListener: (event: string, listener: (payload: unknown) => void) => { remove: () => void };
};

const speechNative = requireOptionalNativeModule<SpeechNative>('ExpoSpeechRecognition');

export function isDeviceSttAvailable(): boolean {
  if (!speechNative) return false;
  try {
    return speechNative.isRecognitionAvailable();
  } catch {
    return false;
  }
}

const localeFor = (lang: Lang) => (lang === 'te' ? 'te-IN' : 'en-IN');

export type DeviceSttSession = {
  stop: () => Promise<string | null>;
  cancel: () => void;
};

/** On-device speech recognition with interim text (Google / Apple STT). */
export function startDeviceStt(
  lang: Lang,
  onPartial: (text: string) => void,
  onLevel: (n: number) => void,
): DeviceSttSession | null {
  const native = speechNative;
  if (!native || !isDeviceSttAvailable()) return null;

  let cancelled = false;
  let committed = '';
  let latestInterim = '';
  let stopResolve: ((t: string | null) => void) | null = null;

  const listeners: { remove: () => void }[] = [];

  const cleanup = () => {
    for (const l of listeners) l.remove();
    listeners.length = 0;
  };

  const emitPartial = () => {
    const t = `${committed}${latestInterim}`.trim();
    onPartial(t || (lang === 'te' ? 'Vintunna…' : 'Listening…'));
  };

  listeners.push(
    native.addListener('result', (event) => {
      const ev = event as ResultEvent;
      const piece = ev.results?.[0]?.transcript ?? '';
      if (ev.isFinal) {
        committed = `${committed}${piece}`.trim();
        if (committed) committed += ' ';
        latestInterim = '';
      } else {
        latestInterim = piece;
      }
      emitPartial();
    }),
  );

  listeners.push(
    native.addListener('volumechange', (event) => {
      const ev = event as VolumeEvent;
      const v = typeof ev.value === 'number' ? ev.value : 0;
      const n = Math.min(1, Math.max(0, (v + 2) / 12));
      onLevel(n);
    }),
  );

  listeners.push(
    native.addListener('end', () => {
      onLevel(0);
      if (stopResolve) {
        const t = `${committed}${latestInterim}`.trim();
        stopResolve(cancelled ? null : t || null);
        stopResolve = null;
      }
      cleanup();
    }),
  );

  listeners.push(
    native.addListener('error', () => {
      onLevel(0);
      if (stopResolve) {
        stopResolve(null);
        stopResolve = null;
      }
      cleanup();
    }),
  );

  void (async () => {
    try {
      const perm = await native.requestPermissionsAsync();
      if (!perm.granted || cancelled) return;
      native.start({
        lang: localeFor(lang),
        interimResults: true,
        maxAlternatives: 1,
        continuous: true,
        requiresOnDeviceRecognition: false,
        volumeChangeEventOptions: { enabled: true },
        androidIntentOptions: {
          EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS: 12000,
        },
      });
      emitPartial();
    } catch {
      // fall through — caller uses server transcribe fallback
    }
  })();

  return {
    stop: () =>
      new Promise((resolve) => {
        if (cancelled) {
          resolve(null);
          return;
        }
        stopResolve = resolve;
        try {
          native.stop();
        } catch {
          const t = `${committed}${latestInterim}`.trim();
          cleanup();
          resolve(t || null);
        }
      }),
    cancel: () => {
      cancelled = true;
      onLevel(0);
      try {
        native.abort();
      } catch {
        cleanup();
      }
    },
  };
}

export function abortDeviceStt() {
  if (!speechNative) return;
  try {
    speechNative.abort();
  } catch {
    // ignore
  }
}
