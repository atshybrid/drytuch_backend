import { BadRequestException } from '@nestjs/common';
import {
  ManufactureBatchStatus,
  ManufactureStockTransferStatus,
  ManufactureSupplyBillStatus,
  WarehouseKind,
  Prisma,
} from '@gumasta/database';
import { PrismaService } from '../../common/prisma/prisma.service';
import { formatFgBatchNoDisplay } from './manufacturing-fg-batch-no.util';

type LotDb = Prisma.TransactionClient | PrismaService;

export type FifoAllocation = {
  productionBatchId: string | null;
  lotNo: string | null;
  expiryDate: Date | null;
};

async function batchExpiryMap(
  tx: Prisma.TransactionClient,
  tenantId: string,
  batchIds: string[],
) {
  if (!batchIds.length) return new Map<string, { lotNo: string | null; expiryDate: Date | null }>();
  const runs = await tx.manufacturePackingRun.findMany({
    where: { tenantId, productionBatchId: { in: batchIds } },
    include: { tankLot: { select: { lotNo: true, expiryDate: true } } },
    orderBy: { packedAt: 'desc' },
  });
  const map = new Map<string, { lotNo: string | null; expiryDate: Date | null }>();
  for (const run of runs) {
    if (!run.productionBatchId || map.has(run.productionBatchId)) continue;
    map.set(run.productionBatchId, {
      lotNo: run.tankLot?.lotNo ?? null,
      expiryDate: run.tankLot?.expiryDate ?? null,
    });
  }
  return map;
}

/** When no FG batch exists for variant (e.g. opening stock), resolve lot from packing/tank trace. */
async function resolveLotFallback(
  tx: LotDb,
  tenantId: string,
  variantId: string,
): Promise<FifoAllocation | null> {
  const variant = await tx.tenantProductVariant.findFirst({
    where: { id: variantId, tenantId },
    select: { tenantProductId: true },
  });
  if (!variant) return null;

  const productId = variant.tenantProductId;

  const productBatch = await tx.manufactureProductionBatch.findFirst({
    where: {
      tenantId,
      productId,
      status: ManufactureBatchStatus.RELEASED,
      quantityRemaining: { gt: 0 },
    },
    orderBy: [{ producedAt: 'asc' }, { createdAt: 'asc' }],
  });
  if (productBatch) {
    const expiryMap = await batchExpiryMap(tx, tenantId, [productBatch.id]);
    const meta = expiryMap.get(productBatch.id);
    return {
      productionBatchId: productBatch.id,
      lotNo: meta?.lotNo?.trim() || null,
      expiryDate: meta?.expiryDate ?? null,
    };
  }

  const bomIds = (
    await tx.manufactureBom.findMany({
      where: { tenantId, finishedProductId: productId, isActive: true },
      select: { id: true },
    })
  ).map((b) => b.id);

  if (bomIds.length) {
    const packingRun = await tx.manufacturePackingRun.findFirst({
      where: { tenantId, bomId: { in: bomIds } },
      include: { tankLot: { select: { lotNo: true, expiryDate: true } } },
      orderBy: { packedAt: 'asc' },
    });
    if (packingRun?.tankLot) {
      return {
        productionBatchId: packingRun.productionBatchId,
        lotNo: packingRun.tankLot.lotNo ?? null,
        expiryDate: packingRun.tankLot.expiryDate,
      };
    }
  }

  const tankLot = await tx.manufactureTankLot.findFirst({
    where: {
      tenantId,
      linkedFinishedProductId: productId,
      lotNo: { not: null },
    },
    orderBy: [{ sealedAt: 'asc' }, { createdAt: 'asc' }],
  });
  if (tankLot) {
    return {
      productionBatchId: null,
      lotNo: tankLot.lotNo,
      expiryDate: tankLot.expiryDate,
    };
  }

  const anyPacking = await tx.manufacturePackingRun.findFirst({
    where: { tenantId },
    include: { tankLot: { select: { lotNo: true, expiryDate: true } } },
    orderBy: { packedAt: 'asc' },
  });
  if (anyPacking?.tankLot?.lotNo) {
    return {
      productionBatchId: anyPacking.productionBatchId,
      lotNo: anyPacking.tankLot.lotNo,
      expiryDate: anyPacking.tankLot.expiryDate,
    };
  }

  return null;
}

