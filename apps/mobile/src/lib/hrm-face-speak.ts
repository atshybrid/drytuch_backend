import { speakCafe } from './cafe-speak';
import type { LivenessStep } from './face-liveness-capture';

/** Face enroll & attendance always use clear Indian English TTS (not mixed Telugu). */
const FACE_LANG = 'en' as const;

const speakFace = (text: string, opts?: { strong?: boolean }) =>
  speakCafe(text, FACE_LANG, { fluent: true, strong: opts?.strong });

export async function speakHrmFaceEnrollStart(): Promise<void> {
  await speakFace(
    'Let us set up face attendance. We will take three quick photos. Please stand in good lighting.',
    { strong: true },
  );
}

export async function speakHrmLivenessStep(step: LivenessStep): Promise<void> {
  const text =
    step === 'center'
      ? 'Please look straight at the camera.'
      : step === 'left'
        ? 'Now slowly turn your head to the left.'
        : 'Now slowly turn your head to the right.';
  await speakFace(text, { strong: true });
}

export async function speakHrmHoldStill(): Promise<void> {
  await speakFace('Hold still for a moment. I can see your face.');
}

export async function speakHrmCapturing(): Promise<void> {
  await speakFace('Taking your photo now.');
}

export async function speakHrmEnrollSuccess(): Promise<void> {
  await speakFace('Your face is saved. You can use face attendance from now on.', { strong: true });
}

export async function speakHrmPunchStart(checkIn: boolean): Promise<void> {
  await speakFace(
    checkIn
      ? 'Check in time. Please place your face inside the circle.'
      : 'Check out time. Please place your face inside the circle.',
    { strong: true },
  );
}

/** Spoken before face check-out when user must confirm (early leave → half day). */
export async function speakHrmCheckoutConfirm(beforeShiftEnd: boolean, shiftEndLabel: string): Promise<void> {
  if (beforeShiftEnd) {
    await speakFace(
      `Attention. You are checking out before shift end at ${shiftEndLabel}. Half day attendance may apply. If you are ready, tap the red check out button on screen.`,
      { strong: true },
    );
    return;
  }
  await speakFace(
    `Shift end is ${shiftEndLabel}. When you are ready, tap the red check out button and place your face in the circle.`,
    { strong: true },
  );
}

export async function speakHrmSentToHr(): Promise<void> {
  await speakFace(
    'Photo sent to H R. Attendance will update after they approve.',
    { strong: true },
  );
}

export async function speakHrmPunchSuccess(checkIn: boolean): Promise<void> {
  await speakFace(
    checkIn ? 'Check in recorded. Have a good shift.' : 'Check out recorded. Thank you.',
    { strong: true },
  );
}

export async function speakHrmGpsWait(): Promise<void> {
  await speakFace('Please wait while we confirm your location.');
}

export async function speakHrmError(message: string): Promise<void> {
  await speakFace(message);
}

/** Short TTS for face punch — mismatch vs network, not raw API dump. */
export async function speakHrmFacePunchFailure(
  message: string,
  httpStatus?: number,
): Promise<void> {
  const m = message.toLowerCase();

  if (httpStatus === 0 || m.includes('cannot reach api') || m.includes('network request failed')) {
    await speakFace('Network problem. Check Wi Fi and try again.', { strong: true });
    return;
  }

  if (m.includes('not enrolled') || m.includes('re-enroll') || m.includes('missing on server')) {
    await speakFace('Face is not enrolled. Please contact H R to enroll your photo.', { strong: true });
    return;
  }

  if (
    httpStatus === 400 ||
    m.includes('face did not match') ||
    m.includes('did not match') ||
    (httpStatus != null && httpStatus >= 500 && m.includes('face'))
  ) {
    await speakFace(
      'Face did not match. Try again in good light, or send your photo to H R.',
      { strong: true },
    );
    return;
  }

  if (httpStatus != null && httpStatus >= 500) {
    await speakFace(
      'Face check failed on server. Try again, or send your photo to H R.',
      { strong: true },
    );
    return;
  }

  if (m.includes('face did not match') || m.includes('did not match')) {
    await speakFace(
      'Face did not match. Try again in good light, or send your photo to H R.',
      { strong: true },
    );
    return;
  }
  if (m.includes('live face') || m.includes('move slightly') || m.includes('still photo')) {
    await speakFace('Live face check failed. Blink and move slightly, then try again.', { strong: true });
    return;
  }
  const short = message.length > 140 ? `${message.slice(0, 137)}…` : message;
  await speakFace(short, { strong: true });
}
