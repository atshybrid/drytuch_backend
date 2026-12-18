import {
  cosineSimilarity,
  hashFromUploadUrl,
  portraitMatchScoreFromUploadUrls,
} from './hrm-face-hash.util';
import { RekognitionFaceProvider } from './hrm-face-rekognition.provider';

export type FaceVerifyResult = {
  match: boolean;
  confidence: number;
  liveness: number;
  provider: string;
};

export type FaceEnrollResult = {
  providerRef: string;
  status: 'PENDING' | 'ACTIVE';
  descriptor?: number[];
};

export interface HrmFaceProvider {
  enroll(photoUrl: string, employeeCode: string): Promise<FaceEnrollResult>;
  verify(
    enrollment: { photoUrl: string; descriptorJson?: number[] | null },
    punchPhotoUrl: string,
    employeeCode: string,
  ): Promise<FaceVerifyResult>;
}

/**
 * Default minimum cosine similarity to accept a punch.
 * Local hash is not true face recognition — mobile selfies need a lower bar than 0.5.
 */
export function resolveHrmFaceMatchThreshold(): number {
  const raw = process.env.HRM_FACE_MATCH_THRESHOLD?.trim();
  if (raw) {
    const n = Number(raw);
    if (Number.isFinite(n) && n > 0 && n <= 1) return n;
  }
  if (process.env.NODE_ENV === 'development') return 0.28;
  return 0.42;
}

/** Min similarity between enroll liveness frames (center vs left vs right). */
export function resolveHrmFaceEnrollConsistencyThreshold(): number {
  const raw = process.env.HRM_FACE_ENROLL_CONSISTENCY_THRESHOLD?.trim();
  if (raw) {
    const n = Number(raw);
    if (Number.isFinite(n) && n > 0 && n <= 1) return n;
  }
  return 0.8;
}

/** Free local match — $0/month, uses stored image fingerprint (sharp). */
export class LocalHashFaceProvider implements HrmFaceProvider {
  constructor(
    private readonly uploadRoot: string,
    private readonly matchThreshold = resolveHrmFaceMatchThreshold(),
  ) {}

  async enroll(photoUrl: string, employeeCode: string): Promise<FaceEnrollResult> {
    const descriptor = await hashFromUploadUrl(this.uploadRoot, photoUrl);
    return {
      providerRef: `local:${employeeCode}`,
      status: 'ACTIVE',
      descriptor,
    };
  }

  async verify(
    enrollment: { photoUrl: string; descriptorJson?: number[] | null },
    punchPhotoUrl: string,
    _employeeCode: string,
  ): Promise<FaceVerifyResult> {
    const punchHash = await hashFromUploadUrl(this.uploadRoot, punchPhotoUrl);
    const fromPortrait = await portraitMatchScoreFromUploadUrls(
      this.uploadRoot,
      enrollment.photoUrl,
      punchPhotoUrl,
    );
    const fromDescriptor =
      enrollment.descriptorJson?.length
        ? cosineSimilarity(enrollment.descriptorJson, punchHash)
        : 0;
    const fromSingleCrop = cosineSimilarity(
      await hashFromUploadUrl(this.uploadRoot, enrollment.photoUrl),
      punchHash,
    );
    const confidence = Math.max(fromDescriptor, fromSingleCrop, fromPortrait);
    const match = confidence >= this.matchThreshold;
    return {
      match,
      confidence,
      liveness: match ? Math.min(0.95, confidence) : confidence * 0.5,
      provider: 'local-hash',
    };
  }
}

export class StubHrmFaceProvider implements HrmFaceProvider {
  async enroll(_photoUrl: string, employeeCode: string): Promise<FaceEnrollResult> {
    return { providerRef: `stub:${employeeCode}`, status: 'ACTIVE' };
  }

  async verify(
    _enrollment: { photoUrl: string },
    punchPhotoUrl: string,
    _employeeCode: string,
  ): Promise<FaceVerifyResult> {
    const hasPhoto = Boolean(punchPhotoUrl?.trim());
    return {
      match: hasPhoto,
      confidence: hasPhoto ? 0.85 : 0,
      liveness: hasPhoto ? 0.75 : 0,
      provider: 'stub',
    };
  }
}

/** Use Rekognition on real AWS (not MinIO-only local stacks). */
export function shouldUseHrmRekognitionFaceProvider(): boolean {
  const mode = (process.env.HRM_FACE_PROVIDER ?? 'auto').toLowerCase();
  if (mode === 'rekognition') return true;
  if (mode === 'local' || mode === 'stub') return false;
  if (mode === 'auto') {
    const s3Endpoint = process.env.AWS_S3_ENDPOINT?.trim();
    if (s3Endpoint) return false;
    return Boolean(process.env.AWS_REGION?.trim());
  }
  return false;
}

export function getHrmFaceProvider(uploadRoot: string): HrmFaceProvider {
  const mode = (process.env.HRM_FACE_PROVIDER ?? 'auto').toLowerCase();
  if (mode === 'stub') return new StubHrmFaceProvider();
  if (shouldUseHrmRekognitionFaceProvider()) {
    return new RekognitionFaceProvider(uploadRoot);
  }
  return new LocalHashFaceProvider(uploadRoot);
}
