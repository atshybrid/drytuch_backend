import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Dimensions,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, Mask, Rect } from 'react-native-svg';
import * as Speech from 'expo-speech';
import { MaterialIcon } from './material-icon';
import {
  LIVENESS_PROMPTS,
  type LivenessStep,
  prepareFaceUploadUri,
  validateLivenessFrames,
} from '../lib/face-liveness-capture';
import {
  captureCenterStable,
  captureEnrollStep,
  captureQuickForPunch,
  type FaceAlignStatus,
  type FaceCaptureControl,
} from '../lib/face-auto-stable';
import {
  speakHrmCapturing,
  speakHrmFaceEnrollStart,
  speakHrmLivenessStep,
} from '../lib/hrm-face-speak';
const ENROLL_STEPS: LivenessStep[] = ['center', 'left', 'right'];

const RING = {
  searching: '#EF5350',
  adjust: '#FF9800',
  ready: '#43A047',
  capturing: '#2E7D32',
};

export type FaceCaptureMode = 'enroll' | 'punch';

export type FaceCaptureFile = {
  uri: string;
  name: string;
  type: string;
  /** Enroll: all liveness frame URIs (centre, left, right). */
  enrollFrameUris?: string[];
};

type Props = {
  mode: FaceCaptureMode;
  onCaptured: (file: FaceCaptureFile) => void;
  onCancel: () => void;
  autoCapture?: boolean;
  /** Edge-to-edge camera (biller self enroll). */
  fullScreen?: boolean;
  /** When false, preview is off (saves battery / removes OS camera indicator). */
  previewEnabled?: boolean;
  punchType?: 'CHECK_IN' | 'CHECK_OUT';
};

function alignHint(status: FaceAlignStatus, step: LivenessStep): string {
  if (status === 'capturing') return 'Taking photo…';
  if (status === 'ready') return 'Perfect — hold still';
  if (step === 'left') return status === 'adjust' ? 'Turn a bit more to the left' : 'Slowly turn your head left';
  if (step === 'right') return status === 'adjust' ? 'Turn a bit more to the right' : 'Slowly turn your head right';
  if (status === 'adjust') return 'Centre your face in the circle';
  return 'Position your face in the circle';
}

