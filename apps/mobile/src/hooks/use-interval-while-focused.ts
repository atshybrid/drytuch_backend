import { useCallback } from 'react';
import { useFocusEffect } from '@react-navigation/native';

/** Run `tick` on screen focus and every `ms` until blur (e.g. biller waiting on manager approval). */
export function useIntervalWhileFocused(ms: number, enabled: boolean, tick: () => void) {
  useFocusEffect(
    useCallback(() => {
      if (!enabled) return;
      tick();
      const id = setInterval(tick, ms);
      return () => clearInterval(id);
    }, [enabled, ms, tick]),
  );
}
