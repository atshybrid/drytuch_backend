import { ApiError } from '@gumasta/mobile-api';

export type FacePunchErrorKind = 'mismatch' | 'not_enrolled' | 'network' | 'location' | 'live' | 'other';

export function facePunchErrorFromUnknown(e: unknown): { message: string; httpStatus?: number } {
  if (e instanceof ApiError) {
    const extra = e.errors?.length ? ` ${e.errors.join(' ')}` : '';
    return { message: `${e.message}${extra}`.trim(), httpStatus: e.status };
  }
  if (e instanceof Error) return { message: e.message };
  return { message: 'Could not verify face' };
}

export function classifyFacePunchError(message: string, httpStatus?: number): FacePunchErrorKind {
  const m = message.toLowerCase();
  if (httpStatus === 0) return 'network';
  if (httpStatus === 400) {
    if (m.includes('not enrolled') || m.includes('re-enroll') || m.includes('missing on server')) {
      return 'not_enrolled';
    }
    return 'mismatch';
  }
  if (m.includes('face did not match') || m.includes('did not match')) return 'mismatch';
  if (m.includes('not enrolled') || m.includes('re-enroll') || m.includes('missing on server')) {
    return 'not_enrolled';
  }
  if (
    m.includes('cannot reach api') ||
    m.includes('network request failed') ||
    (m.includes('network problem') && httpStatus !== 400)
  ) {
    return 'network';
  }
  if (httpStatus && httpStatus >= 500) return 'mismatch';
  if (m.includes('away') && m.includes('limit')) return 'location';
  if (m.includes('live face') || m.includes('move slightly') || m.includes('still photo')) return 'live';
  return 'other';
}

export function facePunchFailTitle(kind: FacePunchErrorKind): string {
  switch (kind) {
    case 'mismatch':
      return 'Face not matched';
    case 'not_enrolled':
      return 'Face not enrolled';
    case 'network':
      return 'Network problem';
    case 'location':
      return 'Outside branch area';
    case 'live':
      return 'Live check failed';
    default:
      return 'Could not check in';
  }
}
