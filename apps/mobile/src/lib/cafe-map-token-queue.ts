import type { PendingTokenRow } from '../components/cafe/CafePendingTokensList';
import { unwrapData } from './unwrap';

export type CafeOrderWorkflow = 'STANDARD' | 'SIMPLE';

export function mapCafeTokenQueueResponse(data: unknown): {
  tokens: PendingTokenRow[];
  orderWorkflow: CafeOrderWorkflow;
} {
  const tok = unwrapData<{
    tokens?: Array<Record<string, unknown>>;
    orderWorkflow?: string;
  }>(data);
  const orderWorkflow: CafeOrderWorkflow =
    tok.orderWorkflow === 'SIMPLE' ? 'SIMPLE' : 'STANDARD';
  const tokens = (tok.tokens ?? []).slice(0, 40).map((o, i) => {
    const rawLines = o.lines;
    const lines = Array.isArray(rawLines)
      ? (rawLines as Array<{ itemName?: string; quantity?: number; imageUrl?: string | null }>)
      : [];
    const tokenNo = o.tokenNo != null ? String(o.tokenNo) : '';
    const token = tokenNo || (o.billedAt ? 'Billed' : 'Open');
    const coverImageUrl =
      o.coverImageUrl != null
        ? String(o.coverImageUrl)
        : lines.find((l) => l.imageUrl)?.imageUrl ?? null;
    const simplePhase = o.simplePhase;
    return {
      id: String(o.id ?? i),
      token,
      orderType: o.orderType != null ? String(o.orderType) : undefined,
      tableNo: o.tableNo != null ? String(o.tableNo) : undefined,
      customerName: o.customerName != null ? String(o.customerName) : undefined,
      kitchenPhase: String(o.kitchenPhase ?? ''),
      pickupPhase: String(o.pickupPhase ?? ''),
      simplePhase:
        simplePhase === 'OPEN' || simplePhase === 'READY' || simplePhase === 'DONE'
          ? simplePhase
          : undefined,
      minutesSinceBill: o.minutesSinceBill != null ? Number(o.minutesSinceBill) : null,
      minutesSinceReady: o.minutesSinceReady != null ? Number(o.minutesSinceReady) : null,
      minutesPrep: o.minutesPrep != null ? Number(o.minutesPrep) : null,
      minutesAtCounter: o.minutesAtCounter != null ? Number(o.minutesAtCounter) : null,
      billedAt: o.billedAt != null ? String(o.billedAt) : null,
      readyAt: o.readyAt != null ? String(o.readyAt) : null,
      servedAt: o.servedAt != null ? String(o.servedAt) : null,
      lines,
      coverImageUrl,
      readyLines: Array.isArray(o.readyLines)
        ? (o.readyLines as Array<{ itemName?: string; quantity?: number; imageUrl?: string | null }>)
        : [],
      orderKitchenComplete: Boolean(o.orderKitchenComplete),
      billedByUserId: o.billedByUserId != null ? String(o.billedByUserId) : null,
    };
  });
  return { tokens, orderWorkflow };
}