/** Deduct FG stock from oldest production batches first (FIFO). */
export async function allocateFifoProductionBatches(
  tx: Prisma.TransactionClient,
  tenantId: string,
  variantId: string,
  warehouseId: string,
  quantityPcs: number,
  productLabel?: string,
): Promise<FifoAllocation> {
  if (quantityPcs <= 0) {
    return { productionBatchId: null, lotNo: null, expiryDate: null };
  }

  const batches = await tx.manufactureProductionBatch.findMany({
    where: {
      tenantId,
      variantId,
      warehouseId,
      status: ManufactureBatchStatus.RELEASED,
      quantityRemaining: { gt: 0 },
    },
    orderBy: [{ producedAt: 'asc' }, { createdAt: 'asc' }],
  });

  if (!batches.length) {
    const fallback = await resolveLotFallback(tx, tenantId, variantId);
    return fallback ?? { productionBatchId: null, lotNo: null, expiryDate: null };
  }

  let remaining = quantityPcs;
  const taken: Array<{ id: string; batchNo: string; qty: number }> = [];

  const outboundByBatch = await sumOutboundPcsByProductionBatch(tx, tenantId, batches.map((b) => b.id));

  for (const batch of batches) {
    if (remaining <= 0) break;
    const avail = await resolveBatchAvailablePcs(tx, tenantId, batch, outboundByBatch);
    const take = Math.min(avail, remaining);
    if (take <= 0) continue;

    await tx.manufactureProductionBatch.update({
      where: { id: batch.id },
      data: { quantityRemaining: avail - take },
    });

    taken.push({ id: batch.id, batchNo: batch.batchNo, qty: take });
    remaining -= take;
  }

  if (remaining > 0.0001) {
    throw new BadRequestException(
      `Insufficient batch stock for ${productLabel ?? 'item'}: short ${remaining} pcs (FIFO)`,
    );
  }

  if (!taken.length) {
    return { productionBatchId: null, lotNo: null, expiryDate: null };
  }

  const expiryMap = await batchExpiryMap(tx, tenantId, taken.map((t) => t.id));
  const lotParts = taken
    .map((t) => {
      const label = t.batchNo?.trim();
      if (!label) return null;
      return taken.length === 1 ? label : `${label} (${t.qty})`;
    })
    .filter((x): x is string => Boolean(x));

  const primary = taken[0];
  const primaryMeta = expiryMap.get(primary.id);

  return {
    productionBatchId: primary.id,
    lotNo: primary.batchNo?.trim() || (lotParts.length ? lotParts.join(', ') : null),
    expiryDate: primaryMeta?.expiryDate ?? null,
  };
}

export type OutletFifoLotRow = {
  productionBatchId: string;
  /** FG production batch (what counter / transfer picks). */
  batchNo: string;
  /** Sealed tank lot TL-… for trace only (optional). */
  lotNo: string | null;
  expiryDate: string | null;
  quantityRemaining: number;
};

function supplyBillLineStockPcs(line: {
  quantity: Prisma.Decimal | number;
  freeQty?: Prisma.Decimal | number | null;
  uom?: string | null;
}): number {
  const qty = Number(line.quantity);
  const free = Number(line.freeQty ?? 0);
  const uom = (line.uom ?? 'PCS').trim();
  const caseMatch = /^CASE[×x](\d+)/i.exec(uom);
  if (caseMatch) {
    const upc = Math.max(1, Number(caseMatch[1]) || 12);
    return (qty + free) * upc;
  }
  return qty + free;
}

/** PCS still available on a batch after posted supply bills / transfers (fixes stale quantity_remaining). */
export function effectiveBatchRemainingPcs(
  quantityProduced: number,
  quantityRemaining: number,
  outboundPcs: number,
): number {
  const produced = Math.max(0, quantityProduced);
  const remaining = Math.max(0, quantityRemaining);
  const out = Math.max(0, outboundPcs);
  const capFromProduced = Math.max(0, produced - out);
  return Math.min(remaining, capFromProduced);
}

