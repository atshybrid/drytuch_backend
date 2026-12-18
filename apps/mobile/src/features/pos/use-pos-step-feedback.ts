import { useCallback } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { posFeedback } from './pos-feedback';

/** Play step sound/haptic when a POS stack screen gains focus. */
export function usePosStepFeedback() {
  useFocusEffect(
    useCallback(() => {
      void posFeedback('step');
    }, []),
  );
}
