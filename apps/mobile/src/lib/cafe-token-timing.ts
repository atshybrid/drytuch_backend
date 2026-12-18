import { formatElapsedMinutes } from './cafe-token-phase';

export type TokenTimingInput = {
  billedAt?: string | null;
  readyAt?: string | null;
  servedAt?: string | null;
  minutesPrep?: number | null;
  minutesAtCounter?: number | null;
  kitchenPhase?: string;
};

function diffMins(fromIso: string, untilMs: number) {
  const t = new Date(fromIso).getTime();
  if (!Number.isFinite(t)) return null;
  return Math.max(0, Math.round((untilMs - t) / 60000));
}

/** Live prep + counter wait labels (timers stop when served / order leaves queue). */
export function formatTokenTimingLine(row: TokenTimingInput, nowMs = Date.now()): string {
  const billed = row.billedAt;
  const ready = row.readyAt;
  if (!billed) return 'Not billed yet';

  let prep: number | null = row.minutesPrep ?? null;
  let counter: number | null = row.minutesAtCounter ?? null;

  if (ready) {
    const billedMs = new Date(billed).getTime();
    const readyMs = new Date(ready).getTime();
    if (Number.isFinite(billedMs) && Number.isFinite(readyMs)) {
      prep = Math.max(0, Math.round((readyMs - billedMs) / 60000));
    }
    if (!row.servedAt) {
      counter = diffMins(ready, nowMs);
    }
  } else {
    prep = diffMins(billed, nowMs);
    counter = null;
  }

  const parts: string[] = [];
  if (prep != null) {
    if (ready) {
      parts.push(`Prep ${formatElapsedMinutes(prep)}`);
    } else if (row.kitchenPhase === 'NEW') {
      parts.push(`Waiting kitchen ${formatElapsedMinutes(prep)}`);
    } else {
      parts.push(`Cooking ${formatElapsedMinutes(prep)}`);
    }
  }
  if (ready && counter != null) {
    parts.push(`At counter ${formatElapsedMinutes(counter)}`);
  }
  return parts.join(' · ');
}
