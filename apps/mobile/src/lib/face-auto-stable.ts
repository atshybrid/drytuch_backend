import type { LivenessStep } from './face-liveness-capture';
import { frameMotionScore } from './face-liveness-capture';

type CameraCapture = {
  takePictureAsync: (options: {
    quality?: number;
    skipProcessing?: boolean;
  }) => Promise<{ uri?: string } | undefined>;
};

/** UI ring + hint copy */
export type FaceAlignStatus = 'searching' | 'adjust' | 'ready' | 'capturing';

export type FaceScanPhase = 'scanning' | 'detected' | 'hold' | 'capture';

/** JPEG byte diff — front cameras often exceed 0.05 even when the user is still. */
const STABLE_MAX = 0.16;
const TURN_MOTION_MIN = 0.014;

export type FaceCaptureControl = { forceNow?: boolean };

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

function mapAlign(phase: FaceScanPhase, stableTicks: number, needTicks: number): FaceAlignStatus {
  if (phase === 'capture') return 'capturing';
  if (phase === 'hold' || stableTicks >= needTicks) return 'ready';
  if (phase === 'detected') return 'adjust';
  return 'searching';
}

/**
 * Quick single-frame punch (no liveness poses).
 */
export async function captureQuickForPunch(
  camera: CameraCapture,
  opts: { onPhase?: (phase: FaceScanPhase, progress01: number) => void; onAlign?: (s: FaceAlignStatus) => void },
): Promise<string> {
  const started = Date.now();
  opts.onPhase?.('scanning', 0.2);
  opts.onAlign?.('searching');
  let lastUri: string | null = null;
  let stableTicks = 0;

  while (Date.now() - started < 5_500) {
    const preview = await pollPreview(camera, 0.42);
    if (!preview) {
      await sleep(220);
      continue;
    }
    if (!lastUri) {
      lastUri = preview;
      await sleep(280);
      continue;
    }
    const motion = await frameMotionScore(lastUri, preview);
    lastUri = preview;
    if (motion < STABLE_MAX) {
      stableTicks += 1;
      opts.onPhase?.('hold', Math.min(0.9, stableTicks / 2));
      opts.onAlign?.(stableTicks >= 1 ? 'ready' : 'adjust');
      if (stableTicks >= 2) break;
    } else {
      stableTicks = 0;
      opts.onAlign?.('adjust');
    }
    await sleep(320);
  }

  opts.onPhase?.('capture', 1);
  opts.onAlign?.('capturing');
  const final = await camera.takePictureAsync({ quality: 0.82, skipProcessing: true });
  if (!final?.uri) throw new Error('Camera capture failed');
  return final.uri;
}

async function pollPreview(camera: CameraCapture, quality = 0.4): Promise<string | null> {
  const preview = await camera.takePictureAsync({ quality, skipProcessing: true });
  return preview?.uri ?? null;
}

/**
 * Center pose — face steady in circle (motion proxy until ML face detector is added).
 */
async function takeFinalPicture(camera: CameraCapture, quality = 0.85): Promise<string> {
  const final = await camera.takePictureAsync({ quality, skipProcessing: true });
  if (!final?.uri) throw new Error('Camera capture failed');
  return final.uri;
}