export async function sumOutboundPcsByProductionBatch(
  prisma: LotDb,
  tenantId: string,
  batchIds: string[],
): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  if (!batchIds.length) return map;

  const billLines = await prisma.manufactureSupplyBillLine.findMany({
    where: {
      productionBatchId: { in: batchIds },
      supplyBill: {
        tenantId,
        status: { not: ManufactureSupplyBillStatus.CANCELLED },
      },
    },
    select: {
      productionBatchId: true,
      quantity: true,
      freeQty: true,
      uom: true,
    },
  });
  for (const line of billLines) {
    if (!line.productionBatchId) continue;
    const pcs = supplyBillLineStockPcs(line);
    map.set(line.productionBatchId, (map.get(line.productionBatchId) ?? 0) + pcs);
  }

  const transferLines = await prisma.manufactureStockTransferLine.findMany({
    where: {
      tenantId,
      productionBatchId: { in: batchIds },
      transfer: {
        status: {
          notIn: [ManufactureStockTransferStatus.DRAFT, ManufactureStockTransferStatus.CANCELLED],
        },
      },
    },
    select: { productionBatchId: true, quantity: true },
  });
  for (const line of transferLines) {
    if (!line.productionBatchId) continue;
    const pcs = Number(line.quantity);
    map.set(line.productionBatchId, (map.get(line.productionBatchId) ?? 0) + pcs);
  }

  return map;
}

async function resolveBatchAvailablePcs(
  tx: LotDb,
  tenantId: string,
  batch: {
    id: string;
    quantityProduced: Prisma.Decimal | number;
    quantityRemaining: Prisma.Decimal | number;
  },
  outboundByBatch?: Map<string, number>,
): Promise<number> {
  let outbound = outboundByBatch?.get(batch.id);
  if (outbound == null) {
    const m = await sumOutboundPcsByProductionBatch(tx, tenantId, [batch.id]);
    outbound = m.get(batch.id) ?? 0;
  }
  const effective = effectiveBatchRemainingPcs(
    Number(batch.quantityProduced),
    Number(batch.quantityRemaining),
    outbound,
  );
  const stored = Number(batch.quantityRemaining);
  if (effective < stored - 0.0001 && 'manufactureProductionBatch' in tx) {
    await tx.manufactureProductionBatch.update({
      where: { id: batch.id },
      data: { quantityRemaining: effective },
    });
  }
  return effective;
}

function skuAliasSet(sku: string | null | undefined): string[] {
  if (!sku?.trim()) return [];
  const s = sku.trim();
  const out = new Set<string>([s]);
  if (s.includes('-TS-')) out.add(s.replace('-TS-', '-'));
  if (s.includes('-KA-')) out.add(s.replace('-KA-', '-'));
  return [...out];
}

/** Branch / child-catalog variant id → all tenant variant ids sharing SKU aliases (for depot lot lookup). */
export async function expandFifoLookupVariantIds(
  prisma: LotDb,
  tenantId: string,
  requestedVariantIds: string[],
): Promise<{ queryIds: string[]; idsForRequested: (requestedId: string) => string[] }> {
  const unique = [...new Set(requestedVariantIds.filter(Boolean))];
  const empty = () => ({ queryIds: [] as string[], idsForRequested: (id: string) => [id] });
  if (!unique.length) return empty();

  const variants = await prisma.tenantProductVariant.findMany({
    where: { tenantId, id: { in: unique }, deletedAt: null },
    select: { id: true, sku: true },
  });
  const aliasSkus = new Set<string>();
  const aliasesByRequested = new Map<string, string[]>();
  for (const v of variants) {
    const aliases = skuAliasSet(v.sku);
    aliasesByRequested.set(v.id, aliases);
    for (const a of aliases) aliasSkus.add(a);
  }
  const pool = aliasSkus.size
    ? await prisma.tenantProductVariant.findMany({
        where: { tenantId, sku: { in: [...aliasSkus] }, deletedAt: null },
        select: { id: true, sku: true },
      })
    : [];
  const idsBySku = new Map<string, string[]>();
  for (const pv of pool) {
    if (!pv.sku) continue;
    const list = idsBySku.get(pv.sku) ?? [];
    list.push(pv.id);
    idsBySku.set(pv.sku, list);
  }

  const groups = new Map<string, Set<string>>();
  for (const id of unique) {
    const set = new Set<string>([id]);
    for (const sku of aliasesByRequested.get(id) ?? skuAliasSet(null)) {
      for (const pid of idsBySku.get(sku) ?? []) set.add(pid);
    }
    groups.set(id, set);
  }
  const queryIds = [...new Set([...groups.values()].flatMap((s) => [...s]))];
  return {
    queryIds,
    idsForRequested: (requestedId: string) => [...(groups.get(requestedId) ?? new Set([requestedId]))],
  };
}

