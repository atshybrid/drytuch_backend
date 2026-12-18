import type {
  GrnRecord,
  HoneyCanDraft,
  ReceivedQtyByVariant,
  ReceivingPoLine,
  ReceivingPurchaseOrder,
} from './receiving.types';

export function calcNet(gross: string, tare: string): string {
  if (!gross.trim() || !tare.trim()) return '';
  const g = Number(gross);
  const t = Number(tare);
  if (!Number.isFinite(g) || !Number.isFinite(t)) return '';
  const net = Math.max(0, g - t);
  return String(Math.round(net * 1000) / 1000);
}

export function canAutoNet(gross: string, tare: string) {
  return Boolean(gross.trim() && tare.trim());
}

/** PO expected net + empty can tare → typical gross on scale */
export function suggestGrossKg(poEstKg: number, tareKg: string): string {
  const t = Number(tareKg);
  if (!Number.isFinite(t) || t < 0 || !poEstKg) return '';
  return String(Math.round((poEstKg + t) * 1000) / 1000);
}

export type NetVarianceTone = 'ok' | 'warn' | 'alert';

export function netVsPoVariance(
  netKg: number,
  poEstKg: number,
): { deltaKg: number; pct: number; tone: NetVarianceTone } | null {
  if (!poEstKg || netKg <= 0) return null;
  const deltaKg = Math.round((netKg - poEstKg) * 1000) / 1000;
  const pct = Math.round((deltaKg / poEstKg) * 1000) / 10;
  const abs = Math.abs(pct);
  const tone: NetVarianceTone = abs <= 5 ? 'ok' : abs <= 12 ? 'warn' : 'alert';
  return { deltaKg, pct, tone };
}

export function effectiveNetKg(c: HoneyCanDraft): number {
  if (canAutoNet(c.grossWeightKg, c.tareWeightKg)) {
    return Number(calcNet(c.grossWeightKg, c.tareWeightKg)) || 0;
  }
  return Number(c.netWeightKg) || 0;
}

export function estKgPerCan(line: ReceivingPoLine): number {
  if (line.estKgPerCan && line.estKgPerCan > 0) return line.estKgPerCan;
  if (line.cansOrdered && line.cansOrdered > 0) {
    return line.quantityOrdered / line.cansOrdered;
  }
  return 25;
}

export function isHoneyPo(po?: ReceivingPurchaseOrder | null) {
  return po?.poCategory === 'HONEY_PROCUREMENT';
}

export function buildHoneyCanDrafts(lines: ReceivingPoLine[], barcodes: string[]): HoneyCanDraft[] {
  const drafts: HoneyCanDraft[] = [];
  let barcodeIdx = 0;
  for (const line of lines) {
    const estKg = estKgPerCan(line);
    const count = line.cansOrdered ?? Math.max(1, Math.round(line.quantityOrdered / estKg));
    for (let i = 1; i <= count; i++) {
      drafts.push({
        key: `${line.tenantProductVariantId}-${i}-${barcodeIdx}`,
        variantId: line.tenantProductVariantId,
        productName: line.productName,
        canIndex: i,
        previewBarcode: barcodes[barcodeIdx] ?? '8906201000000',
        poEstKg: estKg,
        poRate: line.rate,
        grossWeightKg: '',
        tareWeightKg: '',
        netWeightKg: '',
        ratePerKg: String(line.rate),
        weighed: false,
      });
      barcodeIdx += 1;
    }
  }
  return drafts;
}

/** Sum prior receipts from GRN history (client-side; backend does not maintain quantityReceived). */
export function computeReceivedByVariant(poId: string, grns: GrnRecord[]): ReceivedQtyByVariant {
  const map: ReceivedQtyByVariant = {};
  for (const grn of grns) {
    if (grn.purchaseOrderId !== poId || grn.status === 'CANCELLED') continue;
    if (grn.isHoneyReceive || (grn.canCount ?? 0) > 0) {
      for (const can of grn.honeyCans ?? []) {
        const vid = can.variantId ?? can.honeyTypeName ?? can.id;
        map[vid] = (map[vid] ?? 0) + Number(can.netWeightKg ?? 0);
      }
    } else {
      for (const line of grn.lines ?? []) {
        const vid = line.tenantProductVariantId ?? line.id;
        map[vid] = (map[vid] ?? 0) + Number(line.acceptedQty ?? line.netWeight ?? 0);
      }
    }
  }
  return map;
}

export function poHasAnyGrn(poId: string, grns: GrnRecord[]) {
  return grns.some((g) => g.purchaseOrderId === poId && g.status !== 'CANCELLED');
}

/**
 * Honey: APPROVED only, no prior GRN (backend marks PO RECEIVED on first honey GRN).
 * Packaging: APPROVED even with prior GRNs (backend allows multiple).
 */
export function filterReceivablePos(orders: ReceivingPurchaseOrder[], grns: GrnRecord[]) {
  const receivedHoneyPoIds = new Set(
    grns
      .filter((g) => g.purchaseOrderId && g.status !== 'CANCELLED' && (g.isHoneyReceive || (g.canCount ?? 0) > 0))
      .map((g) => g.purchaseOrderId as string),
  );

  return orders.filter((o) => {
    if (o.status !== 'APPROVED' && o.status !== 'PARTIAL') return false;
    if (isHoneyPo(o)) return !receivedHoneyPoIds.has(o.id);
    return true;
  });
}

export function receivingErrorMessage(error: unknown) {
  if (error instanceof Error) {
    const msg = error.message.toLowerCase();
    if (msg.includes('403') || msg.includes('forbidden')) {
      return 'You do not have permission for this receiving action.';
    }
    if (msg.includes('network') || msg.includes('fetch')) {
      return 'Network error — check your connection and try again.';
    }
    if (msg.includes('already posted') || msg.includes('already received')) {
      return error.message;
    }
    return error.message;
  }
  return 'Receiving action failed. Please try again.';
}
