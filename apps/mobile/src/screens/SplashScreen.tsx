import React, { useCallback, useEffect, useRef } from 'react';
import { VideoSplash } from '../components/VideoSplash';
import { useAuth } from '../lib/auth-context';

/** Shown while session / fonts bootstrap — branded MP4 splash. */
export function SplashScreen() {
  const { pendingBiometricUnlock, unlockSessionWithBiometric } = useAuth();
  const unlockStarted = useRef(false);

  const tryUnlock = useCallback(() => {
    if (!pendingBiometricUnlock || unlockStarted.current) return;
    unlockStarted.current = true;
    void unlockSessionWithBiometric();
  }, [pendingBiometricUnlock, unlockSessionWithBiometric]);

  useEffect(() => {
    if (!pendingBiometricUnlock) return;
    const t = setTimeout(() => tryUnlock(), 4500);
    return () => clearTimeout(t);
  }, [pendingBiometricUnlock, tryUnlock]);

  return <VideoSplash showSpinnerAfter onClipEnd={tryUnlock} />;
}
