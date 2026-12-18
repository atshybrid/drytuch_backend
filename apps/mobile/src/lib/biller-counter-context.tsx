import { createContext, useContext } from 'react';
import type { BillerCounterGateValue } from '../hooks/use-biller-counter-gate';

export const BillerCounterContext = createContext<BillerCounterGateValue | null>(null);

export function useBillerCounterContext(): BillerCounterGateValue | null {
  return useContext(BillerCounterContext);
}
