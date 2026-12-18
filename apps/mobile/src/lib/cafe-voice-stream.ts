import { Platform } from 'react-native';
import { API_ORIGIN } from '../config';
import { storage } from './api';
import { io, type VoiceIoSocket } from './socket-io-client.mobile';

export const CAFE_VOICE_STREAM_ENABLED =
  process.env.EXPO_PUBLIC_CAFE_VOICE_STREAM !== 'false';

/** iOS can pulse WAV/PCM to Gemini Live; Android uses socket + AAC utterance. */
export const CAFE_VOICE_LIVE_PCM =
  CAFE_VOICE_STREAM_ENABLED &&
  process.env.EXPO_PUBLIC_CAFE_VOICE_LIVE_PCM !== 'false' &&
  Platform.OS === 'ios';

export type CafeVoiceUtteranceResult = {
  transcript?: string;
  ignored?: boolean;
  reason?: string;
  sttReason?: string;
  success?: boolean;
  needsDisambiguation?: boolean;
  candidates?: Array<{ menuItemId: string; name: string; score: number }>;
  assistantReply?: string;
  draft?: {
    lines: Array<{
      menuItemId: string;
      itemName: string;
      quantity: number;
      unitPrice: number;
      lineTotal: number;
    }>;
    subtotal: number;
    tax: number;
    total: number;
  };
  error?: string;
};

let sharedSocket: VoiceIoSocket | null = null;
let connectPromise: Promise<VoiceIoSocket> | null = null;

export async function getCafeVoiceSocket(): Promise<VoiceIoSocket> {
  if (sharedSocket?.connected) return sharedSocket;
  if (connectPromise) return connectPromise;

  connectPromise = (async () => {
    const token = await storage.getAccessToken();
    const tenantId = await storage.getSelectedTenantId();
    if (!token) throw new Error('Not signed in');

    const socket = io(`${API_ORIGIN}/cafe-voice`, {
      transports: ['websocket'],
      auth: { token, tenantId: tenantId ?? undefined },
      reconnection: true,
      reconnectionAttempts: 8,
      timeout: 12_000,
    });

    await new Promise<void>((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('Voice socket timeout')), 12_000);
      socket.once('connect', () => {
        clearTimeout(t);
        resolve();
      });
      socket.once('connect_error', (err) => {
        clearTimeout(t);
        reject(err);
      });
    });

    sharedSocket = socket;
    connectPromise = null;
    return socket;
  })();

  try {
    return await connectPromise;
  } catch (e) {
    connectPromise = null;
    throw e;
  }
}

export function releaseCafeVoiceSocket() {
  if (sharedSocket) {
    sharedSocket.removeAllListeners();
    sharedSocket.disconnect();
    sharedSocket = null;
  }
  connectPromise = null;
}

export async function bindVoiceStreamSession(sessionId: string, menuHint: string) {
  const socket = await getCafeVoiceSocket();
  return new Promise<{ ok: boolean }>((resolve, reject) => {
    socket.emit('session:bind', { sessionId, menuHint }, (ack: { ok?: boolean; error?: string }) => {
      if (ack?.ok) resolve({ ok: true });
      else reject(new Error(ack?.error ?? 'bind failed'));
    });
  });
}

export async function startGeminiLiveStream(
  onPartial: (text: string) => void,
): Promise<{ ok: boolean; reason?: string }> {
  const socket = await getCafeVoiceSocket();
  socket.off('transcript:partial');
  socket.on('transcript:partial', (msg: { text?: string }) => {
    if (msg?.text) onPartial(msg.text);
  });
  return new Promise((resolve) => {
    socket.emit('live:start', {}, (ack: { ok?: boolean; reason?: string }) => {
      resolve({ ok: Boolean(ack?.ok), reason: ack?.reason });
    });
  });
}

export function pushPcmChunk(pcmBase64: string) {
  if (!sharedSocket?.connected) return;
  sharedSocket.emit('pcm:chunk', { pcmBase64 });
}

export async function finishPcmUtterance(payload: {
  commandId: string;
  hasPendingCandidates: boolean;
}): Promise<CafeVoiceUtteranceResult> {
  const socket = await getCafeVoiceSocket();
  return new Promise((resolve, reject) => {
    socket.emit('pcm:finish', payload, (ack: CafeVoiceUtteranceResult) => {
      if (ack?.error) reject(new Error(ack.error));
      else resolve(ack);
    });
  });
}

export async function sendVoiceUtteranceStream(payload: {
  sessionId: string;
  commandId: string;
  audioBase64?: string;
  mimeType?: string;
  menuHint?: string;
  hasPendingCandidates?: boolean;
}): Promise<CafeVoiceUtteranceResult> {
  const socket = await getCafeVoiceSocket();
  return new Promise((resolve, reject) => {
    socket.emit('utterance', payload, (ack: CafeVoiceUtteranceResult) => {
      if (ack?.error) reject(new Error(ack.error));
      else resolve(ack);
    });
  });
}

/** Strip standard 44-byte WAV header; returns raw PCM base64 for Gemini Live. */
export function wavBase64ToPcmBase64(wavBase64: string): string | null {
  try {
    const raw = atob(wavBase64);
    if (raw.length <= 44) return null;
    const pcm = raw.slice(44);
    const bytes = new Uint8Array(pcm.length);
    for (let i = 0; i < pcm.length; i += 1) bytes[i] = pcm.charCodeAt(i);
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      const sub = bytes.subarray(i, i + chunk);
      binary += String.fromCharCode(...sub);
    }
    return btoa(binary);
  } catch {
    return null;
  }
}