/** Collapse duplicate rows for the same production batch id. */
export function mergeOutletLotsByBatchId(rows: OutletFifoLotRow[]): OutletFifoLotRow[] {
  const groups = new Map<string, OutletFifoLotRow>();
  for (const row of rows) {
    const prev = groups.get(row.productionBatchId);
    if (!prev) {
      groups.set(row.productionBatchId, { ...row });
      continue;
    }
    prev.quantityRemaining += row.quantityRemaining;
  }
  return [...groups.values()];
}

/** Branch counter on-hand is ledger truth — batch rows must not exceed it (FIFO order). */
export function capOutletLotsToOnHand(lots: OutletFifoLotRow[], onHandPcs: number): OutletFifoLotRow[] {
  const onHand = Math.max(0, Number(onHandPcs) || 0);
  if (onHand <= 0 || !lots.length) return [];
  let remaining = onHand;
  const capped: OutletFifoLotRow[] = [];
  for (const lot of lots) {
    if (remaining <= 0) break;
    const qty = Number(lot.quantityRemaining) || 0;
    if (qty <= 0) continue;
    const take = Math.min(remaining, qty);
    capped.push({ ...lot, quantityRemaining: take });
    remaining -= take;
  }
  return capped;
}

/** @deprecated Use mergeOutletLotsByBatchId — tank-lot merge hid distinct FG batches. */
export function mergeOutletLotsByTankLotNo(rows: OutletFifoLotRow[]): OutletFifoLotRow[] {
  return mergeOutletLotsByBatchId(rows);
}

/**
 * Split dispatch qty across all released FG batches that share the same tank lot no. (FIFO).
 */
export async function splitQuantityAcrossTankLotNo(
  prisma: LotDb,
  tenantId: string,
  warehouseId: string,
  sourceVariantId: string,
  quantity: number,
  opts?: { preferredProductionBatchId?: string; lotNo?: string },
): Promise<
  Array<{ productionBatchId: string; quantity: number; lotNo: string; expiryDate: string | null }>