export function BranchFaceLivenessCamera({
  mode,
  onCaptured,
  onCancel,
  autoCapture = true,
  fullScreen = false,
  previewEnabled = true,
  punchType = 'CHECK_IN',
}: Props) {
  const isCheckOutPunch = mode === 'punch' && punchType === 'CHECK_OUT';
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();
  const [appActive, setAppActive] = useState(() => AppState.currentState === 'active');
  const maskId = useId().replace(/:/g, '');
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [frames, setFrames] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [alignStatus, setAlignStatus] = useState<FaceAlignStatus>('searching');
  const [camLayoutH, setCamLayoutH] = useState(0);
  const [progress, setProgress] = useState(0);
  const [reviewUris, setReviewUris] = useState<string[] | null>(null);
  const autoStarted = useRef(false);
  const spokeIntro = useRef(false);
  const captureControl = useRef<FaceCaptureControl>({ forceNow: false });
  const ringScale = useSharedValue(1);

  const { width: screenW, height: screenH } = Dimensions.get('window');
  const camW = fullScreen ? screenW : screenW - 32;
  const camH = fullScreen ? undefined : Math.min(screenH * 0.58, 520);
  const fallbackH = camH ?? screenH * 0.72;
  const layoutH = camLayoutH > 0 ? camLayoutH : fallbackH;
  const circleR = Math.min(camW, layoutH) * 0.42;
  const circleCx = camW / 2;
  const circleCy = layoutH * 0.44;

  const steps = mode === 'punch' ? (['center'] as LivenessStep[]) : ENROLL_STEPS;
  const step = steps[stepIndex];

  useEffect(() => {
    ringScale.value = withRepeat(
      withSequence(withTiming(1.03, { duration: 700 }), withTiming(1, { duration: 700 })),
      -1,
      true,
    );
  }, [ringScale]);

  const ringColor = RING[alignStatus];
  const ringScaleStyle = useAnimatedStyle(() => ({
    transform: [{ scale: alignStatus === 'ready' || alignStatus === 'capturing' ? ringScale.value : 1 }],
  }));

  const cameraActive = previewEnabled && isFocused && appActive;

  const submitEnrollReview = useCallback(async () => {
    if (!reviewUris?.length) return;
    setBusy(true);
    setError(null);
    try {
      await validateLivenessFrames(reviewUris);
      const file = await prepareFaceUploadUri(reviewUris[0]);
      onCaptured({ ...file, enrollFrameUris: reviewUris });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not verify photos');
      setReviewUris(null);
      setFrames([]);
      setStepIndex(0);
      autoStarted.current = false;
    } finally {
      setBusy(false);
    }
  }, [onCaptured, reviewUris]);

  const runEnrollStep = useCallback(async () => {
    if (!cameraRef.current || busy || mode !== 'enroll') return;
    setBusy(true);
    setError(null);
    setAlignStatus('searching');
    setProgress(0);
    try {
      captureControl.current.forceNow = false;
      if (stepIndex === 0 && frames.length === 0 && !spokeIntro.current) {
        spokeIntro.current = true;
        void speakHrmFaceEnrollStart();
      }
      void speakHrmLivenessStep(step);

      const uri = await captureEnrollStep(cameraRef.current, step, {
        onPhase: (_p, prog) => setProgress(prog),
        onAlign: (s, prog) => {
          setAlignStatus(s);
          if (prog != null) setProgress(prog);
        },
        control: captureControl.current,
      });

      void speakHrmCapturing();
      const next = [...frames, uri];
      setFrames(next);
      setProgress(0);
      setAlignStatus('searching');

      if (stepIndex >= steps.length - 1) {
        setReviewUris(next);
        return;
      }
      setStepIndex((i) => i + 1);
      autoStarted.current = false;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Capture failed');
      setAlignStatus('adjust');
      autoStarted.current = false;
    } finally {
      setBusy(false);
    }
  }, [busy, frames, mode, step, stepIndex, steps.length]);

  const runPunchCapture = useCallback(async () => {
    if (!cameraRef.current || busy || mode !== 'punch') return;
    setBusy(true);
    setError(null);
    setAlignStatus('searching');
    setProgress(0);
    try {
      captureControl.current.forceNow = false;
      const uri = await captureQuickForPunch(cameraRef.current, {
        onPhase: (_p, prog) => setProgress(prog),
        onAlign: (s) => setAlignStatus(s),
      });
      void speakHrmCapturing();
      const file = await prepareFaceUploadUri(uri);
      onCaptured(file);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Capture failed');
      setAlignStatus('adjust');
      autoStarted.current = false;
    } finally {
      setBusy(false);
    }
  }, [busy, mode, onCaptured]);

  useEffect(() => {
    autoStarted.current = false;
  }, [stepIndex]);

  useEffect(() => {
    if (mode !== 'enroll' || !autoCapture || !permission?.granted || !cameraActive || busy || reviewUris) return;
    if (autoStarted.current) return;
    autoStarted.current = true;
    const t = setTimeout(() => void runEnrollStep(), 600);
    return () => clearTimeout(t);
  }, [
    autoCapture,
    busy,
    cameraActive,
    mode,
    permission?.granted,
    reviewUris,
    runEnrollStep,
    stepIndex,
  ]);

  useEffect(() => {
    if (mode !== 'punch' || !autoCapture || !permission?.granted || !cameraActive || busy || autoStarted.current)
      return;
    autoStarted.current = true;
    const t = setTimeout(() => void runPunchCapture(), 500);
    return () => clearTimeout(t);
  }, [autoCapture, busy, cameraActive, mode, permission?.granted, runPunchCapture]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      setAppActive(state === 'active');
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    return () => {
      Speech.stop();
    };
  }, []);

  if (!permission?.granted) {
    return (
      <View style={[styles.permWrap, fullScreen && { flex: 1, backgroundColor: '#111' }]}>
        <Text style={styles.permText}>Camera access is required for face enroll.</Text>
        <Pressable onPress={() => void requestPermission()} style={styles.allowBtn}>
          <Text style={styles.allowText}>Allow camera</Text>
        </Pressable>
        <Pressable onPress={onCancel} style={{ marginTop: 12 }}>
          <Text style={styles.link}>Cancel</Text>
        </Pressable>
      </View>
    );
  }

  const instruction = reviewUris
    ? 'Review your 3 photos'
    : mode === 'punch'
      ? 'Face attendance'
      : LIVENESS_PROMPTS[step];
  const statusLine = reviewUris
    ? 'Same person on all angles — submit when ready'
    : alignHint(alignStatus, step);
  const showArrow = mode === 'enroll' && step === 'left';
  const showArrowRight = mode === 'enroll' && step === 'right';

  return (
    <View style={[styles.root, fullScreen && styles.rootFull]}>
      <View
        style={[
          styles.camShell,
          fullScreen ? styles.camShellFull : null,
          { width: camW },
          camH != null ? { height: camH } : { flex: 1 },
        ]}
        onLayout={(e) => {
          const h = e.nativeEvent.layout.height;
          if (h > 0) setCamLayoutH(h);
        }}
      >
        {cameraActive ? (
          <CameraView ref={cameraRef} style={StyleSheet.absoluteFill} facing="front" mirror active />
        ) : (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: '#000' }]} />
        )}
        <Svg width={camW} height={layoutH} style={StyleSheet.absoluteFill} pointerEvents="none">
          <Defs>
            <Mask id={maskId}>
              <Rect x={0} y={0} width={camW} height={layoutH} fill="white" />
              <Circle cx={circleCx} cy={circleCy} r={circleR} fill="black" />
            </Mask>
          </Defs>
          <Rect
            x={0}
            y={0}
            width={camW}
            height={layoutH}
            fill="rgba(0,0,0,0.55)"
            mask={`url(#${maskId})`}
          />
        </Svg>

        <View
          style={[
            styles.ringWrap,
            {
              left: circleCx - circleR,
              top: circleCy - circleR,
              width: circleR * 2,
              height: circleR * 2,
              borderRadius: circleR,
            },
          ]}
          pointerEvents="none"
        >
          <Animated.View style={[StyleSheet.absoluteFill, ringScaleStyle]}>
            <View style={[styles.ring, { borderColor: ringColor }]} />
          </Animated.View>
          {alignStatus === 'ready' || alignStatus === 'capturing' ? (
            <View style={styles.okBadge}>
              <MaterialIcon name="check-circle" size={28} color="#fff" />
            </View>
          ) : null}
        </View>

        {showArrow ? (
          <View style={[styles.arrowHud, { top: circleCy - 20 }]}>
            <MaterialIcon name="chevron-left" size={72} color="#fff" />
          </View>
        ) : null}
        {showArrowRight ? (
          <View style={[styles.arrowHud, { top: circleCy - 20 }]}>
            <MaterialIcon name="chevron-right" size={72} color="#fff" />
          </View>
        ) : null}

        {mode === 'enroll' ? (
          <View style={styles.stepDots}>
            {steps.map((s, i) => (
              <View
                key={s}
                style={[
                  styles.dot,
                  i < stepIndex && styles.dotDone,
                  i === stepIndex && styles.dotActive,
                ]}
              />
            ))}
          </View>
        ) : null}
      </View>

      <View style={[styles.bottomBar, fullScreen && { paddingBottom: insets.bottom + 12 }]}>
        <Text style={styles.instruction}>{instruction}</Text>
        <View style={styles.statusRow}>
          <View style={[styles.statusPill, { backgroundColor: ringColor }]} />
          <Text style={styles.statusText}>{statusLine}</Text>
          {busy ? <ActivityIndicator color="#43A047" size="small" /> : null}
        </View>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${Math.round(progress * 100)}%`, backgroundColor: ringColor }]} />
        </View>

        {mode === 'enroll' && !reviewUris ? (
          <Text style={styles.enrollHint}>
            3 poses (centre, left, right). We verify the same face (~88% match) before saving.
          </Text>
        ) : null}

        {reviewUris ? (
          <View style={styles.reviewRow}>
            {reviewUris.map((uri, i) => (
              <Image key={`${uri}-${i}`} source={{ uri }} style={styles.reviewThumb} />
            ))}
          </View>
        ) : null}

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <View style={styles.actions}>
          {reviewUris ? (
            <>
              <Pressable
                onPress={() => void submitEnrollReview()}
                style={styles.primaryBtn}
                disabled={busy}
              >
                <Text style={styles.primaryText}>{busy ? 'Checking…' : 'Submit enrollment'}</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setReviewUris(null);
                  setFrames([]);
                  setStepIndex(0);
                  setError(null);
                  autoStarted.current = false;
                  spokeIntro.current = false;
                }}
                style={styles.secondaryBtn}
                disabled={busy}
              >
                <Text style={styles.secondaryText}>Retake all angles</Text>
              </Pressable>
            </>
          ) : null}
          {error && mode === 'enroll' && !reviewUris ? (
            <Pressable
              onPress={() => {
                setError(null);
                autoStarted.current = false;
                void runEnrollStep();
              }}
              style={styles.primaryBtn}
            >
              <Text style={styles.primaryText}>Try this angle again</Text>
            </Pressable>
          ) : null}
          {mode === 'punch' && !reviewUris ? (
            <Pressable
              onPress={() => {
                if (busy) {
                  captureControl.current.forceNow = true;
                  return;
                }
                autoStarted.current = true;
                void runPunchCapture();
              }}
              style={[styles.primaryBtn, isCheckOutPunch && styles.primaryBtnCheckout]}
            >
              <Text style={styles.primaryText}>
                {busy ? 'Capture now' : isCheckOutPunch ? 'Check out now' : 'Retake photo'}
              </Text>
            </Pressable>
          ) : null}
          {mode === 'enroll' && !reviewUris ? (
            <Pressable
              onPress={() => {
                if (busy) {
                  captureControl.current.forceNow = true;
                  return;
                }
                autoStarted.current = true;
                void runEnrollStep();
              }}
              style={styles.primaryBtn}
              disabled={false}
            >
              <Text style={styles.primaryText}>
                {busy ? 'Capture now' : alignStatus === 'searching' || alignStatus === 'adjust' ? 'Start capture' : 'Capture this angle'}
              </Text>
            </Pressable>
          ) : null}
          <Pressable onPress={onCancel} style={styles.cancelBtn} disabled={busy}>
            <Text style={styles.link}>Cancel</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 8, flex: 1 },
  rootFull: { flex: 1, backgroundColor: '#000' },
  permWrap: { padding: 24, alignItems: 'center' },
  permText: { color: '#ccc', textAlign: 'center', marginBottom: 12 },
  allowBtn: {
    backgroundColor: '#2E7D32',
    paddingVertical: 14,
    paddingHorizontal: 28,
    borderRadius: 12,
  },
  allowText: { color: '#fff', fontWeight: '800' },
  camShell: {
    alignSelf: 'center',
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#000',
  },
  camShellFull: {
    borderRadius: 0,
    alignSelf: 'stretch',
    flex: 1,
  },
  ringWrap: {
    position: 'absolute',
    justifyContent: 'center',
    alignItems: 'center',
  },
  ring: {
    ...StyleSheet.absoluteFillObject,
    borderWidth: 4,
    borderRadius: 9999,
  },
  okBadge: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    backgroundColor: 'rgba(46, 125, 50, 0.9)',
    borderRadius: 20,
    padding: 4,
  },
  arrowHud: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    opacity: 0.95,
  },
  stepDots: {
    position: 'absolute',
    top: 12,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.35)',
  },
  dotActive: { backgroundColor: '#fff', width: 20 },
  dotDone: { backgroundColor: '#43A047' },
  bottomBar: {
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: 8,
  },
  instruction: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '800',
    textAlign: 'center',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  statusPill: { width: 10, height: 10, borderRadius: 5 },
  statusText: { color: 'rgba(255,255,255,0.9)', fontSize: 14, fontWeight: '600' },
  progressTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.2)',
    overflow: 'hidden',
  },
  progressFill: { height: 4, borderRadius: 2 },
  reviewRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 10,
    marginTop: 4,
  },
  reviewThumb: {
    width: 72,
    height: 72,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.5)',
  },
  enrollHint: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
  },
  error: { color: '#FF8A80', fontSize: 13, fontWeight: '600', textAlign: 'center' },
  actions: { gap: 8, marginTop: 4 },
  primaryBtn: {
    backgroundColor: '#2E7D32',
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  primaryBtnCheckout: {
    backgroundColor: '#DC2626',
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  primaryBtnDisabled: { backgroundColor: '#4a4a4a', opacity: 0.85 },
  primaryText: { color: '#fff', fontWeight: '800', fontSize: 16 },
  secondaryBtn: {
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  secondaryText: { color: '#fff', fontWeight: '700' },
  cancelBtn: { alignItems: 'center', paddingVertical: 6 },
  link: { color: '#81C784', fontWeight: '700' },
});
