'use client';

import { useEffect } from 'react';
import { captureVisitAttribution } from '@/lib/visit-attribution';

/** Records the ad / campaign / referrer of this visit once per page load. */
export function VisitAttributionCapture() {
  useEffect(() => {
    captureVisitAttribution();
  }, []);
  return null;
}
