import {
  CompareFacesCommand,
  DetectFacesCommand,
  RekognitionClient,
  type CompareFacesCommandOutput,
} from '@aws-sdk/client-rekognition';
import { loadImageBytesFromUploadUrl } from './hrm-face-hash.util';
import type { FaceEnrollResult, FaceVerifyResult, HrmFaceProvider } from './hrm-face-provider';

/** AWS CompareFaces Similarity is 0–100; we store confidence 0–1 in punches. */
export function resolveHrmFaceRekognitionMinSimilarity(): number {
  const raw = process.env.HRM_FACE_REKOGNITION_MIN_SIMILARITY?.trim();
  if (raw) {
    const n = Number(raw);
    if (Number.isFinite(n) && n >= 50 && n <= 100) return n;
  }
  return 85;
}

function bestFaceSimilarity(output: CompareFacesCommandOutput): number {
  const matches = output.FaceMatches ?? [];
  if (!matches.length) return 0;
  let max = 0;
  for (const m of matches) {
    const s = m.Similarity ?? 0;
    if (s > max) max = s;
  }
  return max;
}

function rekognitionClient(): RekognitionClient {
  const region = process.env.AWS_REGION?.trim() || 'ap-south-1';
  return new RekognitionClient({ region });
}

export class RekognitionFaceProvider implements HrmFaceProvider {
  constructor(
    private readonly uploadRoot: string,
    private readonly minSimilarity = resolveHrmFaceRekognitionMinSimilarity(),
  ) {}

  async enroll(photoUrl: string, employeeCode: string): Promise<FaceEnrollResult> {
    const bytes = await loadImageBytesFromUploadUrl(this.uploadRoot, photoUrl);
    const client = rekognitionClient();
    const out = await client.send(
      new DetectFacesCommand({
        Image: { Bytes: bytes },
        Attributes: ['DEFAULT'],
      }),
    );
    if (!out.FaceDetails?.length) {
      throw new Error('No face detected in enrollment photo — face the camera in good light.');
    }
    return {
      providerRef: `rekognition:${employeeCode}`,
      status: 'ACTIVE',
    };
  }

  async verify(
    enrollment: { photoUrl: string; descriptorJson?: number[] | null },
    punchPhotoUrl: string,
    _employeeCode: string,
  ): Promise<FaceVerifyResult> {
    const [sourceBytes, targetBytes] = await Promise.all([
      loadImageBytesFromUploadUrl(this.uploadRoot, enrollment.photoUrl),
      loadImageBytesFromUploadUrl(this.uploadRoot, punchPhotoUrl),
    ]);
    const client = rekognitionClient();
    let output: CompareFacesCommandOutput;
    try {
      output = await client.send(
        new CompareFacesCommand({
          SourceImage: { Bytes: sourceBytes },
          TargetImage: { Bytes: targetBytes },
          SimilarityThreshold: Math.max(0, this.minSimilarity - 5),
        }),
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Rekognition compare failed';
      throw new Error(`Face verification unavailable (${msg}). Check AWS credentials and region.`);
    }

    if (!output.SourceImageFace) {
      return {
        match: false,
        confidence: 0,
        liveness: 0.2,
        provider: 'rekognition',
      };
    }

    const similarity = bestFaceSimilarity(output);
    const confidence = similarity / 100;
    const match = similarity >= this.minSimilarity;
    return {
      match,
      confidence,
      liveness: match ? 0.88 : 0.35,
      provider: 'rekognition',
    };
  }
}
