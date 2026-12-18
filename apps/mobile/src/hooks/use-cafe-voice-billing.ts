import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Linking } from 'react-native';
import { Audio } from 'expo-av';
import * as FileSystem from 'expo-file-system';
import * as Speech from 'expo-speech';
import * as SecureStore from 'expo-secure-store';
import { ApiError } from '@gumasta/mobile-api';
import { cafeApi } from '../lib/api';
import { unwrapData } from '../lib/unwrap';
import { ensureTeluguTtsVoice, pickBestVoice } from '../lib/tts-setup';
import {
  VOICE_FIXED_RECORDING_DEBUG,
  voiceDebugLog,
  voiceFixedRecordingMs,
} from '../lib/voice-debug-config';
import {
  CAFE_VOICE_STREAM_ENABLED,
  bindVoiceStreamSession,
  getCafeVoiceSocket,
  releaseCafeVoiceSocket,
  sendVoiceUtteranceStream,
  type CafeVoiceUtteranceResult,
} from '../lib/cafe-voice-stream';

export type CafeVoiceBillingStatus =
  | 'idle'
  | 'starting'
  | 'listening'
  | 'processing'
  | 'paused'
  | 'stopped'
  | 'review'
  | 'checkout'
  | 'payment'
  | 'success';

export type CafeVoiceFinalizedOrder = {
  orderId: string;
  orderNo: string;
  tokenNo: string | null;
  subtotal: number;
  tax: number;
  total: number;
  kots: Array<{ id: string; kotNo: string; station: string }>;
  lines: CafeVoiceDraftLine[];
  paymentRequired: boolean;
};

export type CafeVoicePayMode = 'CASH' | 'UPI';

export type CafeVoiceDraftLine = {
  menuItemId: string;
  itemName: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
};

export type CafeVoiceTranscriptEntry = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
};

export type CafeVoiceCandidate = {
  menuItemId: string;
  name: string;
  score: number;
};

const SESSION_KEY = 'cafe_voice_active_session_id';
const FINALIZE_CMD_KEY = (sid: string) => `cafe_voice_finalize_cmd_${sid}`;
const SETTLE_CMD_KEY = (sid: string) => `cafe_voice_settle_cmd_${sid}`;
const MAX_CHUNK_MS = 4800;
const MIN_CHUNK_MS = 950;
const SILENCE_END_MS = 480;
const METER_POLL_MS = 80;
/** Android often reports weak metering — use a lower bar */
const SPEECH_DB_THRESHOLD = -52;
const MIN_AUDIO_B64 = 4_000;
const POST_ERROR_COOLDOWN_MS = 2800;
/** Brief gap after TTS so speaker output is not captured by the mic. */
const POST_SPEAK_COOLDOWN_MS = 600;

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
  web: { mimeType: 'audio/webm', bitsPerSecond: 28000 },
};

