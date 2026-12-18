import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Linking } from 'react-native';
import { Audio } from 'expo-av';
import * as FileSystem from 'expo-file-system';
import * as Speech from 'expo-speech';
import { manufacturingApi } from '../lib/api';
import { ensureTeluguTtsVoice, pickBestVoice } from '../lib/tts-setup';
import { unwrapData } from '../lib/unwrap';
import {
  defaultSessionState,
  isNoiseTranscript,
  runBillingConversation,
  type CatalogItem,
  type VoiceLang,
  type VoiceSessionState,
} from '../lib/voice-billing-local';

export type VoiceCartLine = {
  variantId: string;
  productName: string;
  quantity: number;
  rate: number;
};

export type ChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
};

export type AgentPhase = 'idle' | 'listening' | 'thinking' | 'speaking';

export type { VoiceLang, VoiceSessionState };

const MAX_CHUNK_MS = 3000;
const MIN_CHUNK_MS = 1000;
const SILENCE_END_MS = 450;
const METER_POLL_MS = 80;
const SPEECH_DB_THRESHOLD = -42;
const MIN_AUDIO_B64 = 6_000;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const RECORD_OPTIONS: Audio.RecordingOptions = {
  isMeteringEnabled: true,
  android: {
    extension: '.m4a',
    outputFormat: Audio.AndroidOutputFormat.MPEG_4,
    audioEncoder: Audio.AndroidAudioEncoder.AAC,
    sampleRate: 16000,
    numberOfChannels: 1,
    bitRate: 28000,
  },
  ios: {
    extension: '.m4a',
    outputFormat: Audio.IOSOutputFormat.MPEG4AAC,
    audioQuality: Audio.IOSAudioQuality.MEDIUM,
    sampleRate: 16000,
    numberOfChannels: 1,
    bitRate: 28000,
    linearPCMBitDepth: 16,
    linearPCMIsBigEndian: false,
    linearPCMIsFloat: false,
  },
  web: {
    mimeType: 'audio/webm',
    bitsPerSecond: 28000,
  },
};

const defaultSession = (): VoiceSessionState => defaultSessionState();

const speechLocale = (lang: VoiceLang) =>
  lang === 'te' ? 'te-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN';

type ParseResult = {
  transcript?: string;
  lines?: VoiceCartLine[];
  assistantReply?: string;
  paymentMode?: string;
  customerName?: string;
  customerMobile?: string;
  intent?: 'add_items' | 'confirm_bill' | 'clear_cart' | 'chat';
  language?: VoiceLang;
  sessionState?: VoiceSessionState;
  ignored?: boolean;
};