> {
  const qty = Number(quantity) || 0;
  if (qty <= 0) return [];

  const batches = await prisma.manufactureProductionBatch.findMany({
    where: {
      tenantId,
      warehouseId,
      variantId: sourceVariantId,
      status: ManufactureBatchStatus.RELEASED,
      quantityRemaining: { gt: 0 },
    },
    orderBy: [{ producedAt: 'asc' }, { createdAt: 'asc' }],
  });
  if (!batches.length) {
    throw new BadRequestException('No released stock for this product in the selected godown');
  }

  const expiryMap = await batchExpiryMap(prisma as Prisma.TransactionClient, tenantId, batches.map((b) => b.id));

  const requested = opts?.lotNo?.trim() ?? '';

  if (opts?.preferredProductionBatchId) {
    const batch = batches.find((b) => b.id === opts.preferredProductionBatchId);
    if (!batch) {
      throw new BadRequestException('Selected FG batch is no longer available — refresh and try again');
    }
    const avail = Number(batch.quantityRemaining);
    if (qty > avail + 0.0001) {
      throw new BadRequestException(
        `Only ${avail} pcs left in batch ${batch.batchNo}${qty > avail ? ` (asked ${qty})` : ''}`,
      );
    }
    const meta = expiryMap.get(batch.id);
    return [
      {
        productionBatchId: batch.id,
        quantity: qty,
        lotNo: batch.batchNo?.trim() || requested || meta?.lotNo?.trim() || '',
        expiryDate: meta?.expiryDate?.toISOString().slice(0, 10) ?? null,
      },
    ];
  }

  let sameLot = requested
    ? batches.filter((b) => b.batchNo?.trim() === requested)
    : [];
  if (!sameLot.length && requested) {
    sameLot = batches.filter((b) => expiryMap.get(b.id)?.lotNo?.trim() === requested);
  }
  if (!sameLot.length) {
    const only = batches[0];
    const meta = expiryMap.get(only.id);
    const fallback = only.batchNo?.trim() || meta?.lotNo?.trim() || '';
    if (!fallback) {
      throw new BadRequestException('Batch number missing on selected stock');
    }
    sameLot = batches.filter(
      (b) =>
        b.batchNo?.trim() === fallback || expiryMap.get(b.id)?.lotNo?.trim() === fallback,
    );
  }
  if (!sameLot.length) {
    throw new BadRequestException(`Batch ${requested || '—'} is no longer available for dispatch`);
  }

  const lotNo =
    sameLot[0].batchNo?.trim() ||
    expiryMap.get(sameLot[0].id)?.lotNo?.trim() ||
    requested;

  let left = qty;
  const slices: Array<{
    productionBatchId: string;
    quantity: number;
    lotNo: string;
    expiryDate: string | null;
  }> = [];
  for (const batch of sameLot) {
    if (left <= 0) break;
    const avail = Number(batch.quantityRemaining);
    const take = Math.min(left, avail);
    if (take <= 0) continue;
    const meta = expiryMap.get(batch.id);
    slices.push({
      productionBatchId: batch.id,
      quantity: take,
      lotNo,
      expiryDate: meta?.expiryDate?.toISOString().slice(0, 10) ?? null,
    });
    left -= take;
  }
  if (left > 0.0001) {
    const got = qty - left;
    throw new BadRequestException(
      `Only ${got} pcs available in batch ${lotNo}${got < qty ? ` (asked ${qty})` : ''}`,
    );
  }
  return slices;
}

export function depotStorageBatchNo(plantBatchNo: string, depotWarehouseId: string): string {
  const base = plantBatchNo.trim();
  const tag = depotWarehouseId.replace(/-/g, '').slice(0, 12);
  return `${base}#${tag}`;
}

export function displayFgBatchNo(storedBatchNo: string): string {
  const raw = storedBatchNo.trim();
  const idx = raw.indexOf('#');
  return idx > 0 ? raw.slice(0, idx).trim() : raw;
}

/** Sealed tank trace lot TL-… — not the FG batch shown at counter. */
export function isTankTraceLot(code: string): boolean {
  return /^TL-/i.test(code.trim());
}

/** Counter stock / sales — batchNo is always FG; tank stays in lotNo only. */
export function counterFgBatchLabel(
  productionBatchNo: string | null | undefined,
  productionBatchId: string,
  tankLotNo?: string | null,
): { batchNo: string; lotNo: string | null } {
  const raw = productionBatchNo?.trim() || '';
  const tank = tankLotNo?.trim() || null;
  const batchNo =
    raw && !isTankTraceLot(raw)
      ? formatFgBatchNoDisplay(displayFgBatchNo(raw))
      : `FG-${productionBatchId.slice(-8).toUpperCase()}`;
  return { batchNo, lotNo: tank };
}

