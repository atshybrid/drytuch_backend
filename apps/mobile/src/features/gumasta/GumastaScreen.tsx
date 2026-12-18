import React, { useCallback, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeInDown, FadeOut, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import * as Haptics from './haptics';
import { GumastaIcon } from './gumasta-icons';
import { G } from './gumasta-theme';
import type { GumastaProps, GumastaReply } from './types';
import { VoiceOrb, OrbMode } from './components/VoiceOrb';
import { Waveform } from './components/Waveform';
import { ThinkingSteps } from './components/ThinkingSteps';
import { AnswerCardView } from './components/AnswerCards';

type Msg =
  | { id: number; role: 'user'; text: string; live?: boolean }
  | { id: number; role: 'steps'; steps: string[]; finished: boolean }
  | { id: number; role: 'agent'; reply: GumastaReply };
const DEFAULT_STEPS = { te: ['Aalochisthunna', 'Vethukuthunna', 'Answer ready'], en: ['Thinking', 'Looking it up', 'Ready'] };
const HINT = { te: 'Mic nokki matladandi', en: 'Tap the mic and speak' };
const PH = { te: 'Adagandi…', en: 'Ask anything…' };

export default function GumastaScreen(p: GumastaProps) {
  const [mode, setMode] = useState<OrbMode>('idle');
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const level = useSharedValue(0);
  const rec = useRef<ReturnType<GumastaProps['listen']> | null>(null);
  const sv = useRef<ScrollView>(null);
  const id = useRef(1);
  const busy = useRef(false);
  const runGen = useRef(0);
  const compact = msgs.length > 0;
  const liveStt =
    msgs.find((m): m is Extract<Msg, { role: 'user' }> => m.role === 'user' && Boolean(m.live))?.text ??
    '';
  const toEnd = () => setTimeout(() => sv.current?.scrollToEnd({ animated: true }), 60);

  useEffect(() => () => p.stopAudio?.(), [p.stopAudio]);

  const interrupt = useCallback(() => {
    runGen.current += 1;
    busy.current = false;
    p.stopAudio?.();
    rec.current?.cancel();
    rec.current = null;
    level.value = withTiming(0);
    setMode('idle');
  }, [p, level]);

  const handleBack = useCallback(() => {
    interrupt();
    p.onBack();
  }, [interrupt, p]);

  const run = useCallback(async (q: string) => {
    const gen = runGen.current;
    const uid = id.current++, sid = id.current++;
    setMsgs((m) => [
      ...m
        .filter((x) => !(x.role === 'agent' && x.reply.followUps) && !(x.role === 'user' && x.live))
        .map((x) => (x.role === 'user' ? { ...x, live: false } : x)),
      { id: uid, role: 'user', text: q },
      { id: sid, role: 'steps', steps: DEFAULT_STEPS[p.lang], finished: false },
    ]);
    setMode('thinking');
    toEnd();
    try {
      const reply = await p.ask(q, p.lang);
      if (gen !== runGen.current) return;
      setMsgs((m) =>
        m.map((x) =>
          x.id === sid && x.role === 'steps'
            ? { ...x, steps: reply.steps ?? x.steps, finished: true }
            : x,
        ),
      );
      await new Promise((r) => setTimeout(r, 320));
      if (gen !== runGen.current) return;
      setMsgs((m) => [...m.filter((x) => x.id !== sid), { id: id.current++, role: 'agent', reply }]);
      setMode('speaking');
      toEnd();
      const tts = (reply.ttsText ?? '').replace(/\*\*/g, '');
      if (tts && p.speak) {
        await Promise.race([p.speak(tts, p.lang), new Promise((r) => setTimeout(r, 12_000))]);
      }
      if (gen !== runGen.current) return;
    } catch {
      if (gen !== runGen.current) return;
      setMsgs((m) => [
        ...m.filter((x) => x.id !== sid),
        {
          id: id.current++,
          role: 'agent',
          reply: {
            text: '',
            card: {
              type: 'brief',
              title: p.lang === 'te' ? 'Problem' : 'Error',
              lines: [
                p.lang === 'te'
                  ? 'Konchem problem vachindi. Malli try cheyyandi.'
                  : 'Something went wrong. Please try again.',
              ],
            },
          },
        },
      ]);
    } finally {
      if (gen === runGen.current) {
        setMode('idle');
        busy.current = false;
      }
      toEnd();
    }
  }, [p.lang, p.ask, p.speak]);

  const startQuestion = useCallback(
    (q: string) => {
      const trimmed = q.trim();
      if (!trimmed) return;
      interrupt();
      busy.current = true;
      void run(trimmed);
    },
    [interrupt, run],
  );

  const onMic = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (mode === 'listening') {
      const final = await rec.current?.stop();
      rec.current = null;
      level.value = withTiming(0);
      if (final) {
        startQuestion(final);
      } else {
        setMsgs((m) => m.filter((x) => !(x.role === 'user' && x.live)));
        busy.current = false;
        setMode('idle');
      }
      return;
    }
    interrupt();
    busy.current = true;
    setMode('listening');
    const uid = id.current++;
    setMsgs((m) => [...m, { id: uid, role: 'user', text: '', live: true }]);
    rec.current = p.listen(
      (t) => {
        setMsgs((m) => m.map((x) => (x.id === uid && x.role === 'user' ? { ...x, text: t } : x)));
        toEnd();
      },
      (n) => {
        level.value = withTiming(n, { duration: 90 });
      },
    );
  };

  const send = () => {
    const q = text.trim();
    if (!q) return;
    setText('');
    startQuestion(q);
  };

  const onTextChange = (v: string) => {
    if (v.length > 0 && (mode === 'speaking' || mode === 'thinking' || busy.current)) {
      interrupt();
    }
    setText(v);
  };

  return (
    <KeyboardAvoidingView style={s.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={s.header}>
        <Pressable style={s.ib} onPress={handleBack} accessibilityLabel="Back">
          <GumastaIcon name="chevron-left" size={22} color="#fff" />
        </Pressable>
        <View style={{ alignItems: 'center', flex: 1 }}>
          <Text style={s.title}>Gumasta AI</Text>
          <Text style={s.sub}>
            {mode === 'listening'
              ? p.lang === 'te'
                ? 'Vintunna…'
                : 'Listening…'
              : mode === 'thinking'
                ? p.lang === 'te'
                  ? 'Aalochisthunna…'
                  : 'Thinking…'
                : mode === 'speaking'
                  ? p.lang === 'te'
                    ? 'Cheptunna…'
                    : 'Speaking…'
                  : p.branchName}
          </Text>
        </View>
        <View style={s.lang}>
          {(['te', 'en'] as const).map((l) => (
            <Pressable
              key={l}
              onPress={() => p.onLangChange(l)}
              style={[s.lb, p.lang === l && s.lbOn]}
            >
              <Text style={[s.lt, p.lang === l && s.ltOn]}>{l.toUpperCase()}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      {p.deskScope && (p.onExportPdf || p.onExportCsv) ? (
        <View style={s.exports}>
          {p.onExportPdf ? (
            <Pressable onPress={p.onExportPdf} disabled={p.exportBusy} style={s.exBtn}>
              <GumastaIcon name="file-document-outline" size={16} color={G.leaf} />
              <Text style={s.exTxt}>PDF</Text>
            </Pressable>
          ) : null}
          {p.onExportCsv ? (
            <Pressable onPress={p.onExportCsv} disabled={p.exportBusy} style={s.exBtn}>
              <GumastaIcon name="download" size={16} color={G.leaf} />
              <Text style={s.exTxt}>CSV</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <View style={[s.stage, { height: compact ? 100 : 220 }]}>
        <VoiceOrb mode={mode} level={level} compact={compact} />
        {!compact && <Animated.Text exiting={FadeOut} style={s.hint}>{HINT[p.lang]}</Animated.Text>}
      </View>

      <ScrollView
        ref={sv}
        style={s.scroll}
        contentContainerStyle={s.scrollInner}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {msgs.map((m) => {
          if (m.role === 'user') {
            return (
              <Animated.View key={m.id} entering={FadeInDown.springify().damping(15)} style={[s.u, m.live && s.uLive]}>
                <Text style={s.ut}>{m.text || ' '}{m.live ? '▍' : ''}</Text>
              </Animated.View>
            );
          }
          if (m.role === 'steps') {
            return <ThinkingSteps key={m.id} steps={m.steps} finished={m.finished} />;
          }
          const { reply } = m;
          const showHeadline =
            reply.text &&
            reply.card &&
            (reply.card.type === 'sales' || reply.card.type === 'metrics');
          return (
            <Animated.View key={m.id} entering={FadeInDown.springify().damping(14)} style={s.agentWrap}>
              {showHeadline ? <Text style={s.headline}>{reply.text}</Text> : null}
              {reply.card ? (
                <AnswerCardView card={reply.card} onAction={p.onAction} />
              ) : reply.text ? (
                <View style={s.fallbackCard}>
                  <Text style={s.fallbackText}>{reply.text.replace(/\*\*/g, '')}</Text>
                </View>
              ) : null}
              {!!reply.followUps?.length && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                  {reply.followUps.map((f) => (
                    <Pressable key={f} onPress={() => startQuestion(f)} style={s.fu}>
                      <Text style={s.fut}>{f}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
              )}
            </Animated.View>
          );
        })}
      </ScrollView>

      <View style={s.bot}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 14 }}>
          {p.suggestions.map((q) => (
            <Pressable key={q} onPress={() => startQuestion(q)} style={s.sg}>
              <Text style={s.sgt}>{q}</Text>
            </Pressable>
          ))}
        </ScrollView>
        <View style={s.ctl}>
          <View style={s.inp}>
            {mode === 'listening' ? (
              <View style={{ flex: 1, justifyContent: 'center', gap: 6 }}>
                <Waveform level={level} />
                {liveStt &&
                liveStt !== 'Vintunna…' &&
                liveStt !== 'Listening…' &&
                liveStt !== 'Text lo marustunna…' &&
                liveStt !== 'Transcribing…' ? (
                  <Text style={s.liveStt} numberOfLines={3}>
                    {liveStt}
                  </Text>
                ) : null}
              </View>
            ) : (
              <>
                <TextInput
                  value={text}
                  onChangeText={onTextChange}
                  onSubmitEditing={send}
                  placeholder={PH[p.lang]}
                  placeholderTextColor={G.leafMuted}
                  style={s.input}
                  returnKeyType="send"
                />
                <Pressable onPress={send} style={s.snd}>
                  <GumastaIcon name="arrow-up" size={18} color="#fff" />
                </Pressable>
              </>
            )}
          </View>
          <Pressable onPress={onMic}>
            <MicBtn on={mode === 'listening'} />
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

function MicBtn({ on }: { on: boolean }) {
  const r = useSharedValue(0);
  React.useEffect(() => {
    r.value = 0;
    if (on) r.value = withRepeat(withTiming(1, { duration: 1300 }), -1);
  }, [on]);
  const pulse = useAnimatedStyle(() => ({
    opacity: on ? 0.5 * (1 - r.value) : 0,
    transform: [{ scale: 1 + r.value * 0.6 }],
  }));
  return (
    <View style={{ width: 56, height: 56 }}>
      <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: 28, borderWidth: 2, borderColor: G.bad }, pulse]} />
      <View style={[s.mic, on && { backgroundColor: G.bad }]}>
        {on ? <GumastaIcon name="stop" size={20} color="#fff" /> : <GumastaIcon name="microphone" size={24} color="#fff" />}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: G.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingTop: 52,
    paddingBottom: 12,
    backgroundColor: G.leafDark,
    gap: 8,
  },
  ib: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: '#fff', fontSize: 17, fontWeight: '800' },
  sub: { color: 'rgba(255,255,255,0.75)', fontSize: 11.5, marginTop: 2 },
  lang: { flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 999, padding: 3 },
  lb: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 999 },
  lbOn: { backgroundColor: '#fff' },
  lt: { color: 'rgba(255,255,255,0.7)', fontSize: 11, fontWeight: '700' },
  ltOn: { color: G.leafDark },
  exports: { flexDirection: 'row', justifyContent: 'center', gap: 10, paddingVertical: 8, backgroundColor: G.leafSoft },
  exBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: G.surface,
    borderWidth: 1,
    borderColor: G.line,
  },
  exTxt: { color: G.leaf, fontSize: 12, fontWeight: '700' },
  stage: { alignItems: 'center', justifyContent: 'center', backgroundColor: G.bg },
  hint: { position: 'absolute', bottom: 4, color: G.muted, fontSize: 13 },
  scroll: { flex: 1, backgroundColor: G.bg },
  scrollInner: { padding: 16, paddingTop: 8, gap: 14, paddingBottom: 8 },
  u: {
    alignSelf: 'flex-end',
    maxWidth: '88%',
    backgroundColor: G.leaf,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderBottomRightRadius: 4,
  },
  uLive: { borderWidth: 1, borderStyle: 'dashed', borderColor: G.leafMuted },
  ut: { color: '#fff', fontSize: 15, lineHeight: 21 },
  agentWrap: { gap: 8, alignSelf: 'stretch' },
  headline: { fontSize: 13, fontWeight: '700', color: G.muted, paddingHorizontal: 4 },
  fallbackCard: {
    backgroundColor: G.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: G.line,
  },
  fallbackText: { color: G.ink, fontSize: 15, lineHeight: 22 },
  fu: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: G.surface,
    borderWidth: 1,
    borderColor: G.line,
  },
  fut: { color: G.leafDark, fontSize: 12.5, fontWeight: '600' },
  bot: { paddingHorizontal: 14, paddingBottom: 22, paddingTop: 8, gap: 10, backgroundColor: G.surface, borderTopWidth: 1, borderTopColor: G.line },
  sg: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: G.leafSoft,
    borderWidth: 1,
    borderColor: G.line,
  },
  sgt: { color: G.leafDark, fontSize: 12.5, fontWeight: '600' },
  ctl: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  inp: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    backgroundColor: G.bg,
    borderWidth: 1,
    borderColor: G.line,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 16,
    paddingRight: 4,
    overflow: 'hidden',
  },
  input: { flex: 1, color: G.ink, fontSize: 14.5 },
  liveStt: { color: G.ink, fontSize: 13.5, lineHeight: 19, fontWeight: '600' },
  snd: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: G.leaf,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mic: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: G.leaf,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: G.leafDark,
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
});
