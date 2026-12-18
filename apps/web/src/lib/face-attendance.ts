/**
 * Free client-side face checks — $0 cloud cost.
 * Browser FaceDetector when available + simple motion liveness.
 */

export type FaceCaptureResult = {
  dataUrl: string;
  hasFace: boolean;
  livenessOk: boolean;
};

async function detectFaceInImage(source: CanvasImageSource): Promise<boolean> {
  if (typeof window === 'undefined') return true;
  const FaceDetectorCtor = (
    window as unknown as {
      FaceDetector?: new () => { detect: (src: CanvasImageSource) => Promise<unknown[]> };
    }
  ).FaceDetector;
  if (FaceDetectorCtor) {
    try {
      const detector = new FaceDetectorCtor();
      const faces = await detector.detect(source);
      return faces.length > 0;
    } catch {
      /* unsupported */
    }
  }
  return validatePortraitFrame(source);
}

function validatePortraitFrame(source: CanvasImageSource): boolean {
  const canvas = document.createElement('canvas');
  const w = 160;
  const h = 160;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return true;
  ctx.drawImage(source, 0, 0, w, h);
  const { data } = ctx.getImageData(40, 30, 80, 100);
  let sum = 0;
  let sumSq = 0;
  for (let i = 0; i < data.length; i += 4) {
    const g = 0.299 * data[i]! + 0.587 * data[i + 1]! + 0.114 * data[i + 2]!;
    sum += g;
    sumSq += g * g;
  }
  const n = data.length / 4;
  const mean = sum / n;
  const variance = sumSq / n - mean * mean;
  return variance > 200;
}

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = dataUrl;
  });
}

async function frameFromVideo(video: HTMLVideoElement): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  canvas.getContext('2d')?.drawImage(video, 0, 0);
  return canvas.toDataURL('image/jpeg', 0.85);
}

async function pixelDiffRatio(a: string, b: string): Promise<number> {
  const size = 64;
  const c1 = document.createElement('canvas');
  const c2 = document.createElement('canvas');
  c1.width = c2.width = size;
  c1.height = c2.height = size;
  const x1 = c1.getContext('2d')!;
  const x2 = c2.getContext('2d')!;
  const [i1, i2] = await Promise.all([loadImage(a), loadImage(b)]);
  x1.drawImage(i1, 0, 0, size, size);
  x2.drawImage(i2, 0, 0, size, size);
  const d1 = x1.getImageData(0, 0, size, size).data;
  const d2 = x2.getImageData(0, 0, size, size).data;
  let diff = 0;
  for (let i = 0; i < d1.length; i += 4) {
    diff += Math.abs(d1[i]! - d2[i]!);
  }
  return diff / (d1.length / 4) / 255;
}

/** Two snapshots ~400ms apart — blocks static photo held to camera. */
export async function captureSelfieWithLiveness(video: HTMLVideoElement): Promise<FaceCaptureResult> {
  const frame1 = await frameFromVideo(video);
  await new Promise((r) => setTimeout(r, 400));
  const frame2 = await frameFromVideo(video);

  const img1 = await loadImage(frame1);
  const img2 = await loadImage(frame2);
  const hasFace1 = await detectFaceInImage(img1);
  const hasFace2 = await detectFaceInImage(img2);

  if (!hasFace1 || !hasFace2) {
    throw new Error('Face not detected — look at the camera');
  }

  const diff = await pixelDiffRatio(frame1, frame2);
  if (diff <= 0.008) {
    throw new Error('Please blink or move slightly (anti-spoof check)');
  }

  return { dataUrl: frame2, hasFace: true, livenessOk: true };
}
