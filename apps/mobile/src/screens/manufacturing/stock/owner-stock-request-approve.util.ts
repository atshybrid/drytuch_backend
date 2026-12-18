export type FactoryLotOption = {
  productionBatchId: string;
  batchNo: string;
  lotNo?: string | null;
  expiryDate?: string | null;
  quantityRemaining: number;
};

export type OwnerStockRequestLine = {
  variantId: string;
  productName?: string;
  variantName?: string;
  quantity: number;
  availableStock?: number;
  factoryWarehouseName?: string;
  suggestedUnitCost?: number;
  factoryLots?: FactoryLotOption[];
};

export type LotAllocRow = {
  key: string;
  productionBatchId: string;
  quantity: number;
};

export function formatFactoryLotLabel(lot: FactoryLotOption): string {
  const batch = lot.batchNo?.trim() || '—';
  const exp = lot.expiryDate
    ? new Date(lot.expiryDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    : '';
  const tank = lot.lotNo?.trim();
  const tankPart = tank && tank !== lot.batchNo ? ` · TL ${tank}` : '';
  return `Batch ${batch}${exp ? ` · Exp ${exp}` : ''} · ${lot.quantityRemaining} pcs${tankPart}`;
}

export function defaultLotRows(asked: number, lots: FactoryLotOption[], maxTotal: number): LotAllocRow[] {
  let remaining = Math.min(Math.max(asked, 0), Math.max(maxTotal, 0));
  if (!lots.length) {
    return [{ key: '0', productionBatchId: '', quantity: remaining }];
  }
  const rows: LotAllocRow[] = [];
  for (const lot of lots) {
    if (remaining <= 0) break;
    const take = Math.min(remaining, lot.quantityRemaining);
    if (take <= 0) continue;
    rows.push({
      key: `${lot.productionBatchId}-${rows.length}`,
      productionBatchId: lot.productionBatchId,
      quantity: take,
    });
    remaining -= take;
  }
  if (!rows.length) {
    rows.push({
      key: lots[0].productionBatchId,
      productionBatchId: lots[0].productionBatchId,
      quantity: 0,
    });
  }
  return rows;
}

export function sumLotRows(rows: LotAllocRow[]) {
  return rows.reduce((s, r) => s + Math.max(Number(r.quantity) || 0, 0), 0);
}

export function initLineState(lines: OwnerStockRequestLine[]) {
  const lotRows: Record<string, LotAllocRow[]> = {};
  const unitCost: Record<string, string> = {};
  for (const l of lines) {
    const asked = Number(l.quantity);
    const avail = Number(l.availableStock ?? 0);
    const lots = l.factoryLots ?? [];
    lotRows[l.variantId] = defaultLotRows(asked, lots, avail);
    if (l.suggestedUnitCost != null && l.suggestedUnitCost > 0) {
      unitCost[l.variantId] = String(l.suggestedUnitCost);
    }
  }
  return { lotRows, unitCost };
}

export type ApproveStockRequestBody = {
  lines: Array<{
    variantId: string;
    quantity: number;
    unitCost?: number;
    allocations?: Array<{
      productionBatchId: string;
      quantity: number;
      lotNo?: string;
      expiryDate?: string;
    }>;
  }>;
  autoDispatch?: boolean;
};

export function buildApproveStockRequestBody(params: {
  lines: OwnerStockRequestLine[];
  lotRows: Record<string, LotAllocRow[]>;
  unitCost: Record<string, string>;
  skippedVariantIds: Set<string>;
}): { body?: ApproveStockRequestBody; error?: string } {
  const { lines, lotRows, unitCost, skippedVariantIds } = params;
  const approveLines = lines
    .filter((l) => !skippedVariantIds.has(l.variantId))
    .map((l) => {
      const rows = lotRows[l.variantId] ?? [];
      const lots = l.factoryLots ?? [];
      const quantity = sumLotRows(rows);
      const costRaw = unitCost[l.variantId]?.trim();
      const unitCostNum = costRaw ? Math.max(Number(costRaw) || 0, 0) : 0;
      const allocations = lots.length
        ? rows
            .filter((r) => r.productionBatchId && r.quantity > 0)
            .map((r) => {
              const lot = lots.find((x) => x.productionBatchId === r.productionBatchId);
              return {
                productionBatchId: r.productionBatchId,
                quantity: r.quantity,
                ...(lot?.lotNo ? { lotNo: lot.lotNo } : {}),
                ...(lot?.expiryDate ? { expiryDate: lot.expiryDate } : {}),
              };
            })
        : undefined;
      return {
        variantId: l.variantId,
        quantity,
        ...(unitCostNum > 0 ? { unitCost: unitCostNum } : {}),
        ...(allocations?.length ? { allocations } : {}),
      };
    })
    .filter((l) => l.quantity > 0);

  if (!approveLines.length) {
    return { error: 'No lines to dispatch — add qty or restore removed items.' };
  }

  for (const l of lines) {
    if (skippedVariantIds.has(l.variantId)) continue;
    const lots = l.factoryLots ?? [];
    if (!lots.length) continue;
    const rows = lotRows[l.variantId] ?? [];
    const total = sumLotRows(rows);
    const avail = Number(l.availableStock ?? 0);
    if (total > avail) {
      return { error: `${l.productName ?? 'Product'}: dispatch exceeds plant stock (${avail}).` };
    }
    for (const r of rows) {
      if (!r.productionBatchId && r.quantity > 0) {
        return { error: `Select a batch for ${l.productName ?? 'product'}.` };
      }
      const lot = lots.find((x) => x.productionBatchId === r.productionBatchId);
      if (lot && r.quantity > lot.quantityRemaining) {
        return { error: `Batch ${lot.batchNo} has only ${lot.quantityRemaining} pcs.` };
      }
    }
  }

  return { body: { lines: approveLines, autoDispatch: true } };
}