/** Idempotent: mirror received plant lots into depot warehouse production batches (unique batch_no per tenant). */
export async function ensureDepotBatchesFromInboundTransfers(
  prisma: Prisma.TransactionClient | PrismaService,
  tenantId: string,
  depotWarehouseId: string,
  variantIds: string[],
): Promise<void> {
  if (!variantIds.length) return;

  const inbound = await prisma.manufactureStockTransferLine.findMany({
    where: {
      tenantId,
      tenantProductVariantId: { in: variantIds },
      transfer: {
        toWarehouseId: depotWarehouseId,
        status: ManufactureStockTransferStatus.RECEIVED,
      },
    },
    select: {
      tenantProductVariantId: true,
      quantity: true,
      productionBatchId: true,
      lotNo: true,
    },
  });

  const netByPlantBatch = new Map<string, { plantBatchId: string; variantId: string; qty: number }>();

  const depotWhIds = await prisma.warehouse.findMany({
    where: { tenantId, warehouseKind: WarehouseKind.DEPOT },
    select: { id: true },
  });
  const depotWhIdList = depotWhIds.map((w) => w.id);

  for (const line of inbound) {
    const qty = Number(line.quantity);
    if (qty <= 0) continue;
    let plantBatchId = line.productionBatchId?.trim() || '';
    if (!plantBatchId && line.lotNo?.trim()) {
      const lot = line.lotNo.trim();
      const byLot = await prisma.manufactureProductionBatch.findFirst({
        where: {
          tenantId,
          OR: [{ batchNo: lot }, { batchNo: { startsWith: `${lot}#` } }],
          ...(depotWhIdList.length ? { warehouseId: { notIn: depotWhIdList } } : {}),
        },
        orderBy: [{ producedAt: 'desc' }, { createdAt: 'desc' }],
        select: { id: true },
      });
      plantBatchId = byLot?.id ?? '';
    }
    if (!plantBatchId) continue;
    const key = plantBatchId;
    const prev = netByPlantBatch.get(key);
    if (prev) prev.qty += qty;
    else netByPlantBatch.set(key, { plantBatchId, variantId: line.tenantProductVariantId, qty });
  }

  const outbound = await prisma.manufactureStockTransferLine.findMany({
    where: {
      tenantId,
      tenantProductVariantId: { in: variantIds },
      transfer: {
        fromWarehouseId: depotWarehouseId,
        status: {
          notIn: [ManufactureStockTransferStatus.DRAFT, ManufactureStockTransferStatus.CANCELLED],
        },
      },
    },
    select: { productionBatchId: true, quantity: true },
  });
  for (const line of outbound) {
    const id = line.productionBatchId?.trim();
    if (!id || !netByPlantBatch.has(id)) continue;
    const row = netByPlantBatch.get(id)!;
    row.qty = Math.max(0, row.qty - Number(line.quantity));
  }

  for (const { plantBatchId, qty, variantId: depotVariantId } of netByPlantBatch.values()) {
    if (qty <= 0) continue;
    const plant = await prisma.manufactureProductionBatch.findFirst({
      where: { id: plantBatchId, tenantId },
    });
    if (!plant) continue;
    const storageNo = depotStorageBatchNo(plant.batchNo, depotWarehouseId);
    const existingMirror = await prisma.manufactureProductionBatch.findFirst({
      where: { tenantId, batchNo: storageNo },
    });

    const outbound = await sumOutboundPcsByProductionBatch(prisma, tenantId, [plantBatchId]);
    const effectiveAtPlant = effectiveBatchRemainingPcs(
      Number(plant.quantityProduced),
      Number(plant.quantityRemaining),
      outbound.get(plantBatchId) ?? 0,
    );

    const atPlant = plant.warehouseId !== depotWarehouseId;

    /** Full transfer to depot — keep one FG batch row (packing run + trace stay on plant batch id). */
    if (atPlant && effectiveAtPlant <= 0.0001) {
      await prisma.manufactureProductionBatch.update({
        where: { id: plant.id },
        data: {
          warehouseId: depotWarehouseId,
          quantityRemaining: qty,
          quantityProduced: Math.max(Number(plant.quantityProduced), qty),
          variantId: depotVariantId,
          status: ManufactureBatchStatus.RELEASED,
        },
      });
      if (existingMirror && existingMirror.id !== plant.id) {
        await prisma.manufactureProductionBatch.update({
          where: { id: existingMirror.id },
          data: { quantityRemaining: 0 },
        });
      }
      continue;
    }

    if (existingMirror) {
      await prisma.manufactureProductionBatch.update({
        where: { id: existingMirror.id },
        data: {
          quantityRemaining: qty,
          quantityProduced: Math.max(Number(existingMirror.quantityProduced), qty),
          status: ManufactureBatchStatus.RELEASED,
          variantId: depotVariantId,
        },
      });
    } else {
      await prisma.manufactureProductionBatch.create({
        data: {
          tenantId,
          batchNo: storageNo,
          workOrderId: plant.workOrderId,
          productId: plant.productId,
          variantId: depotVariantId,
          warehouseId: depotWarehouseId,
          quantityProduced: qty,
          quantityRemaining: qty,
          unitCost: plant.unitCost,
          status: ManufactureBatchStatus.RELEASED,
          producedAt: plant.producedAt,
          releasedAt: new Date(),
        },
      });
    }
  }
}

