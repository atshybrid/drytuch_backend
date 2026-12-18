import { manufacturingApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import { prepareFaceUploadUri } from '../../lib/face-liveness-capture';
import { facePunchErrorFromUnknown } from '../../lib/face-punch-errors';
import type { FaceKind, FaceResult } from './types';

export type FacePunchContext = {
  employeeId: string;
  employeeName: string;
  punchType: 'CHECK_IN' | 'CHECK_OUT' | 'VISIT';
  branchId?: string | null;
  workSiteId?: string;
  workSiteName?: string;
  coords: { latitude: number; longitude: number; accuracy?: number };
  geoRules: {
    enabled: boolean;
    radiusM: number;
    lat: number | null;
    lng: number | null;
    label: string;
  } | null;
  distanceM: number | null;
  isVisit: boolean;
};

export function faceKindFromPunch(punchType: string): FaceKind {
  return punchType === 'CHECK_OUT' ? 'out' : 'in';
}

export function buildLocationLabel(
  geoRules: FacePunchContext['geoRules'],
  distanceM: number | null,
  geoMessage: string | null,
): string {
  if (geoRules?.enabled && distanceM != null) {
    if (distanceM <= geoRules.radiusM) {
      return `Location verified · ${Math.round(distanceM)} m`;
    }
    return `Outside ${geoRules.label} · ${Math.round(distanceM)} m`;
  }
  return geoMessage ? `GPS · ${geoMessage}` : 'Getting location…';
}

function punchTimeLabel() {
  return new Date().toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  });
}

function geoBlock(ctx: FacePunchContext, timeLabel: string): FaceResult | null {
  if (ctx.geoRules?.enabled && ctx.distanceM != null && ctx.distanceM > ctx.geoRules.radiusM) {
    return {
      ok: false,
      name: ctx.employeeName,
      timeLabel,
      error: `You are ${Math.round(ctx.distanceM)}m away (limit ${ctx.geoRules.radiusM}m).`,
    };
  }
  return null;
}

async function uploadPunchPhoto(photoUri: string): Promise<string> {
  const file = await prepareFaceUploadUri(photoUri);
  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      if (attempt > 0) await new Promise((r) => setTimeout(r, 500));
      const up = await manufacturingApi.uploadHrmDocument(file);
      const photoUrl = unwrapData<{ url?: string }>(up.data).url;
      if (!photoUrl) throw new Error('Photo upload failed');
      return photoUrl;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Photo upload failed');
}

function resolvePunchType(ctx: FacePunchContext, kind: FaceKind) {
  return ctx.punchType === 'VISIT' ? 'VISIT' : kind === 'out' ? 'CHECK_OUT' : 'CHECK_IN';
}

export async function submitFacePunchHrVerify(
  photoUri: string,
  kind: FaceKind,
  ctx: FacePunchContext,
): Promise<FaceResult> {
  const timeLabel = punchTimeLabel();
  if (!photoUri) {
    return { ok: false, name: ctx.employeeName, timeLabel, error: 'Could not capture photo. Try again.' };
  }
  const blocked = geoBlock(ctx, timeLabel);
  if (blocked) return blocked;

  try {
    const photoUrl = await uploadPunchPhoto(photoUri);
    const punchType = resolvePunchType(ctx, kind);
    const res = await manufacturingApi.hrmAttendanceHrVerifyRequest({
      employeeId: ctx.employeeId,
      punchType,
      photoUrl,
      punchedAt: new Date().toISOString(),
      ...(ctx.branchId ? { retailBranchId: ctx.branchId } : {}),
      ...(ctx.workSiteId ? { workSiteId: ctx.workSiteId } : {}),
      latitude: ctx.coords.latitude,
      longitude: ctx.coords.longitude,
      accuracyM: ctx.coords.accuracy,
    });
    const payload = unwrapData<{ message?: string }>(res.data);
    return {
      ok: true,
      pendingHr: true,
      name: ctx.employeeName,
      timeLabel,
      subtitle: payload.message ?? 'Waiting for HR approval',
      tags: [
        { label: 'Photo sent to HR', tone: 'warn' as const },
        { label: 'Location saved', tone: 'ok' as const },
      ],
    };
  } catch (e) {
    const { message, httpStatus } = facePunchErrorFromUnknown(e);
    return { ok: false, name: ctx.employeeName, timeLabel, error: message, httpStatus };
  }
}

export async function verifyFacePunchPhoto(
  photoUri: string,
  kind: FaceKind,
  ctx: FacePunchContext,
): Promise<FaceResult> {
  const timeLabel = punchTimeLabel();

  if (!photoUri) {
    return { ok: false, name: ctx.employeeName, timeLabel, error: 'Could not capture photo. Try again.' };
  }

  const blocked = geoBlock(ctx, timeLabel);
  if (blocked) return blocked;

  try {
    const photoUrl = await uploadPunchPhoto(photoUri);

    const punchType = resolvePunchType(ctx, kind);

    const punchRes = await manufacturingApi.hrmAttendancePunch({
      employeeId: ctx.employeeId,
      punchType,
      punchSource: 'MOBILE',
      photoUrl,
      punchedAt: new Date().toISOString(),
      ...(ctx.branchId ? { retailBranchId: ctx.branchId } : {}),
      ...(ctx.workSiteId ? { workSiteId: ctx.workSiteId } : {}),
      latitude: ctx.coords.latitude,
      longitude: ctx.coords.longitude,
      accuracyM: ctx.coords.accuracy,
    });

    const punchPayload = unwrapData<{
      punch?: { confidenceScore?: number | null; livenessScore?: number | null };
    }>(punchRes.data);
    const confidence = punchPayload.punch?.confidenceScore;
    const matchPct =
      confidence != null && Number.isFinite(confidence)
        ? Math.round(Math.min(100, Math.max(0, confidence * 100)))
        : undefined;

    const tags = [
      { label: kind === 'out' ? 'Checked out' : 'Checked in', tone: 'ok' as const },
      { label: 'Location verified', tone: 'ok' as const },
      { label: 'Live photo saved', tone: 'ok' as const },
    ];

    return {
      ok: true,
      matchPct,
      name: ctx.employeeName,
      timeLabel,
      subtitle: ctx.isVisit
        ? ctx.workSiteName ?? 'Shop visit'
        : ctx.geoRules?.label ?? 'Branch',
      tags,
    };
  } catch (e) {
    const { message, httpStatus } = facePunchErrorFromUnknown(e);
    return { ok: false, name: ctx.employeeName, timeLabel, error: message, httpStatus };
  }
}
