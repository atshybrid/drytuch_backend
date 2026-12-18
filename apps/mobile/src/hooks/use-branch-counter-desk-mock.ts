import { useCallback, useMemo, useState } from 'react';
import type { BranchCounterTodayPayload } from '../lib/branch-counter-types';
import {
  getMockCounterPayload,
  mockCloseCounterHandover,
  mockOpenCounter,
  MOCK_COUNTER_SCENARIO,
} from '../lib/branch-counter-mock';

/**
 * Mock counter desk state — replace with `useBranchCounterDesk()` after API approval.
 */
export function useBranchCounterDeskMock(isManager: boolean) {
  const [payload, setPayload] = useState<BranchCounterTodayPayload>(() =>
    getMockCounterPayload(isManager),
  );

  const reload = useCallback(async () => {
    setPayload(getMockCounterPayload(isManager));
  }, [isManager]);

  const openCounter = useCallback(async (openingCash: number) => {
    const next = mockOpenCounter(openingCash);
    setPayload(next);
    return next;
  }, []);

  const submitHandover = useCallback(async () => {
    mockCloseCounterHandover();
    setPayload(getMockCounterPayload(isManager));
  }, [isManager]);

  const scenario = MOCK_COUNTER_SCENARIO;

  return useMemo(
    () => ({
      payload,
      loading: false,
      scenario,
      reload,
      openCounter,
      submitHandover,
    }),
    [payload, scenario, reload, openCounter, submitHandover],
  );
}
