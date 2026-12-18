import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Linking } from 'react-native';
import { Audio } from 'expo-av';
import * as FileSystem from 'expo-file-system';
import * as Speech from 'expo-speech';
import { manufacturingApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import { ensureTeluguTtsVoice, pickBestVoice } from '../../lib/tts-setup';
import type { GumastaDeskScope, GumastaProps, Lang } from './types';
import { mapAgentToGumastaReply } from './gumasta-reply-map';
import { shareAgentDeskCsv, shareAgentDeskPdf } from './gumasta-agent-export';
import {
  abortDeviceStt,
  startDeviceStt,
  type DeviceSttSession,
} from '../../lib/gumasta-device-stt';

const DEFAULT_CHIPS: Record<Lang, string[]> = {
  te: ['Ee vaaram sales entha?', 'Rajesh ki entha due undi?', 'Eeroju anni branches sales', 'GST entha collect chesaru?'],
  en: ['This week sales total?', 'Today all branches sales and net profit', 'GST collected and what to file', 'Lowest sales branches today'],
};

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

type ChatMsg = { role: 'user' | 'assistant'; content: string };
type AgentSession = Record<string, unknown>;

const speechLocale = (lang: Lang) => (lang === 'te' ? 'te-IN' : 'en-IN');

export function useGumastaOwnerAdapter(opts: {
  branchName: string;
  onBack: () => void;
}): GumastaProps {
  const [lang, setLang] = useState<Lang>('te');
  const [suggestions, setSuggestions] = useState<string[]>(DEFAULT_CHIPS.te);
  const [deskScope, setDeskScope] = useState<GumastaDeskScope | null>(null);
  const [exportBusy, setExportBusy] = useState(false);

  const messagesRef = useRef<ChatMsg[]>([]);
  const sessionRef = useRef<AgentSession>({});
  const recordingRef = useRef<Audio.Recording | null>(null);
  const deviceSttRef = useRef<DeviceSttSession | null>(null);
  const listenCancelRef = useRef<(() => void) | null>(null);

  const stopAudio = useCallback(() => {
    Speech.stop();
    listenCancelRef.current?.();
    listenCancelRef.current = null;
    deviceSttRef.current?.cancel();
    deviceSttRef.current = null;
    abortDeviceStt();
    void recordingRef.current?.stopAndUnloadAsync().catch(() => undefined);
    recordingRef.current = null;
  }, []);

  useEffect(() => () => stopAudio(), [stopAudio]);

  const applyDesk = useCallback((desk: Record<string, unknown> | undefined) => {
    const period = desk?.period as { from?: string; to?: string } | undefined;
    if (period?.from && period?.to) {
      setDeskScope({ from: period.from, to: period.to });
    }
  }, []);

  const askBackend = useCallback(
    async (question: string, replyLang: Lang) => {
      const res = await manufacturingApi.agentAsk({
        question,
        language: replyLang,
        messages: messagesRef.current,
        session: Object.keys(sessionRef.current).length ? sessionRef.current : undefined,
      });
      const data = unwrapData<Record<string, unknown>>(res);
      const answer = String(data.answer ?? '');
      const headline = String(data.ttsHeadline ?? answer.split('\n')[0] ?? '');
      messagesRef.current = [
        ...messagesRef.current,
        { role: 'user', content: question },
        { role: 'assistant', content: headline },
      ];
      sessionRef.current = (data.session as AgentSession) ?? {};
      if (Array.isArray(data.replyOptions) && data.replyOptions.length) {
        setSuggestions(data.replyOptions as string[]);
      }
      applyDesk(data.desk as Record<string, unknown>);
      return mapAgentToGumastaReply({
        answer,
        focus: String(data.focus ?? ''),
        desk: data.desk as Parameters<typeof mapAgentToGumastaReply>[0]['desk'],
        needsClarification: Boolean(data.needsClarification),
        replyOptions: data.replyOptions as string[] | undefined,
        ttsHeadline: data.ttsHeadline as string | undefined,
      });
    },
    [applyDesk],
  );

  const ask = useCallback(
    async (q: string, replyLang: Lang) => askBackend(q, replyLang),
    [askBackend],
  );

  const speak = useCallback(async (text: string, replyLang: Lang) => {
    const locale = speechLocale(replyLang);
    await ensureTeluguTtsVoice();
    const voice = await pickBestVoice(replyLang);
    return new Promise<void>((resolve) => {
      Speech.speak(text, {
        language: locale,
        voice,
        onDone: () => resolve(),
        onStopped: () => resolve(),
        onError: () => resolve(),
      });
    });
  }, []);

  const listen = useCallback(
    (onPartial: (t: string) => void, onLevel: (n: number) => void) => {
      const device = startDeviceStt(lang, onPartial, onLevel);
      if (device) {
        deviceSttRef.current = device;
        const cancel = () => {
          device.cancel();
          deviceSttRef.current = null;
        };
        listenCancelRef.current = cancel;
        return {
          stop: async () => {
            const t = await device.stop();
            deviceSttRef.current = null;
            const transcript = t?.trim() ?? '';
            if (!transcript) {
              Alert.alert(
                'Voice',
                lang === 'te'
                  ? 'Ardham kaledu — malli matladandi leda type cheyyandi.'
                  : 'No speech heard. Try again or type your question.',
              );
              return null;
            }
            onPartial(transcript);
            return transcript;
          },
          cancel,
        };
      }

      let cancelled = false;
      let meterTimer: ReturnType<typeof setInterval> | null = null;
      let recordingReady: Promise<boolean> | null = null;

      const start = async (): Promise<boolean> => {
        try {
          const perm = await Audio.requestPermissionsAsync();
          if (!perm.granted) {
            Alert.alert('Microphone', 'Mic permission is required for voice questions.', [
              { text: 'Settings', onPress: () => Linking.openSettings() },
              { text: 'OK', style: 'cancel' },
            ]);
            return false;
          }
          await Audio.setAudioModeAsync({
            allowsRecordingIOS: true,
            playsInSilentModeIOS: true,
            shouldDuckAndroid: true,
            playThroughEarpieceAndroid: false,
          });
          const rec = new Audio.Recording();
          await rec.prepareToRecordAsync(RECORD_OPTIONS);
          await rec.startAsync();
          if (cancelled) {
            await rec.stopAndUnloadAsync().catch(() => undefined);
            return false;
          }
          recordingRef.current = rec;
          onPartial(lang === 'te' ? 'Vintunna…' : 'Listening…');
          meterTimer = setInterval(async () => {
            if (!recordingRef.current) return;
            const st = await recordingRef.current.getStatusAsync();
            if (st.isRecording && st.metering != null) {
              const n = Math.min(1, Math.max(0, (st.metering + 50) / 50));
              onLevel(n);
            }
          }, 90);
          return true;
        } catch {
          Alert.alert('Mic', 'Could not start recording. Try typing your question.');
          return false;
        }
      };

      recordingReady = start();

      const stop = async (): Promise<string | null> => {
        if (cancelled) return null;
        const started = await recordingReady;
        if (!started) return null;
        if (meterTimer) clearInterval(meterTimer);
        const rec = recordingRef.current;
        recordingRef.current = null;
        if (!rec) return null;
        try {
          await rec.stopAndUnloadAsync();
          const uri = rec.getURI();
          if (!uri) return null;
          onPartial(lang === 'te' ? 'Text lo marustunna…' : 'Transcribing…');
          const audioBase64 = await FileSystem.readAsStringAsync(uri, {
            encoding: FileSystem.EncodingType.Base64,
          });
          if (!audioBase64 || audioBase64.length < 200) {
            Alert.alert(
              'Voice',
              lang === 'te'
                ? 'Audio chala takkuva — malli mic nokki matladandi.'
                : 'Recording too short — tap mic and speak again.',
            );
            return null;
          }
          const res = await manufacturingApi.agentVoiceTranscribe({
            audioBase64,
            mimeType: 'audio/mp4',
          });
          const data = unwrapData<{ transcript?: string; ignored?: boolean }>(res);
          if (data.ignored) {
            Alert.alert(
              'Voice',
              lang === 'te'
                ? 'Ardham kaledu — malli try cheyyandi.'
                : 'Could not understand audio. Please try again.',
            );
            return null;
          }
          const transcript = String(data.transcript ?? '').trim();
          if (!transcript) {
            Alert.alert(
              'Voice',
              lang === 'te'
                ? 'Ardham kaledu — type chesi adagandi.'
                : 'No speech detected. Type your question instead.',
            );
            return null;
          }
          onPartial(transcript);
          return transcript;
        } catch (e) {
          const raw = e instanceof Error ? e.message : '';
          const msg =
            /too large|payload/i.test(raw)
              ? lang === 'te'
                ? 'Audio peddadi — konchem tagginchi matladandi.'
                : 'Audio too long — speak a shorter question.'
              : lang === 'te'
                ? 'Voice fail ayyindi. Type chesi try cheyyandi.'
                : 'Voice failed. Please type your question.';
          Alert.alert('Voice', msg);
          return null;
        } finally {
          onLevel(0);
        }
      };

      const cancel = () => {
        cancelled = true;
        if (meterTimer) clearInterval(meterTimer);
        void recordingRef.current?.stopAndUnloadAsync().catch(() => undefined);
        recordingRef.current = null;
      };

      listenCancelRef.current = cancel;
      return { stop, cancel };
    },
    [lang],
  );

  const onBack = useCallback(() => {
    stopAudio();
    opts.onBack();
  }, [opts.onBack, stopAudio]);

  const onLangChange = useCallback((l: Lang) => {
    setLang(l);
    setSuggestions(DEFAULT_CHIPS[l]);
  }, []);

  const onExportPdf = useCallback(async () => {
    if (!deskScope) {
      Alert.alert('Report', 'Ask a business question first (sales, GST, profit…) to load the desk period.');
      return;
    }
    setExportBusy(true);
    try {
      await shareAgentDeskPdf(deskScope);
    } catch (e) {
      Alert.alert('PDF', e instanceof Error ? e.message : 'Could not create PDF');
    } finally {
      setExportBusy(false);
    }
  }, [deskScope]);

  const onExportCsv = useCallback(async () => {
    if (!deskScope) {
      Alert.alert('CSV', 'Ask a question first to load branch P&L data.');
      return;
    }
    setExportBusy(true);
    try {
      await shareAgentDeskCsv(deskScope);
    } catch (e) {
      Alert.alert('CSV', e instanceof Error ? e.message : 'Could not download CSV');
    } finally {
      setExportBusy(false);
    }
  }, [deskScope]);

  const onAction = useCallback((action: string) => {
    if (action === 'ledger' || action === 'reminder') {
      Alert.alert('Gumasta', 'Open the customer or treasury screen from branch desk for this action.');
    }
  }, []);

  return useMemo(
    () => ({
      branchName: opts.branchName,
      lang,
      onLangChange,
      suggestions,
      deskScope,
      onExportPdf,
      onExportCsv,
      exportBusy,
      listen,
      ask,
      speak,
      onAction,
      stopAudio,
      onBack,
    }),
    [
      opts.branchName,
      onBack,
      lang,
      onLangChange,
      suggestions,
      deskScope,
      onExportPdf,
      onExportCsv,
      exportBusy,
      listen,
      ask,
      speak,
      onAction,
      stopAudio,
    ],
  );
}