/** Released FG batches for outlet pickers (one row per production batch). */
export async function listOutletFifoLots(
  prisma: Prisma.TransactionClient | PrismaService,
  tenantId: string,
  warehouseId: string,
  variantIds: string[],
): Promise<Map<string, OutletFifoLotRow[]>> {
  const map = new Map<string, OutletFifoLotRow[]>();
  if (!variantIds.length) return map;

  const wh = await prisma.warehouse.findFirst({
    where: { id: warehouseId, tenantId },
    select: { warehouseKind: true },
  });
  if (wh?.warehouseKind === WarehouseKind.DEPOT) {
    await ensureDepotBatchesFromInboundTransfers(prisma, tenantId, warehouseId, variantIds);
  }

  const batchWhere = {
    tenantId,
    warehouseId,
    variantId: { in: variantIds },
    status: ManufactureBatchStatus.RELEASED,
    quantityRemaining: { gt: 0 },
  };

  const batches = await prisma.manufactureProductionBatch.findMany({
    where: batchWhere,
    orderBy: [{ producedAt: 'asc' }, { createdAt: 'asc' }],
  });
  if (!batches.length) return map;

  const outboundByBatch = await sumOutboundPcsByProductionBatch(
    prisma,
    tenantId,
    batches.map((b) => b.id),
  );

  const expiryMap = await batchExpiryMap(
    prisma as Prisma.TransactionClient,
    tenantId,
    batches.map((b) => b.id),
  );

  for (const batch of batches) {
    const avail = effectiveBatchRemainingPcs(
      Number(batch.quantityProduced),
      Number(batch.quantityRemaining),
      outboundByBatch.get(batch.id) ?? 0,
    );
    if (avail <= 0) continue;
    const meta = expiryMap.get(batch.id);
    const tankLotNo = meta?.lotNo?.trim() || null;
    const { batchNo, lotNo } = counterFgBatchLabel(batch.batchNo, batch.id, tankLotNo);
    const row: OutletFifoLotRow = {
      productionBatchId: batch.id,
      batchNo,
      lotNo,
      expiryDate: meta?.expiryDate?.toISOString().slice(0, 10) ?? null,
      quantityRemaining: avail,
    };
    const list = map.get(batch.variantId) ?? [];
    list.push(row);
    map.set(batch.variantId, list);
  }
  for (const [variantId, list] of map) {
    map.set(variantId, mergeOutletLotsByBatchId(list));
  }
  return map;
}

