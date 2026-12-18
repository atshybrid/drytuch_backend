import React, { useEffect, useRef, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from '../pos/pos-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Press, T } from './ui';
import type { FaceAttendanceProps, FaceResult } from './types';
import { FaceFrame, FaceStage, OK } from './components/FaceFrame';
import { StepPills } from './components/StepPills';
import { ResultSheet } from './components/ResultSheet';
import { IconCheck, IconMapPin, IconX } from './face-icons';
import { assertMotionBetweenPhotos } from '../../lib/cafe-face-attendance/motion-liveness';
import {
  classifyFacePunchError,
  facePunchErrorFromUnknown,
  facePunchFailTitle,
} from '../../lib/face-punch-errors';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Shorter steps — staff queue at shift start. */
const TIMING = {
  align: 700,
  scanHold: 700,
  scanRef: 350,
  live: 1100,
  turn: 900,
  matchMin: 600,
  successHold: 450,
} as const;

/** Android expo-camera can hang forever with skipProcessing:false — always use true + timeout. */
async function captureSelfie(
  cam: React.RefObject<CameraView | null>,
  timeoutMs = 7000,
): Promise<string> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      if (attempt > 0) await sleep(350);
      const uri = await Promise.race<string>([
        (async () => {
          if (!cam.current) return '';
          const out = await cam.current.takePictureAsync({
            quality: 0.55,
            skipProcessing: true,
          });
          return out?.uri ?? '';
        })(),
        sleep(timeoutMs).then(() => ''),
      ]);
      if (uri) return uri;
    } catch {
      /* retry */
    }
  }
  return '';
}

/**
 * Full-screen face check-in. Stages: align → scan → liveness → match (calls onVerify).
 * Liveness prompts are UX only; match/geofence/spoof must run in onVerify (server/SDK).
 */
