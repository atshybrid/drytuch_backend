'use client';

import { useEffect, useState } from 'react';

/** Matches `isMobileViewport()` in mfg-auth — below Tailwind `lg` (1024px). */
export const MOBILE_VIEWPORT_MQ = '(max-width: 1023px)';

/** Responsive layout: mobile app chrome below lg, desktop web at lg+. */
export function useMobileViewport() {
  const [mobile, setMobile] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia(MOBILE_VIEWPORT_MQ);
    const sync = () => setMobile(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  return mobile;
}