/** Deduct from a chosen production batch (counter lot pick); otherwise FIFO. */
export async function allocateProductionBatchForSale(
  tx: Prisma.TransactionClient,
  tenantId: string,
  variantId: string,
  warehouseId: string,
  quantityPcs: number,
  productLabel?: string,
  preferredProductionBatchId?: string | null,
): Promise<FifoAllocation> {
  if (quantityPcs <= 0) {
    return { productionBatchId: null, lotNo: null, expiryDate: null };
  }

  if (preferredProductionBatchId) {
    const batch = await tx.manufactureProductionBatch.findFirst({
      where: {
        id: preferredProductionBatchId,
        tenantId,
        variantId,
        warehouseId,
        status: ManufactureBatchStatus.RELEASED,
        quantityRemaining: { gt: 0 },
      },
    });
    if (!batch) {
      throw new BadRequestException('Selected batch is no longer available — refresh stock and try again');
    }
    const avail = await resolveBatchAvailablePcs(tx, tenantId, batch);
    if (avail <= 0) {
      throw new BadRequestException('Selected batch is no longer available — refresh stock and try again');
    }
    if (quantityPcs > avail + 0.0001) {
      throw new BadRequestException(
        `Only ${avail} pcs left in batch ${batch.batchNo}${productLabel ? ` (${productLabel})` : ''}`.trim(),
      );
    }
    await tx.manufactureProductionBatch.update({
      where: { id: batch.id },
      data: { quantityRemaining: avail - quantityPcs },
    });
    const expiryMap = await batchExpiryMap(tx, tenantId, [batch.id]);
    const meta = expiryMap.get(batch.id);
    const rawBatch = batch.batchNo?.trim() || '';
    const lotNo = rawBatch
      ? formatFgBatchNoDisplay(displayFgBatchNo(rawBatch))
      : meta?.lotNo?.trim() || null;
    return {
      productionBatchId: batch.id,
      lotNo,
      expiryDate: meta?.expiryDate ?? null,
    };
  }

  return allocateFifoProductionBatches(tx, tenantId, variantId, warehouseId, quantityPcs, productLabel);
}

/** Read-only FIFO preview for sale screen (no stock deduction). */
export async function previewFifoLot(
  prisma: Prisma.TransactionClient | { manufactureProductionBatch: Prisma.TransactionClient['manufactureProductionBatch']; manufacturePackingRun: Prisma.TransactionClient['manufacturePackingRun'] },
  tenantId: string,
  variantId: string,
  warehouseId?: string,
) {
  const batches = await prisma.manufactureProductionBatch.findMany({
    where: {
      tenantId,
      variantId,
      ...(warehouseId ? { warehouseId } : {}),
      status: ManufactureBatchStatus.RELEASED,
      quantityRemaining: { gt: 0 },
    },
    orderBy: [{ producedAt: 'asc' }, { createdAt: 'asc' }],
    take: 1,
  });
  if (!batches.length) {
    const fallback = await resolveLotFallback(prisma as Prisma.TransactionClient, tenantId, variantId);
    if (!fallback?.lotNo) return null;
    return {
      productionBatchId: fallback.productionBatchId,
      batchNo: fallback.lotNo,
      lotNo: fallback.lotNo,
      expiryDate: fallback.expiryDate?.toISOString().slice(0, 10) ?? null,
      quantityRemaining: 0,
    };
  }
  const batch = batches[0];
  const expiryMap = await batchExpiryMap(prisma as Prisma.TransactionClient, tenantId, [batch.id]);
  const meta = expiryMap.get(batch.id);
  const rawBatch = batch.batchNo?.trim() || '';
  const { batchNo, lotNo } = counterFgBatchLabel(rawBatch, batch.id, meta?.lotNo?.trim() || null);
  return {
    productionBatchId: batch.id,
    batchNo,
    lotNo,
    expiryDate: meta?.expiryDate?.toISOString().slice(0, 10) ?? null,
    quantityRemaining: Number(batch.quantityRemaining),
  };
}

/** Fill missing lot/expiry on saved bill lines (print + old bills). */
export async function enrichBillLinesWithLot(
  prisma: LotDb,
  tenantId: string,
  lines: Array<{
    tenantProductVariantId: string;
    lotNo?: string | null;
    expiryDate?: Date | string | null;
    productionBatchId?: string | null;
  }>,
) {
  const out = [];
  for (const line of lines) {
    if (line.lotNo) {
      out.push(line);
      continue;
    }
    const fallback = await resolveLotFallback(prisma, tenantId, line.tenantProductVariantId);
    if (!fallback) {
      out.push(line);
      continue;
    }
    out.push({
      ...line,
      lotNo: fallback.lotNo,
      expiryDate: fallback.expiryDate,
      productionBatchId: line.productionBatchId ?? fallback.productionBatchId,
    });
  }
  return out;
}