function newCommandId() {
  return `cv-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

const MENU_HINT_MAX = 480;

function buildVoiceMenuHint(
  categories: Array<{
    items?: Array<{ name: string; isActive?: boolean }>;
  }>,
): string {
  const names: string[] = [];
  for (const cat of categories) {
    for (const item of cat.items ?? []) {
      if (item.isActive === false) continue;
      const n = item.name?.trim();
      if (n) names.push(n);
    }
  }
  return names.join(', ').slice(0, MENU_HINT_MAX);
}

export function useCafeVoiceBilling() {
  const [status, setStatus] = useState<CafeVoiceBillingStatus>('idle');
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [lines, setLines] = useState<CafeVoiceDraftLine[]>([]);
  const [subtotal, setSubtotal] = useState(0);
  const [tax, setTax] = useState(0);
  const [total, setTotal] = useState(0);
  const [candidates, setCandidates] = useState<CafeVoiceCandidate[]>([]);
  const [pendingQuery, setPendingQuery] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<CafeVoiceTranscriptEntry[]>([]);
  const [latestUserText, setLatestUserText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [micDenied, setMicDenied] = useState(false);
  const [finalizedOrder, setFinalizedOrder] = useState<CafeVoiceFinalizedOrder | null>(null);
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [payMethod, setPayMethod] = useState<CafeVoicePayMode>('CASH');
  const [lastSettleBill, setLastSettleBill] = useState<Record<string, unknown> | null>(null);

  const listenActiveRef = useRef(false);
  const pausedRef = useRef(false);
  const busyRef = useRef(false);
  const speakingRef = useRef(false);
  const sessionRef = useRef<string | null>(null);
  const listenCooldownUntilRef = useRef(0);
  const lastRecordingMetaRef = useRef({
    recordingDurationMs: 0,
    speechStarted: false,
    meteringWorks: false,
    fixedMode: false,
  });
  const candidatesRef = useRef<CafeVoiceCandidate[]>([]);
  const menuHintRef = useRef('');
  const streamReadyRef = useRef(false);
  const queueRef = useRef(Promise.resolve());
  const msgSeq = useRef(0);

  const pushTranscript = useCallback((role: 'user' | 'assistant', text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    msgSeq.current += 1;
    setTranscript((prev) => {
      const last = prev[prev.length - 1];
      if (last?.role === role && last.text === trimmed) return prev;
      return [...prev.slice(-12), { id: String(msgSeq.current), role, text: trimmed }];
    });
  }, []);

  const applyDraft = useCallback(
    (draft: {
      lines: CafeVoiceDraftLine[];
      subtotal: number;
      tax: number;
      total: number;
    }) => {
      setLines(draft.lines);
      setSubtotal(draft.subtotal);
      setTax(draft.tax);
      setTotal(draft.total);
    },
    [],
  );

  const applyFinalizePayload = useCallback(
    (data: {
      orderId: string;
      orderNo: string;
      tokenNo: string | null;
      subtotal: number;
      tax: number;
      total: number;
      paymentRequired: boolean;
      kots: Array<{ id: string; kotNo: string; station: string }>;
      lines?: CafeVoiceDraftLine[];
    }) => {
      const orderLines =
        data.lines ??
        lines.map((l) => ({ ...l, lineTotal: l.lineTotal }));
      setFinalizedOrder({
        orderId: data.orderId,
        orderNo: data.orderNo,
        tokenNo: data.tokenNo,
        subtotal: data.subtotal,
        tax: data.tax,
        total: data.total,
        kots: data.kots ?? [],
        lines: orderLines,
        paymentRequired: data.paymentRequired,
      });
      setSubtotal(data.subtotal);
      setTax(data.tax);
      setTotal(data.total);
      if (orderLines.length) setLines(orderLines);
    },
    [lines],
  );

  type RestoreResult =
    | { kind: 'none' }
    | { kind: 'active'; sessionId: string }
    | { kind: 'payment' | 'success'; sessionId: string };

  async function ensureFinalizeCommandId(sid: string): Promise<string> {
    const key = FINALIZE_CMD_KEY(sid);
    const existing = await SecureStore.getItemAsync(key);
    if (existing) return existing;
    const id = newCommandId();
    await SecureStore.setItemAsync(key, id);
    return id;
  }

  async function ensureSettleCommandId(sid: string): Promise<string> {
    const key = SETTLE_CMD_KEY(sid);
    const existing = await SecureStore.getItemAsync(key);
    if (existing) return existing;
    const id = newCommandId();
    await SecureStore.setItemAsync(key, id);
    return id;
  }

  const restoreStoredSession = useCallback(async (): Promise<RestoreResult> => {
    const stored = await SecureStore.getItemAsync(SESSION_KEY);
    if (!stored) return { kind: 'none' };
    try {
      const restored = unwrapData<{
        sessionId: string;
        status: string;
        orderId?: string | null;
        finalizedAt?: string | null;
        pendingQuery?: string | null;
        pendingCandidates?: CafeVoiceCandidate[];
        draft: { lines: CafeVoiceDraftLine[]; subtotal: number; tax: number; total: number };
      }>(await cafeApi.getVoiceSession(stored));
      sessionRef.current = restored.sessionId;
      setSessionId(restored.sessionId);
      if (restored.draft) applyDraft(restored.draft);
      setPendingQuery(restored.pendingQuery ?? null);
      const pc = restored.pendingCandidates ?? [];
      setCandidates(pc);
      candidatesRef.current = pc;

      if (restored.status === 'FINALIZED' && restored.orderId && restored.draft) {
        setFinalizedOrder({
          orderId: restored.orderId,
          orderNo: '',
          tokenNo: null,
          subtotal: restored.draft.subtotal,
          tax: restored.draft.tax,
          total: restored.draft.total,
          kots: [],
          lines: restored.draft.lines,
          paymentRequired: true,
        });
        return { kind: 'payment', sessionId: restored.sessionId };
      }
      if (restored.status === 'ACTIVE') {
        return { kind: 'active', sessionId: restored.sessionId };
      }
      await SecureStore.deleteItemAsync(SESSION_KEY);
      return { kind: 'none' };
    } catch {
      await SecureStore.deleteItemAsync(SESSION_KEY);
      return { kind: 'none' };
    }
  }, [applyDraft]);

  const speak = useCallback(async (text: string) => {
    if (!text.trim()) return;
    speakingRef.current = true;
    const voiceId = await pickBestVoice('te');
    await new Promise<void>((resolve) => {
      Speech.speak(text, {
        language: 'te-IN',
        voice: voiceId,
        rate: 0.92,
        onDone: () => resolve(),
        onStopped: () => resolve(),
        onError: () => resolve(),
      });
    });
    speakingRef.current = false;
    listenCooldownUntilRef.current = Math.max(
      listenCooldownUntilRef.current,
      Date.now() + POST_SPEAK_COOLDOWN_MS,
    );
  }, []);

  const createFreshVoiceSession = useCallback(async (): Promise<string> => {
    const created = unwrapData<{
      sessionId: string;
      draft: { lines: CafeVoiceDraftLine[]; subtotal: number; tax: number; total: number };
    }>(await cafeApi.createVoiceSession());
    sessionRef.current = created.sessionId;
    setSessionId(created.sessionId);
    await SecureStore.setItemAsync(SESSION_KEY, created.sessionId);
    if (created.draft) applyDraft(created.draft);
    return created.sessionId;
  }, [applyDraft]);

  const runCommand = useCallback(
    async (body: {
      commandId: string;
      action: string;
      spokenName?: string;
      menuItemId?: string;
      quantity?: number;
    }) => {
      let sid = sessionRef.current;
      if (!sid) sid = await createFreshVoiceSession();

      const payload = {
        sessionId: sid,
        commandId: body.commandId,
        action: body.action,
        ...(body.spokenName?.trim() ? { spokenName: body.spokenName.trim() } : {}),
        ...(body.menuItemId ? { menuItemId: body.menuItemId } : {}),
        ...(body.quantity != null && body.quantity > 0 ? { quantity: body.quantity } : {}),
      };

      const send = async () => {
        const res = await cafeApi.voiceCommand(payload);
        return unwrapData<{
          needsDisambiguation: boolean;
          candidates: CafeVoiceCandidate[];
          assistantReply?: string;
          success: boolean;
          draft: { lines: CafeVoiceDraftLine[]; subtotal: number; tax: number; total: number };
        }>(res);
      };

      let data: Awaited<ReturnType<typeof send>>;
      try {
        data = await send();
      } catch (e) {
        const stale =
          e instanceof ApiError &&
          (e.status === 400 || e.status === 404) &&
          /not active|not found|session/i.test(e.message);
        if (!stale) throw e;
        await SecureStore.deleteItemAsync(SESSION_KEY);
        sid = await createFreshVoiceSession();
        payload.sessionId = sid;
        data = await send();
      }

      if (!data?.draft) {
        throw new Error('Voice cart update failed — please try again');
      }
      applyDraft(data.draft);
      if (data.needsDisambiguation && data.candidates?.length) {
        setCandidates(data.candidates);
        candidatesRef.current = data.candidates;
      } else {
        setCandidates([]);
        candidatesRef.current = [];
        setPendingQuery(null);
      }
      const reply = data.assistantReply?.trim() ?? '';
      if (data.needsDisambiguation && reply) {
        pushTranscript('assistant', reply);
        await speak(reply);
      } else if (reply && !data.success) {
        pushTranscript('assistant', reply);
        await speak(reply);
      }
      return data;
    },
    [applyDraft, createFreshVoiceSession, pushTranscript, speak],
  );

  const enqueueCommand = useCallback(
    (fn: () => Promise<void>) => {
      queueRef.current = queueRef.current.then(fn).catch((e) => {
        setError(e instanceof Error ? e.message : 'Command failed');
      });
      return queueRef.current;
    },
    [],
  );

  const processTranscript = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      setLatestUserText(trimmed);
      pushTranscript('user', trimmed);
      setStatus('processing');

      const hasPending = candidatesRef.current.length > 0;
      const intentRes = await cafeApi.voiceIntent({
        transcript: trimmed,
        hasPendingCandidates: hasPending,
      });
      const intentData = unwrapData<{
        ignored: boolean;
        intent?: {
          action: string;
          spokenName?: string;
          quantity?: number;
          ordinalChoice?: number;
        };
      }>(intentRes);
      if (intentData.ignored) return;

      const intent = intentData.intent;
      if (!intent) return;

      let action = intent.action;
      let spokenName = intent.spokenName;
      let menuItemId: string | undefined;
      let quantity = intent.quantity;

      if (intent.ordinalChoice && candidatesRef.current.length) {
        const pick = candidatesRef.current[intent.ordinalChoice - 1];
        if (pick) {
          menuItemId = pick.menuItemId;
          action = 'ADD_ITEM';
          spokenName = undefined;
          quantity = quantity ?? 1;
        }
      }

      const commandId = newCommandId();
      await runCommand({
        commandId,
        action,
        spokenName,
        menuItemId,
        quantity,
      });
    },
    [pushTranscript, runCommand],
  );

  const applyUtteranceResult = useCallback(
    async (
      data: CafeVoiceUtteranceResult,
      recMeta: typeof lastRecordingMetaRef.current,
      audioBase64Length: number,
    ) => {
      const transcript = data.transcript?.trim() ?? '';
      const sttIgnored = Boolean(
        data.ignored && (data.sttReason || data.reason === 'no_speech' || !transcript),
      );
      voiceDebugLog({
        recordingDurationMs: recMeta.recordingDurationMs,
        audioBase64Length,
        speechStarted: recMeta.speechStarted,
        meteringWorks: recMeta.meteringWorks,
        fixedMode: recMeta.fixedMode,
        transcribeStarted: true,
        transcribeCompleted: true,
        stream: streamReadyRef.current,
        ignored: data.ignored,
        reason: data.ignored ? data.sttReason ?? data.reason ?? 'no_speech' : null,
        transcriptLength: transcript.length,
      });

      if (sttIgnored || (!transcript && data.ignored)) {
        listenCooldownUntilRef.current = Date.now() + POST_ERROR_COOLDOWN_MS;
        const reason = data.sttReason ?? data.reason;
        const msg =
          reason === 'stt_unavailable'
            ? 'Voice server setup లేదు. API లో OPENAI_API_KEY లేదా AI service (port 8000) configure చేయండి.'
            : reason === 'stt_error'
              ? 'Voice service error — API restart చేసి మళ్లీ try చేయండి.'
              : reason === 'noise'
                ? 'Background noise — మళ్లీ శాంతంగా మాట్లాడండి.'
                : 'వినిపించలేదు — mic దగ్గర నిలబడి “2 idli 1 vada” అని మాట్లాడండి.';
        pushTranscript('assistant', msg);
        await speak('మళ్లీ చెప్పండి.');
        return;
      }

      if (transcript) {
        setLatestUserText(transcript);
        pushTranscript('user', transcript);
      }

      if (data.ignored) return;

      if (!data.draft) {
        throw new Error('Voice cart update failed — please try again');
      }
      applyDraft(data.draft);
      if (data.needsDisambiguation && data.candidates?.length) {
        setCandidates(data.candidates);
        candidatesRef.current = data.candidates;
      } else {
        setCandidates([]);
        candidatesRef.current = [];
        setPendingQuery(null);
      }
      const reply = data.assistantReply?.trim() ?? '';
      const shouldPrompt =
        Boolean(reply) && (data.needsDisambiguation || data.success === false);
      if (shouldPrompt) {
        pushTranscript('assistant', reply);
        await speak(reply);
      }
    },
    [applyDraft, pushTranscript, speak],
  );

  const processAudio = useCallback(
    async (audioBase64: string) => {
      if (busyRef.current || speakingRef.current) return;
      busyRef.current = true;
      setStatus('processing');
      setError(null);
      const recMeta = lastRecordingMetaRef.current;
      voiceDebugLog({
        recordingDurationMs: recMeta.recordingDurationMs,
        audioBase64Length: audioBase64.length,
        speechStarted: recMeta.speechStarted,
        meteringWorks: recMeta.meteringWorks,
        fixedMode: recMeta.fixedMode,
        transcribeStarted: true,
        stream: streamReadyRef.current,
      });
      let transcribeOk = false;
      try {
        let sid = sessionRef.current;
        if (!sid) sid = await createFreshVoiceSession();

        const commandId = newCommandId();
        const utterancePayload = {
          sessionId: sid!,
          commandId,
          audioBase64,
          mimeType: 'audio/mp4',
          menuHint: menuHintRef.current || undefined,
          hasPendingCandidates: candidatesRef.current.length > 0,
        };

        const sendHttpUtterance = () => cafeApi.voiceUtterance(utterancePayload);

        let data: CafeVoiceUtteranceResult;
        try {
          if (CAFE_VOICE_STREAM_ENABLED && streamReadyRef.current) {
            data = await sendVoiceUtteranceStream(utterancePayload);
          } else {
            const utteranceRes = await sendHttpUtterance();
            data = unwrapData<CafeVoiceUtteranceResult>(utteranceRes);
          }
        } catch (e) {
          const stale =
            e instanceof ApiError &&
            (e.status === 400 || e.status === 404) &&
            /not active|not found|session/i.test(e.message);
          if (!stale) {
            if (CAFE_VOICE_STREAM_ENABLED && streamReadyRef.current) {
              streamReadyRef.current = false;
              const utteranceRes = await sendHttpUtterance();
              data = unwrapData<CafeVoiceUtteranceResult>(utteranceRes);
            } else throw e;
          } else {
            await SecureStore.deleteItemAsync(SESSION_KEY);
            sid = await createFreshVoiceSession();
            utterancePayload.sessionId = sid;
            if (CAFE_VOICE_STREAM_ENABLED && streamReadyRef.current) {
              await bindVoiceStreamSession(sid, menuHintRef.current);
              data = await sendVoiceUtteranceStream(utterancePayload);
            } else {
              const utteranceRes = await sendHttpUtterance();
              data = unwrapData<CafeVoiceUtteranceResult>(utteranceRes);
            }
          }
        }

        transcribeOk = true;
        await applyUtteranceResult(data, recMeta, audioBase64.length);
      } catch (e) {
        const isNetwork =
          e instanceof ApiError
            ? e.status === 0
            : e instanceof Error &&
              (e.message.includes('Cannot reach API') ||
                e.message.includes('Network request failed'));
        const apiStatus = e instanceof ApiError ? e.status : null;
        voiceDebugLog({
          recordingDurationMs: recMeta.recordingDurationMs,
          audioBase64Length: audioBase64.length,
          speechStarted: recMeta.speechStarted,
          meteringWorks: recMeta.meteringWorks,
          fixedMode: recMeta.fixedMode,
          transcribeStarted: true,
          transcribeCompleted: transcribeOk,
          ignored: true,
          reason: isNetwork ? 'network_error' : apiStatus ? `api_${apiStatus}` : 'command_error',
          transcriptLength: 0,
        });
        const msg = isNetwork
          ? 'Connection issue — please try again.'
          : e instanceof ApiError
            ? e.message
            : e instanceof Error
              ? e.message
              : 'Voice command failed — please try again.';
        setError(msg);
        pushTranscript('assistant', msg);
        await speak('మళ్లీ చెప్పండి.');
      } finally {
        busyRef.current = false;
        if (listenActiveRef.current && !pausedRef.current && !speakingRef.current) {
          setStatus('listening');
        }
      }
    },
    [applyUtteranceResult, createFreshVoiceSession, pushTranscript, speak],
  );

  const recordChunk = useCallback(async (): Promise<string | null> => {
    if (speakingRef.current) return null;
    const rec = new Audio.Recording();
    const chunkStarted = Date.now();
    let speechStarted = false;
    let meteringWorks = false;
    const fixedMode = VOICE_FIXED_RECORDING_DEBUG;
    try {
      await rec.prepareToRecordAsync(RECORD_OPTIONS);
      await rec.startAsync();

      if (fixedMode) {
        const fixedMs = voiceFixedRecordingMs();
        for (let elapsed = 0; elapsed < fixedMs; elapsed += METER_POLL_MS) {
          if (speakingRef.current || pausedRef.current) {
            await rec.stopAndUnloadAsync();
            lastRecordingMetaRef.current = {
              recordingDurationMs: Date.now() - chunkStarted,
              speechStarted: false,
              meteringWorks: false,
              fixedMode: true,
            };
            return null;
          }
          await sleep(METER_POLL_MS);
        }
        speechStarted = true;
      } else {
        let silenceMs = 0;
        for (let elapsed = 0; elapsed < MAX_CHUNK_MS; elapsed += METER_POLL_MS) {
          if (speakingRef.current || pausedRef.current) {
            await rec.stopAndUnloadAsync();
            lastRecordingMetaRef.current = {
              recordingDurationMs: Date.now() - chunkStarted,
              speechStarted,
              meteringWorks,
              fixedMode: false,
            };
            return null;
          }
          const st = await rec.getStatusAsync();
          if (st.isRecording && typeof st.metering === 'number') {
            meteringWorks = true;
            if (st.metering >= SPEECH_DB_THRESHOLD) {
              speechStarted = true;
              silenceMs = 0;
            } else if (speechStarted) {
              silenceMs += METER_POLL_MS;
              if (silenceMs >= SILENCE_END_MS && elapsed >= MIN_CHUNK_MS) break;
            }
          } else if (!meteringWorks && elapsed >= MIN_CHUNK_MS) {
            speechStarted = true;
          }
          await sleep(METER_POLL_MS);
        }
      }

      await rec.stopAndUnloadAsync();
      const recordingDurationMs = Date.now() - chunkStarted;
      const uri = rec.getURI();
      if (!uri) {
        lastRecordingMetaRef.current = {
          recordingDurationMs,
          speechStarted,
          meteringWorks,
          fixedMode,
        };
        return null;
      }
      if (!fixedMode) {
        if (!speechStarted && !meteringWorks) {
          speechStarted = true;
        }
        if (!speechStarted) {
          lastRecordingMetaRef.current = {
            recordingDurationMs,
            speechStarted: false,
            meteringWorks,
            fixedMode: false,
          };
          return null;
        }
      }
      const b64 = await FileSystem.readAsStringAsync(uri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      lastRecordingMetaRef.current = {
        recordingDurationMs,
        speechStarted: fixedMode || speechStarted,
        meteringWorks,
        fixedMode,
      };
      if (b64.length < MIN_AUDIO_B64) {
        voiceDebugLog({
          recordingDurationMs,
          audioBase64Length: b64.length,
          speechStarted,
          meteringWorks,
          fixedMode,
          transcribeStarted: false,
          ignored: true,
          reason: 'clip_too_short',
          transcriptLength: 0,
        });
        return null;
      }
      return b64;
    } catch {
      try {
        await rec.stopAndUnloadAsync();
      } catch {
        // ignore
      }
      lastRecordingMetaRef.current = {
        recordingDurationMs: Date.now() - chunkStarted,
        speechStarted,
        meteringWorks,
        fixedMode,
      };
      return null;
    }
  }, []);

  const listenLoop = useCallback(async () => {
    while (listenActiveRef.current) {
      if (Date.now() < listenCooldownUntilRef.current) {
        await sleep(200);
        continue;
      }
      if (pausedRef.current || busyRef.current || speakingRef.current) {
        await sleep(120);
        continue;
      }
      setStatus('listening');
      const audio = await recordChunk();
      if (!listenActiveRef.current) break;
      if (audio) {
        await enqueueCommand(() => processAudio(audio));
      }
    }
    if (!pausedRef.current) setStatus('idle');
  }, [enqueueCommand, processAudio, recordChunk]);

  const ensureMic = useCallback(async () => {
    const perm = await Audio.requestPermissionsAsync();
    if (!perm.granted) {
      setMicDenied(true);
      Alert.alert('Microphone permission required', 'Allow microphone for voice billing.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Open settings', onPress: () => void Linking.openSettings() },
      ]);
      return false;
    }
    setMicDenied(false);
    await Audio.setAudioModeAsync({
      allowsRecordingIOS: true,
      playsInSilentModeIOS: true,
      shouldDuckAndroid: true,
      playThroughEarpieceAndroid: false,
    });
    return true;
  }, []);

  const startBilling = useCallback(async () => {
    if (listenActiveRef.current) return;
    setStatus('starting');
    setError(null);
    const ok = await ensureMic();
    if (!ok) {
      setStatus('idle');
      return;
    }
    void ensureTeluguTtsVoice({ allowInstallPrompt: true });

    try {
      const menuRes = unwrapData<{ categories?: Array<{ items?: Array<{ name: string; isActive?: boolean }> }> }>(
        await cafeApi.menuBilling(),
      );
      menuHintRef.current = buildVoiceMenuHint(menuRes.categories ?? []);
      voiceDebugLog({ menuHintLength: menuHintRef.current.length });
    } catch {
      menuHintRef.current = '';
    }

    let sid = sessionRef.current;
    if (!sid) {
      const restored = await restoreStoredSession();
      if (restored.kind === 'payment') {
        setStatus('payment');
        return;
      }
      if (restored.kind === 'success') {
        setStatus('success');
        return;
      }
      if (restored.kind === 'active') sid = restored.sessionId;
    }
    if (!sid) {
      const created = unwrapData<{
        sessionId: string;
        draft: { lines: CafeVoiceDraftLine[]; subtotal: number; tax: number; total: number };
      }>(await cafeApi.createVoiceSession());
      sid = created.sessionId;
      if (created.draft) applyDraft(created.draft);
      await SecureStore.setItemAsync(SESSION_KEY, created.sessionId);
    }

    sessionRef.current = sid;
    setSessionId(sid);

    streamReadyRef.current = false;
    if (CAFE_VOICE_STREAM_ENABLED) {
      try {
        await getCafeVoiceSocket();
        await bindVoiceStreamSession(sid, menuHintRef.current);
        streamReadyRef.current = true;
        voiceDebugLog({ streamConnected: true, menuHintLength: menuHintRef.current.length });
      } catch (e) {
        voiceDebugLog({
          streamConnected: false,
          streamError: e instanceof Error ? e.message : 'connect_failed',
        });
      }
    }

    listenActiveRef.current = true;
    pausedRef.current = false;
    setStatus('listening');
    void listenLoop();
  }, [applyDraft, ensureMic, listenLoop, restoreStoredSession]);

  const runCheckoutFinalize = useCallback(async () => {
    const sid = sessionRef.current;
    if (!sid) throw new Error('No voice session');
    if (!lines.length) throw new Error('Cart is empty');
    setCheckoutBusy(true);
    setError(null);
    setStatus('checkout');
    try {
      const finalizeCommandId = await ensureFinalizeCommandId(sid);
      const res = await cafeApi.voiceFinalize(sid, {
        finalizeCommandId,
        orderType: 'TOKEN',
      });
      const data = unwrapData<
        CafeVoiceFinalizedOrder & {
          lines?: Array<{
            menuItemId: string;
            itemName: string;
            quantity: number;
            unitPrice: number;
            lineTotal: number;
          }>;
        }
      >(res.data);
      const mappedLines: CafeVoiceDraftLine[] = (data.lines ?? lines).map((l) =>
        'itemName' in l
          ? {
              menuItemId: l.menuItemId,
              itemName: l.itemName,
              quantity: l.quantity,
              unitPrice: l.unitPrice,
              lineTotal: l.lineTotal,
            }
          : l,
      );
      applyFinalizePayload({
        ...data,
        lines: mappedLines,
      });
      await SecureStore.deleteItemAsync(SETTLE_CMD_KEY(sid));
      setStatus(data.paymentRequired ? 'payment' : 'success');
      return data;
    } catch (e) {
      setStatus('review');
      const msg = e instanceof Error ? e.message : 'Could not create order';
      setError(msg);
      throw e;
    } finally {
      setCheckoutBusy(false);
    }
  }, [applyFinalizePayload, lines]);

  const runSettlePayment = useCallback(async () => {
    const sid = sessionRef.current;
    if (!sid) throw new Error('No voice session');
    setCheckoutBusy(true);
    setError(null);
    try {
      const settleCommandId = await ensureSettleCommandId(sid);
      const res = await cafeApi.voiceSettle(sid, {
        settleCommandId,
        method: payMethod,
      });
      const data = unwrapData<{
        bill?: Record<string, unknown>;
        tokenNo?: string | null;
      }>(res.data);
      if (!data.bill) throw new Error('Bill not generated');
      setLastSettleBill(data.bill);
      if (finalizedOrder && data.tokenNo) {
        setFinalizedOrder({ ...finalizedOrder, tokenNo: data.tokenNo });
      }
      setStatus('success');
      return data;
    } catch (e) {
      setStatus('payment');
      const msg = e instanceof Error ? e.message : 'Payment failed';
      setError(msg);
      throw e;
    } finally {
      setCheckoutBusy(false);
    }
  }, [finalizedOrder, payMethod]);

  const reloadSessionOnMount = useCallback(async () => {
    const restored = await restoreStoredSession();
    if (restored.kind === 'payment') setStatus('payment');
    else if (restored.kind === 'success') setStatus('success');
  }, [restoreStoredSession]);

  const pauseBilling = useCallback(() => {
    pausedRef.current = true;
    setStatus('paused');
  }, []);

  const resumeBilling = useCallback(() => {
    if (!listenActiveRef.current) return;
    pausedRef.current = false;
    setStatus('listening');
  }, []);

  const stopBilling = useCallback(() => {
    listenActiveRef.current = false;
    pausedRef.current = false;
    streamReadyRef.current = false;
    releaseCafeVoiceSocket();
    Speech.stop();
    speakingRef.current = false;
    setStatus('review');
  }, []);

  const undoLast = useCallback(() => {
    void enqueueCommand(async () => {
      setStatus('processing');
      try {
        await runCommand({ commandId: newCommandId(), action: 'UNDO' });
      } finally {
        if (listenActiveRef.current && !pausedRef.current) setStatus('listening');
        else if (status === 'review') setStatus('review');
      }
    });
  }, [enqueueCommand, runCommand, status]);

  const pickCandidate = useCallback(
    (menuItemId: string, name: string) => {
      void enqueueCommand(async () => {
        setStatus('processing');
        await runCommand({
          commandId: newCommandId(),
          action: 'ADD_ITEM',
          menuItemId,
          quantity: 1,
        });
        setCandidates([]);
        candidatesRef.current = [];
        if (listenActiveRef.current && !pausedRef.current) setStatus('listening');
      });
    },
    [enqueueCommand, runCommand],
  );

  const adjustQuantity = useCallback(
    (menuItemId: string, quantity: number) => {
      if (quantity < 1) return;
      void enqueueCommand(async () => {
        await runCommand({
          commandId: newCommandId(),
          action: 'UPDATE_QUANTITY',
          menuItemId,
          quantity,
        });
      });
    },
    [enqueueCommand, runCommand],
  );

  const removeLine = useCallback(
    (menuItemId: string) => {
      void enqueueCommand(async () => {
        await runCommand({
          commandId: newCommandId(),
          action: 'REMOVE_ITEM',
          menuItemId,
        });
      });
    },
    [enqueueCommand, runCommand],
  );

  const addMenuItem = useCallback(
    (menuItemId: string, quantity = 1) => {
      void enqueueCommand(async () => {
        await runCommand({
          commandId: newCommandId(),
          action: 'ADD_ITEM',
          menuItemId,
          quantity,
        });
      });
    },
    [enqueueCommand, runCommand],
  );

  useEffect(() => {
    void reloadSessionOnMount();
    return () => {
      listenActiveRef.current = false;
      Speech.stop();
    };
  }, [reloadSessionOnMount]);

  const paymentCartLines = useMemo(
    () =>
      (finalizedOrder?.lines ?? lines).map((l) => ({
        menuItemId: l.menuItemId,
        name: l.itemName,
        price: l.unitPrice,
        quantity: l.quantity,
      })),
    [finalizedOrder?.lines, lines],
  );

  return {
    status,
    sessionId,
    lines,
    subtotal,
    tax,
    total,
    candidates,
    pendingQuery,
    transcript,
    latestUserText,
    error,
    micDenied,
    startBilling,
    pauseBilling,
    resumeBilling,
    stopBilling,
    undoLast,
    pickCandidate,
    adjustQuantity,
    removeLine,
    addMenuItem,
    processTranscript,
    ensureMic,
    finalizedOrder,
    checkoutBusy,
    payMethod,
    setPayMethod,
    lastSettleBill,
    paymentCartLines,
    runCheckoutFinalize,
    runSettlePayment,
    reloadSessionOnMount,
  };
}