export async function captureCenterStable(
  camera: CameraCapture,
  opts: {
    onPhase?: (phase: FaceScanPhase, progress01: number) => void;
    onAlign?: (status: FaceAlignStatus, progress01: number) => void;
    maxWaitMs?: number;
    needStableTicks?: number;
    pollMs?: number;
    control?: FaceCaptureControl;
  },
): Promise<string> {
  const maxWait = opts.maxWaitMs ?? 14_000;
  const needTicks = opts.needStableTicks ?? 2;
  const pollMs = opts.pollMs ?? 420;
  const started = Date.now();
  let lastUri: string | null = null;
  let stableTicks = 0;
  let frameCount = 0;
  opts.onPhase?.('scanning', 0);
  opts.onAlign?.('searching', 0);

  while (Date.now() - started < maxWait) {
    if (opts.control?.forceNow) {
      opts.onPhase?.('capture', 1);
      opts.onAlign?.('capturing', 1);
      return takeFinalPicture(camera);
    }

    const elapsed = Date.now() - started;
    if (elapsed > 7_500 && frameCount >= 2) {
      opts.onPhase?.('capture', 1);
      opts.onAlign?.('capturing', 1);
      return takeFinalPicture(camera);
    }

    const uri = await pollPreview(camera);
    if (!uri) {
      await sleep(320);
      continue;
    }

    if (!lastUri) {
      lastUri = uri;
      opts.onAlign?.('searching', 0.12);
      await sleep(280);
      continue;
    }

    frameCount += 1;
    const motion = await frameMotionScore(lastUri, uri);
    lastUri = uri;

    if (motion >= STABLE_MAX) {
      stableTicks = 0;
      opts.onPhase?.('detected', 0.45);
      opts.onAlign?.('adjust', 0.45);
    } else {
      stableTicks += 1;
      const prog = Math.min(0.95, stableTicks / needTicks);
      opts.onPhase?.('hold', prog);
      opts.onAlign?.(mapAlign('hold', stableTicks, needTicks), prog);
      if (stableTicks >= needTicks) {
        opts.onPhase?.('capture', 1);
        opts.onAlign?.('capturing', 1);
        return takeFinalPicture(camera);
      }
    }

    await sleep(pollMs);
  }

  try {
    opts.onPhase?.('capture', 1);
    opts.onAlign?.('capturing', 1);
    return takeFinalPicture(camera, 0.8);
  } catch {
    throw new Error('Could not take photo — centre your face in the circle with good light');
  }
}

/** Left / right pose — detect head turn via frame motion vs baseline. */
export async function captureTurnPose(
  camera: CameraCapture,
  direction: 'left' | 'right',
  opts: {
    onPhase?: (phase: FaceScanPhase, progress01: number) => void;
    onAlign?: (status: FaceAlignStatus, progress01: number) => void;
    maxWaitMs?: number;
    control?: FaceCaptureControl;
  },
): Promise<string> {
  const maxWait = opts.maxWaitMs ?? 12_000;
  const started = Date.now();
  opts.onAlign?.('searching', 0);

  const baseline = await pollPreview(camera, 0.5);
  if (!baseline) throw new Error('Camera not ready');

  let lastUri = baseline;
  let sawTurn = false;

  while (Date.now() - started < maxWait) {
    if (opts.control?.forceNow) {
      opts.onPhase?.('capture', 1);
      opts.onAlign?.('capturing', 1);
      return takeFinalPicture(camera);
    }
    if (Date.now() - started > 8_000) {
      opts.onPhase?.('capture', 1);
      opts.onAlign?.('capturing', 1);
      return takeFinalPicture(camera);
    }
    await sleep(320);
    const uri = await pollPreview(camera);
    if (!uri) continue;

    const motion = await frameMotionScore(lastUri, uri);
    lastUri = uri;

    if (!sawTurn) {
      if (motion >= TURN_MOTION_MIN) {
        sawTurn = true;
        opts.onPhase?.('hold', 0.7);
        opts.onAlign?.('ready', 0.75);
        await sleep(450);
        opts.onPhase?.('capture', 1);
        opts.onAlign?.('capturing', 1);
        const final = await camera.takePictureAsync({ quality: 0.85, skipProcessing: true });
        if (!final?.uri) throw new Error('Camera capture failed');
        return final.uri;
      }
      opts.onPhase?.('scanning', 0.35);
      opts.onAlign?.('adjust', 0.35);
    }
  }

  const side = direction === 'left' ? 'left' : 'right';
  throw new Error(`Turn your head ${side} slowly, then hold — follow the arrow`);
}

export async function captureEnrollStep(
  camera: CameraCapture,
  step: LivenessStep,
  opts: {
    onPhase?: (phase: FaceScanPhase, progress01: number) => void;
    onAlign?: (status: FaceAlignStatus, progress01: number) => void;
    control?: FaceCaptureControl;
  },
): Promise<string> {
  if (step === 'center') {
    return captureCenterStable(camera, opts);
  }
  return captureTurnPose(camera, step, {
    onPhase: opts.onPhase,
    onAlign: opts.onAlign,
    control: opts.control,
  });
}

/** @deprecated use captureCenterStable */
export async function captureWhenStable(
  camera: CameraCapture,
  opts: {
    onPhase?: (phase: FaceScanPhase, progress01: number) => void;
    maxWaitMs?: number;
    needStableTicks?: number;
    pollMs?: number;
  },
): Promise<string> {
  return captureCenterStable(camera, {
    ...opts,
    onAlign: undefined,
  });
}
