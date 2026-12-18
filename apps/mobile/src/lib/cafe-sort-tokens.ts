import type { PendingTokenRow } from '../components/cafe/CafePendingTokensList';

function billedAtMs(row: PendingTokenRow): number {
  if (!row.billedAt) return 0;
  const t = new Date(row.billedAt).getTime();
  return Number.isFinite(t) ? t : 0;
}

/** Newest tokens first; ready/partial bubble up among same bill minute. */
export function sortCafeDeskTokens(tokens: PendingTokenRow[]): PendingTokenRow[] {
  const serveRank = (p: string) => {
    if (p === 'READY') return 0;
    if (p === 'PARTIAL_READY') return 1;
    return 2;
  };
  return [...tokens].sort((a, b) => {
    const tb = billedAtMs(b);
    const ta = billedAtMs(a);
    if (tb !== ta) return tb - ta;
    const ra = serveRank(a.pickupPhase ?? '');
    const rb = serveRank(b.pickupPhase ?? '');
    if (ra !== rb) return ra - rb;
    return (a.minutesSinceBill ?? 0) - (b.minutesSinceBill ?? 0);
  });
}

export function sortKitchenTokenGroups<T extends { createdAt?: string; allReady?: boolean }>(
  groups: T[],
): T[] {
  return [...groups].sort((a, b) => {
    const tb = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const ta = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    if (tb !== ta) return tb - ta;
    if (a.allReady !== b.allReady) return a.allReady ? 1 : -1;
    return 0;
  });
}