export function useVoiceAgent(opts: {
  warehouseId: string | undefined;
  catalog: CatalogItem[];
  catalogReady: boolean;
  enabled: boolean;
  /** When false, user must tap Start call (no auto mic / TTS on open). */
  autoStart?: boolean;
  preferredLanguage?: VoiceLang;
  onLanguageDetected?: (lang: VoiceLang) => void;
  onConfirmBill?: (
    lines: VoiceCartLine[],
    paymentMode: 'CASH' | 'UPI',
    customer: { name: string; mobile?: string },
  ) => Promise<void>;
}) {
  const [active, setActive] = useState(false);
  const [phase, setPhase] = useState<AgentPhase>('idle');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [lines, setLines] = useState<VoiceCartLine[]>([]);
  const [paymentMode, setPaymentMode] = useState<'CASH' | 'UPI'>('CASH');
  const [sessionState, setSessionState] = useState<VoiceSessionState>(defaultSession());
  const [customerName, setCustomerName] = useState('Walk-in customer');
  const [customerMobile, setCustomerMobile] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);

  const activeRef = useRef(false);
  const busyRef = useRef(false);
  const speakingRef = useRef(false);
  const msgId = useRef(0);
  const linesRef = useRef(lines);
  const messagesRef = useRef(messages);
  const sessionRef = useRef(sessionState);
  const catalogRef = useRef(opts.catalog);
  const langRef = useRef<VoiceLang>(opts.preferredLanguage ?? 'te');
  const voiceIdRef = useRef<string | undefined>(undefined);

  linesRef.current = lines;
  messagesRef.current = messages;
  sessionRef.current = sessionState;
  catalogRef.current = opts.catalog;
  langRef.current = sessionState.language;

  const pushMessage = useCallback((role: 'user' | 'assistant', text: string) => {
    msgId.current += 1;
    setMessages((prev) => {
      const next = [...prev, { id: String(msgId.current), role, text }];
      messagesRef.current = next;
      return next;
    });
  }, []);

  const speak = useCallback(async (text: string, lang?: VoiceLang) => {
    speakingRef.current = true;
    setPhase('speaking');
    const resolvedLang = lang ?? langRef.current;
    const locale = speechLocale(resolvedLang);
    voiceIdRef.current = await pickBestVoice(resolvedLang);
    await new Promise<void>((resolve) => {
      Speech.speak(text, {
        language: locale,
        voice: voiceIdRef.current,
        rate: 0.9,
        pitch: 1.0,
        onDone: () => resolve(),
        onStopped: () => resolve(),
        onError: () => resolve(),
      });
    });
    speakingRef.current = false;
    if (activeRef.current && !busyRef.current) setPhase('listening');
  }, []);

  const runLocalBilling = useCallback((transcript: string): ParseResult | null => {
    const catalog = catalogRef.current;
    if (!catalog.length) return null;
    if (isNoiseTranscript(transcript)) return { ignored: true };

    const convo = runBillingConversation(
      transcript,
      catalog,
      sessionRef.current,
      linesRef.current,
    );
    return {
      transcript: convo.transcript,
      customerName: convo.customerName,
      customerMobile: convo.customerMobile,
      paymentMode: convo.paymentMode,
      lines: convo.lines,
      assistantReply: convo.assistantReply,
      intent: convo.intent,
      language: convo.language,
      sessionState: convo.sessionState,
    };
  }, []);

  const retryPhrase = useCallback((lang: VoiceLang) => {
    if (lang === 'te') return 'బిల్ save avvaledu, malli try cheyandi.';
    if (lang === 'hi') return 'बिल सेव नहीं हुआ, फिर कोशिश करें।';
    return 'Bill could not be saved. Please try again.';
  }, []);

  const didntCatchPhrase = useCallback((lang: VoiceLang) => {
    if (lang === 'te') return 'అర్థం కాలేదు, మళ్ళీ చెప్పండి.';
    if (lang === 'hi') return 'समझ नहीं आया, फिर बोलें।';
    return "Didn't catch that — please repeat.";
  }, []);

  const mapApiParse = (data: {
    transcript?: string;
    customerName?: string;
    customerMobile?: string;
    paymentMode?: string;
    lines?: VoiceCartLine[];
    assistantReply?: string;
    intent?: ParseResult['intent'];
    language?: VoiceLang;
    sessionState?: VoiceSessionState;
    ignored?: boolean;
  }): ParseResult => ({
    transcript: data.transcript,
    customerName: data.customerName,
    customerMobile: data.customerMobile,
    paymentMode: data.paymentMode,
    lines: data.lines,
    assistantReply: data.assistantReply,
    intent: data.intent,
    language: data.language,
    sessionState: data.sessionState,
    ignored: data.ignored,
  });

  const applyParse = useCallback(
    async (data: ParseResult) => {
      if (data.ignored) {
        const msg = didntCatchPhrase(data.language ?? langRef.current);
        pushMessage('assistant', msg);
        await speak(msg, data.language ?? langRef.current);
        return;
      }

      const isBillConfirm = data.intent === 'confirm_bill';
      const lang = data.language ?? data.sessionState?.language ?? langRef.current;

      if (data.sessionState) {
        const nextSession = isBillConfirm
          ? { ...data.sessionState, stage: 'payment' as const }
          : data.sessionState;
        setSessionState(nextSession);
        sessionRef.current = nextSession;
        langRef.current = nextSession.language;
        opts.onLanguageDetected?.(nextSession.language);
      } else if (data.language) {
        langRef.current = data.language;
        opts.onLanguageDetected?.(data.language);
      }

      const userText = data.transcript?.trim();
      if (userText) pushMessage('user', userText);

      if (data.lines) {
        setLines(data.lines);
        linesRef.current = data.lines;
      }
      if (data.customerName) setCustomerName(data.customerName);
      if (data.customerMobile) setCustomerMobile(data.customerMobile);

      const pm = String(data.paymentMode ?? 'CASH');
      setPaymentMode(pm === 'UPI' ? 'UPI' : 'CASH');

      const replyText = data.assistantReply?.trim() || 'సరే.';
      pushMessage('assistant', replyText);
      await speak(replyText, lang);

      if (isBillConfirm && opts.onConfirmBill) {
        const cart = data.lines ?? linesRef.current;
        if (cart.length) {
          try {
            await opts.onConfirmBill(cart, pm === 'UPI' ? 'UPI' : 'CASH', {
              name: data.customerName ?? customerName,
              mobile: data.customerMobile ?? customerMobile,
            });
            const fresh = defaultSession();
            setSessionState(fresh);
            sessionRef.current = fresh;
            setLines([]);
            linesRef.current = [];
          } catch {
            const retrySession = {
              ...(data.sessionState ?? sessionRef.current),
              stage: 'payment' as const,
            };
            setSessionState(retrySession);
            sessionRef.current = retrySession;
            const failMsg = retryPhrase(lang);
            pushMessage('assistant', failMsg);
            await speak(failMsg, lang);
          }
        }
      }
    },
    [customerMobile, customerName, didntCatchPhrase, opts, pushMessage, retryPhrase, speak],
  );

  const ensureMic = useCallback(async () => {
    const perm = await Audio.requestPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Microphone required', 'Allow microphone for voice billing.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Open settings', onPress: () => void Linking.openSettings() },
      ]);
      return false;
    }
    await Audio.setAudioModeAsync({
      allowsRecordingIOS: true,
      playsInSilentModeIOS: true,
      shouldDuckAndroid: true,
      playThroughEarpieceAndroid: false,
    });
    return true;
  }, []);

  const recordChunk = useCallback(async (): Promise<string | null> => {
    const rec = new Audio.Recording();
    try {
      await rec.prepareToRecordAsync(RECORD_OPTIONS);
      await rec.startAsync();

      let peakDb = -160;
      let meteringSamples = 0;
      let speechStarted = false;
      let silenceMs = 0;

      for (let elapsed = 0; elapsed < MAX_CHUNK_MS; elapsed += METER_POLL_MS) {
        if (speakingRef.current) {
          await sleep(METER_POLL_MS);
          continue;
        }
        const status = await rec.getStatusAsync();
        if (status.isRecording && typeof status.metering === 'number') {
          meteringSamples += 1;
          const db = status.metering;
          if (db >= SPEECH_DB_THRESHOLD) {
            speechStarted = true;
            silenceMs = 0;
            peakDb = Math.max(peakDb, db);
          } else if (speechStarted) {
            silenceMs += METER_POLL_MS;
            if (silenceMs >= SILENCE_END_MS && elapsed >= MIN_CHUNK_MS) break;
          }
        }
        await sleep(METER_POLL_MS);
      }

      await rec.stopAndUnloadAsync();
      const uri = rec.getURI();
      if (!uri) return null;

      const b64 = await FileSystem.readAsStringAsync(uri, {
        encoding: FileSystem.EncodingType.Base64,
      });

      if (!speechStarted && meteringSamples > 0 && peakDb < SPEECH_DB_THRESHOLD) {
        return null;
      }
      if (meteringSamples === 0 && b64.length < MIN_AUDIO_B64) {
        return null;
      }

      return b64;
    } catch {
      try {
        await rec.stopAndUnloadAsync();
      } catch {
        // ignore
      }
      return null;
    }
  }, []);

  const processTranscript = useCallback(
    async (transcript: string) => {
      if (!opts.warehouseId) return;
      if (!catalogRef.current.length) {
        setError('Stock cache empty — wait for sync');
        return;
      }
      if (isNoiseTranscript(transcript)) {
        const msg = didntCatchPhrase(langRef.current);
        pushMessage('assistant', msg);
        await speak(msg);
        return;
      }

      try {
        const res = await manufacturingApi.parseVoiceBill({
          warehouseId: opts.warehouseId,
          transcript,
          sessionState: sessionRef.current,
          currentLines: linesRef.current,
          sessionHistory: messagesRef.current.slice(-8).map((m) => ({
            role: m.role,
            text: m.text,
          })),
        });
        const data = unwrapData<{
          transcript?: string;
          customerName?: string;
          customerMobile?: string;
          paymentMode?: string;
          lines?: VoiceCartLine[];
          assistantReply?: string;
          intent?: ParseResult['intent'];
          language?: VoiceLang;
          sessionState?: VoiceSessionState;
          ignored?: boolean;
        }>(res.data);
        await applyParse(mapApiParse(data));
      } catch (e) {
        const fallback = runLocalBilling(transcript);
        if (!fallback) {
          setError(e instanceof Error ? e.message : 'Voice parse failed');
          return;
        }
        await applyParse(fallback);
      }
    },
    [applyParse, didntCatchPhrase, opts.warehouseId, pushMessage, runLocalBilling, speak],
  );

  const processAudio = useCallback(
    async (audioBase64: string) => {
      if (!opts.warehouseId || busyRef.current) return;
      busyRef.current = true;
      setPhase('thinking');
      setError(null);

      try {
        const hint = catalogRef.current.map((c) => c.label).join(', ');
        const res = await manufacturingApi.transcribeVoiceBill({
          audioBase64,
          mimeType: 'audio/mp4',
          catalogHint: hint,
        });
        const data = unwrapData<{ transcript?: string; ignored?: boolean }>(res.data);
        if (data.ignored || !data.transcript?.trim()) {
          const msg = didntCatchPhrase(langRef.current);
          pushMessage('assistant', msg);
          await speak(msg, langRef.current);
          return;
        }

        await processTranscript(data.transcript.trim());
      } catch (e) {
        const raw = e instanceof Error ? e.message : 'Voice agent error';
        const msg = /too large|payload/i.test(raw)
          ? 'Audio too long — speak shorter'
          : raw;
        setError(msg);
        const sorry =
          langRef.current === 'te'
            ? 'క్షమించండి, అర్థం కాలేదు. మళ్లీ చెప్పండి.'
            : 'Sorry, please say again.';
        pushMessage('assistant', sorry);
        void speak(sorry);
      } finally {
        busyRef.current = false;
        if (activeRef.current && !speakingRef.current) setPhase('listening');
      }
    },
    [didntCatchPhrase, opts.warehouseId, processTranscript, pushMessage, speak],
  );

  const listenLoop = useCallback(async () => {
    while (activeRef.current) {
      if (busyRef.current || speakingRef.current) {
        await sleep(120);
        continue;
      }
      setPhase('listening');
      const audio = await recordChunk();
      if (!activeRef.current) break;
      if (audio) void processAudio(audio);
    }
    setPhase('idle');
  }, [processAudio, recordChunk]);

  const startSession = useCallback(async () => {
    if (!opts.warehouseId || !opts.catalogReady || activeRef.current) return;
    if (!catalogRef.current.length) {
      setError('No stock in cache — sync products first');
      return;
    }
    const ok = await ensureMic();
    if (!ok) return;

    void ensureTeluguTtsVoice({ allowInstallPrompt: true });

    activeRef.current = true;
    setActive(true);
    const lang = opts.preferredLanguage ?? 'te';
    const session = { ...defaultSession(), language: lang };
    setSessionState(session);
    sessionRef.current = session;
    langRef.current = lang;

    const greeting =
      lang === 'te'
        ? 'నమస్కారం! ఏ items బిల్లింగ్ కావాలో చెప్పండి. ఉదా: రెండు హనీ 250 గ్రామ్.'
        : lang === 'hi'
          ? 'नमस्ते! बिलिंग के लिए items बताइए।'
          : 'Hello! Tell me the items for billing.';
    pushMessage('assistant', greeting);
    void speak(greeting, lang);

    void listenLoop();
  }, [ensureMic, listenLoop, opts.catalogReady, opts.preferredLanguage, opts.warehouseId, pushMessage, speak]);

  const stopSession = useCallback(() => {
    activeRef.current = false;
    busyRef.current = false;
    setActive(false);
    Speech.stop();
    speakingRef.current = false;
    setPhase('idle');
  }, []);

  const sendText = useCallback(
    async (text: string) => {
      if (!text.trim() || busyRef.current) return;
      busyRef.current = true;
      setPhase('thinking');
      pushMessage('user', text.trim());
      try {
        await processTranscript(text.trim());
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not parse');
      } finally {
        busyRef.current = false;
        setPhase(activeRef.current ? 'listening' : 'idle');
      }
    },
    [processTranscript, pushMessage],
  );

  useEffect(() => {
    if (!opts.enabled || opts.autoStart === false) return;
    void startSession();
    return () => stopSession();
  }, [opts.enabled, opts.autoStart, opts.warehouseId, opts.catalogReady, startSession, stopSession]);

  useEffect(() => () => stopSession(), [stopSession]);

  return {
    active,
    phase,
    messages,
    lines,
    paymentMode,
    setPaymentMode,
    sessionState,
    customerName,
    customerMobile,
    error,
    startSession,
    stopSession,
    sendText,
  };
}
