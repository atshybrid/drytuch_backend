import type { ReceiveLine, StockRequest } from './stock-types';

export function effectiveDispatchedQty(
  line: Record<string, unknown>,
  opts?: { inTransit?: boolean },
): number {
  const requested = Math.max(Number(line.requestedQty ?? line.quantity ?? 0), 0);
  const depot = Math.max(Number(line.depotDispatchQty ?? 0), 0);
  const factory = Math.max(Number(line.factoryDispatchQty ?? 0), 0);
  const dispatchQty = Number(line.dispatchQty ?? NaN);
  /** Child BSR: show qty on truck (depot leg), not planned factory balance. */
  if (factory > 0 && depot > 0) return depot;
  if (Number.isFinite(dispatchQty) && dispatchQty >= 0 && dispatchQty > 0 && !(factory > 0 && dispatchQty > depot && depot > 0)) {
    return dispatchQty;
  }
  const quantity = Number(line.quantity ?? NaN);
  if (Number.isFinite(quantity) && quantity >= 0 && quantity > 0 && opts?.inTransit) return 0;
  if (depot > 0) return depot;
  if (factory > 0 && requested > 0) return Math.min(requested, factory);
  return requested;
}

export function stockRequestRequestedTotal(req: {
  lines?: Array<{ quantity?: number }>;
  qtySummary?: { requestedTotal?: number };
}): number {
  const fromApi = Number(req.qtySummary?.requestedTotal ?? NaN);
  if (Number.isFinite(fromApi) && fromApi >= 0) return fromApi;
  return (req.lines ?? []).reduce((s, l) => s + Math.max(Number(l.quantity ?? 0), 0), 0);
}

function parseDispatchedQty(line: Record<string, unknown>): number {
  return effectiveDispatchedQty(line);
}

function parseRequestedQty(line: Record<string, unknown>): number {
  return Number(line.quantity ?? line.requestedQty ?? line.dispatchQty ?? 0);
}

export function buildReceiveLines(req: StockRequest): ReceiveLine[] {
  let dispatch: Array<{ variantId: string; productName: string; dispatchedQty: number }> = [];
  if (req.dispatchLines?.length) {
    dispatch = req.dispatchLines.map((l) => ({
      variantId: l.variantId,
      productName: l.productName ?? 'Product',
      dispatchedQty: parseDispatchedQty(l as Record<string, unknown>),
    }));
  }
  const hasPositive = dispatch.some((l) => l.dispatchedQty > 0);
  if (!hasPositive && req.lines?.length) {
    dispatch = req.lines.map((l) => ({
      variantId: l.variantId,
      productName: l.productName ?? 'Product',
      dispatchedQty: Number(l.quantity ?? 0),
    }));
  }
  return dispatch
    .filter((l) => l.dispatchedQty > 0)
    .map((l) => ({
      ...l,
      variantName: (l as { variantName?: string }).variantName,
      imageUrl: (l as { imageUrl?: string }).imageUrl,
      receivedQty: l.dispatchedQty,
      damageQty: 0,
      damageNote: '',
      damagePhotos: [],
      saved: false,
    }));
}

/** Read-only / detail view for pending, approved, received, and rejected requests. */
export function buildRequestDetailLines(req: StockRequest): ReceiveLine[] {
  const receiptLines = req.receiveReceipt?.lines;
  if (req.status === 'RECEIVED' && receiptLines?.length) {
    return receiptLines.map((row, idx) => {
      const damageQty = Number(row.damageQty ?? 0);
      const receivedQty = Number(row.receivedQty ?? row.goodQty ?? 0);
      return {
        variantId: row.variantId ?? `receipt-${idx}`,
        productName: row.productName ?? 'Product',
        dispatchedQty: Number(row.dispatchedQty ?? receivedQty + damageQty),
        receivedQty,
        damageQty,
        damageNote: '',
        damagePhotos: [],
        saved: true,
      };
    });
  }

  let rows: Array<{ variantId: string; productName: string; variantName?: string; qty: number }> = [];
  if (req.dispatchLines?.length) {
    rows = req.dispatchLines.map((l) => {
      const requested = Math.max(
        Number((l as { requestedQty?: number }).requestedQty ?? 0),
        Number(l.quantity ?? 0),
      );
      const dispatched = parseDispatchedQty(l as Record<string, unknown>);
      return {
        variantId: l.variantId,
        productName: l.productName ?? 'Product',
        variantName: l.variantName,
        qty: req.status === 'RECEIVED' ? requested || dispatched : dispatched || requested,
      };
    });
  } else if (req.lines?.length) {
    rows = req.lines.map((l) => ({
      variantId: l.variantId,
      productName: l.productName ?? 'Product',
      variantName: l.variantName,
      qty: parseRequestedQty(l as Record<string, unknown>),
    }));
  }

  return rows
    .filter((l) => l.qty > 0)
    .map((l) => ({
      variantId: l.variantId,
      productName: l.productName,
      variantName: l.variantName,
      dispatchedQty: l.qty,
      receivedQty: 0,
      damageQty: 0,
      damageNote: '',
      damagePhotos: [],
      saved: true,
    }));
}