export default function FaceAttendance(p: FaceAttendanceProps) {
  const insets = useSafeAreaInsets();
  const [perm, ask] = useCameraPermissions();
  const cam = useRef<CameraView>(null);
  const run = useRef(0);
  const autoStarted = useRef(false);
  const [camReady, setCamReady] = useState(false);
  const [stage, setStage] = useState<FaceStage>('idle');
  const [prog, setProg] = useState(0);
  const [title, setTitle] = useState('Ready when you are');
  const [sub, setSub] = useState('Good light on your face, no mask or cap');
  const [pct, setPct] = useState<number | null>(null);
  const [res, setRes] = useState<FaceResult | null>(null);
  const [arrow, setArrow] = useState<'left' | 'right' | null>(null);
  const [lastPhoto, setLastPhoto] = useState('');
  const [hrBusy, setHrBusy] = useState(false);
  const tickScale = useSharedValue(0);

  const say = (t: string, s: string) => {
    setTitle(t);
    setSub(s);
  };
  useEffect(() => () => {
    run.current += 1;
  }, []);

  useEffect(() => {
    if (!perm?.granted || !camReady || autoStarted.current) return;
    autoStarted.current = true;
    const t = setTimeout(() => void start(), 500);
    return () => clearTimeout(t);
  }, [perm?.granted, camReady]);

  const start = async () => {
    if (!perm?.granted) {
      const r = await ask();
      if (!r.granted) return;
    }
    const id = ++run.current;
    const alive = () => id === run.current;
    setRes(null);
    setPct(null);
    setLastPhoto('');
    setHrBusy(false);
    setProg(0);
    tickScale.value = 0;
    setStage('align');
    say('Align your face', 'Fit your face inside the oval');
    await sleep(p.quickPunch ? 250 : TIMING.align);
    if (!alive()) return;

    if (p.quickPunch) {
      setStage('match');
      setProg(0.55);
      say('Hold still', 'Taking one photo…');
      void Haptics.selectionAsync();
      const photo = await captureSelfie(cam);
      setLastPhoto(photo);
      if (!photo) {
        setStage('fail');
        setProg(1);
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        say('Camera timed out', 'Tap Try again — good light, face in the oval');
        return;
      }
      say('Matching…', `Comparing with ${p.userName}`);
      const t0 = Date.now();
      const timer = setInterval(() => {
        const k = Math.min(1, (Date.now() - t0) / 900);
        setProg(0.55 + 0.4 * k);
      }, 60);
      let r: FaceResult;
      try {
        [r] = await Promise.all([p.onVerify(photo, p.kind), sleep(350)]);
      } catch (e) {
        const { message, httpStatus } = facePunchErrorFromUnknown(e);
        r = {
          ok: false,
          name: p.userName,
          timeLabel: p.clockLabel,
          error: message,
          httpStatus,
        };
      }
      clearInterval(timer);
      if (!alive()) return;
      if (!r.ok) {
        setStage('fail');
        setProg(1);
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        const kind = classifyFacePunchError(r.error ?? '', r.httpStatus);
        const shouldAutoHr =
          photo &&
          p.onHrVerify &&
          (kind === 'network' || kind === 'mismatch' || kind === 'not_enrolled');
        if (shouldAutoHr) {
          say('Sending to HR…', 'Could not punch online — photo goes to HR for approval');
          await sendToHr();
          return;
        }
        say(facePunchFailTitle(kind), r.error ?? 'Try again in better light, face the camera');
        return;
      }
      const shownPct = r.matchPct ?? 0;
      setPct(r.matchPct ?? null);
      setStage('success');
      setProg(1);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      tickScale.value = withSpring(1, { damping: 8, stiffness: 180 });
      say(
        p.kind === 'out' ? 'Checked out' : 'Checked in',
        r.matchPct != null ? `Face matched ${shownPct}%` : 'Attendance recorded',
      );
      await sleep(280);
      if (alive()) setRes(r);
      return;
    }

    setStage('scan');
    setProg(0.25);
    say('Hold still', 'Quick scan…');
    void Haptics.selectionAsync();
    await sleep(TIMING.scanHold + TIMING.scanRef);
    if (!alive()) return;
    setStage('live');
    setProg(0.5);
    say('Blink once', 'Live check');
    await sleep(TIMING.live);
    if (!alive()) return;
    const dir = p.kind === 'out' ? 'right' : 'left';
    setProg(0.65);
    setArrow(dir);
    say(`Turn ${dir}`, 'Then face centre');
    await sleep(TIMING.turn);
    setArrow(null);
    setProg(0.8);
    if (!alive()) return;
    setStage('match');
    say('Capturing…', 'Hold still for a moment');
    const livenessRefUri = await captureSelfie(cam);
    await sleep(420);
    if (!alive()) return;
    say('Matching…', `Comparing with ${p.userName}`);
    const photo = await captureSelfie(cam);
    setLastPhoto(photo);
    if (!photo) {
      setStage('fail');
      setProg(1);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      say('Camera timed out', 'Tap Try again — keep face in the oval, good light');
      return;
    }
    if (livenessRefUri) {
      try {
        await assertMotionBetweenPhotos(livenessRefUri, photo);
      } catch (e) {
        if (!alive()) return;
        setStage('fail');
        setProg(1);
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        const msg = e instanceof Error ? e.message : 'Live face required';
        say('Live check failed', msg);
        return;
      }
    }
    const t0 = Date.now();
    const timer = setInterval(() => {
      const k = Math.min(1, (Date.now() - t0) / 1400);
      setProg(0.8 + 0.18 * k);
    }, 60);
    let r: FaceResult;
    try {
      [r] = await Promise.all([p.onVerify(photo, p.kind), sleep(TIMING.matchMin)]);
    } catch (e) {
      const { message, httpStatus } = facePunchErrorFromUnknown(e);
      r = {
        ok: false,
        name: p.userName,
        timeLabel: p.clockLabel,
        error: message,
        httpStatus,
      };
    }
    clearInterval(timer);
    if (!alive()) return;
    if (!r.ok) {
      setStage('fail');
      setProg(1);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      const kind = classifyFacePunchError(r.error ?? '', r.httpStatus);
      const shouldAutoHr =
        lastPhoto &&
        p.onHrVerify &&
        (kind === 'network' || kind === 'mismatch' || kind === 'not_enrolled');
      if (shouldAutoHr) {
        say('Sending to HR…', 'Could not punch online — photo goes to HR for approval');
        await sendToHr();
        return;
      }
      say(facePunchFailTitle(kind), r.error ?? 'Try again in better light, face the camera');
      return;
    }
    const shownPct = r.matchPct ?? 0;
    setPct(r.matchPct ?? null);
    setStage('success');
    setProg(1);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    tickScale.value = withSpring(1, { damping: 8, stiffness: 180 });
    say(
      p.kind === 'out' ? 'Checked out' : 'Checked in',
      r.matchPct != null ? `Face matched ${shownPct}%` : 'Attendance recorded',
    );
    await sleep(TIMING.successHold);
    if (alive()) setRes(r);
  };

  const sendToHr = async () => {
    if (!p.onHrVerify || !lastPhoto || hrBusy) return;
    setHrBusy(true);
    try {
      const r = await p.onHrVerify(lastPhoto, p.kind);
      if (r.ok) {
        setRes(r);
        setStage('success');
        setProg(1);
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        say('Sent to HR', r.subtitle ?? 'HR will confirm your attendance');
        if (p.onHrVerifySuccess) void p.onHrVerifySuccess();
      } else {
        say('Could not send', r.error ?? 'Try again or contact HR');
      }
    } finally {
      setHrBusy(false);
    }
  };

  const tick = useAnimatedStyle(() => ({
    transform: [{ scale: tickScale.value }],
    opacity: tickScale.value,
  }));
  const busy = ['align', 'scan', 'live', 'match'].includes(stage);

  if (perm && !perm.granted && !perm.canAskAgain) {
    return (
      <View style={[s.root, { alignItems: 'center', justifyContent: 'center', padding: 28 }]}>
        <Text style={s.h}>Camera access needed</Text>
        <Text style={[s.sub, { textAlign: 'center' }]}>
          Allow camera in Settings to mark attendance with your face.
        </Text>
        <Press onPress={() => Linking.openSettings()} style={[s.go, { marginTop: 20, width: '100%' }]}>
          <Text style={s.gt}>Open settings</Text>
        </Press>
      </View>
    );
  }

  return (
    <View style={[s.root, { paddingBottom: insets.bottom }]}>
      <LinearGradient
        colors={['#1E4130', '#0A1810']}
        start={{ x: 0.5, y: 0.2 }}
        end={{ x: 0.5, y: 0.9 }}
        style={StyleSheet.absoluteFill}
      />
      <View style={[s.top, { paddingTop: insets.top + 8 }]}>
        <Press onPress={() => { run.current += 1; p.onClose(); }} style={s.ib}>
          <IconX />
        </Press>
        <View style={{ alignItems: 'center' }}>
          <Text style={s.tt}>{p.kind === 'out' ? 'Face check-out' : 'Face check-in'}</Text>
          <Text style={s.ts}>
            {p.userName} · {p.branchName}
            {p.quickPunch ? ' · Quick' : ''}
          </Text>
        </View>
        <View style={{ width: 42 }} />
      </View>
      <View style={s.chips}>
        <View style={s.chip}>
          <IconMapPin />
          <Text style={s.ct}>{p.locationLabel}</Text>
        </View>
        <View style={s.chip}>
          <Text style={s.ct}>{p.clockLabel}</Text>
        </View>
      </View>

      <View style={s.frameWrap}>
        <FaceFrame stage={stage} progress={prog}>
          {perm?.granted ? (
            <CameraView
              ref={cam}
              style={StyleSheet.absoluteFill}
              facing="front"
              mirror
              onCameraReady={() => setCamReady(true)}
            />
          ) : (
            <View style={StyleSheet.absoluteFill} />
          )}
        </FaceFrame>
        {arrow ? (
          <Animated.Text
            entering={FadeIn}
            exiting={FadeOut}
            style={[s.arr, arrow === 'left' ? { left: -30 } : { right: -30 }]}
          >
            {arrow === 'left' ? '‹' : '›'}
          </Animated.Text>
        ) : null}
        <Animated.View pointerEvents="none" style={[s.tick, tick]}>
          <IconCheck />
        </Animated.View>
      </View>

      {!res ? (
        <View style={s.footer}>
          <View style={s.ins}>
            <Text style={s.h}>{title}</Text>
            <Text style={s.sub}>
              {sub}
              {stage === 'match' && pct != null ? `  ${pct}%` : ''}
            </Text>
          </View>
          <StepPills stage={stage} />
          <Press
            onPress={() => {
              autoStarted.current = true;
              void start();
            }}
            disabled={busy || hrBusy || (perm?.granted && !camReady) || stage === 'success'}
            style={[
              s.go,
              (busy || hrBusy || (perm?.granted && !camReady) || stage === 'success') && { opacity: 0.45 },
            ]}
          >
            <Text style={s.gt}>
              {busy
                ? 'Verifying…'
                : stage === 'fail'
                  ? 'Try again'
                  : !camReady && perm?.granted
                    ? 'Opening camera…'
                    : stage === 'idle'
                      ? p.quickPunch
                        ? `Quick check-${p.kind}`
                        : `Start face check-${p.kind}`
                      : 'Capture again'}
            </Text>
          </Press>
          {stage === 'fail' && p.onHrVerify && lastPhoto ? (
            <Press
              onPress={() => void sendToHr()}
              disabled={hrBusy}
              style={[s.go, s.hrGo, hrBusy && { opacity: 0.45 }]}
            >
              <Text style={s.gt}>{hrBusy ? 'Sending…' : 'Send photo to HR'}</Text>
            </Press>
          ) : null}
        </View>
      ) : (
        <View style={s.footerSpacer} />
      )}
      {res ? (
        <ResultSheet
          r={res}
          onDone={() => p.onDone(res)}
          onRetry={() => {
            autoStarted.current = true;
            void start();
          }}
        />
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0A1810', alignItems: 'center' },
  frameWrap: { marginTop: 12, flexShrink: 1 },
  footer: { width: '100%', paddingHorizontal: 16, marginTop: 8, zIndex: 1 },
  footerSpacer: { width: '100%', height: 8 },
  top: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  ib: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.07)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tt: { color: '#EAF2EC', fontSize: 18, fontWeight: '800' },
  ts: { color: '#9FB8A8', fontSize: 11.5, marginTop: 2 },
  chips: { flexDirection: 'row', gap: 8, marginTop: 14 },
  chip: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  ct: { color: '#EAF2EC', fontSize: 12, fontWeight: '600' },
  arr: { position: 'absolute', top: '45%', color: '#fff', fontSize: 34 },
  tick: {
    position: 'absolute',
    left: 125 - 48,
    top: 165 - 48,
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: OK,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ins: { minHeight: 56, alignItems: 'center', paddingHorizontal: 8, marginBottom: 8 },
  h: { color: '#fff', fontSize: 22, fontWeight: '800', textAlign: 'center' },
  sub: { color: '#9FB8A8', fontSize: 13.5, marginTop: 5, textAlign: 'center' },
  go: {
    width: '100%',
    backgroundColor: T.honey,
    borderRadius: 20,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 10,
  },
  hrGo: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  gt: { color: T.honeyInk, fontWeight: '800', fontSize: 15 },
});
