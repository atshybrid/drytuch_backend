import { useCallback, useEffect } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

/** Poll while the app is foregrounded (works for pollers mounted outside tab screens). */
export function useIntervalWhileAppActive(ms: number, enabled: boolean, tick: () => void) {
  useEffect(() => {
    if (!enabled) return;

    let interval: ReturnType<typeof setInterval> | null = null;

    const start = () => {
      tick();
      if (interval) clearInterval(interval);
      interval = setInterval(tick, ms);
    };

    const stop = () => {
      if (interval) {
        clearInterval(interval);
        interval = null;
      }
    };

    const onState = (state: AppStateStatus) => {
      if (state === 'active') start();
      else stop();
    };

    if (AppState.currentState === 'active') start();
    const sub = AppState.addEventListener('change', onState);
    return () => {
      sub.remove();
      stop();
    };
  }, [enabled, ms, tick]);
}
