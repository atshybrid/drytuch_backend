import { CafeKotStatus } from '@prisma/client';

export type KotItemJson = {
  name: string;
  qty: number;
  notes?: string;
  readyQty?: number;
  menuItemId?: string;
  imageUrl?: string | null;
};

export function parseKotItems(json: unknown): KotItemJson[] {
  if (!Array.isArray(json)) return [];
  return json.map((raw) => {
    const r = raw as Record<string, unknown>;
    const qty = Math.max(1, Math.round(Number(r.qty ?? r.quantity ?? 1)));
    const readyRaw = Number(r.readyQty ?? 0);
    const readyQty = Math.min(qty, Math.max(0, Number.isFinite(readyRaw) ? readyRaw : 0));
    return {
      name: String(r.name ?? r.itemName ?? 'Item').trim() || 'Item',
      qty,
      notes: r.notes != null ? String(r.notes) : undefined,
      readyQty,
      menuItemId: r.menuItemId != null ? String(r.menuItemId) : undefined,
      imageUrl: r.imageUrl != null ? String(r.imageUrl) : undefined,
    };
  });
}

export function serializeKotItems(items: KotItemJson[]) {
  return items.map((i) => ({
    name: i.name,
    qty: i.qty,
    ...(i.notes ? { notes: i.notes } : {}),
    readyQty: i.readyQty ?? 0,
    ...(i.menuItemId ? { menuItemId: i.menuItemId } : {}),
    ...(i.imageUrl ? { imageUrl: i.imageUrl } : {}),
  }));
}

export function kotItemFullyReady(item: KotItemJson): boolean {
  return (item.readyQty ?? 0) >= item.qty;
}

export function markKotItemsReadyInList(
  items: KotItemJson[],
  indexes: number[],
  markAll = false,
): KotItemJson[] {
  return items.map((item, i) => {
    if (markAll || indexes.includes(i)) {
      return { ...item, readyQty: item.qty };
    }
    return item;
  });
}

export function kotAllItemsReady(items: KotItemJson[]): boolean {
  return items.length > 0 && items.every(kotItemFullyReady);
}

export function kotStatusFromItems(
  items: KotItemJson[],
  current: CafeKotStatus,
): CafeKotStatus {
  if (current === CafeKotStatus.SERVED) {
    return current;
  }
  if (items.length === 0) return current;
  if (kotAllItemsReady(items)) return CafeKotStatus.READY;
  const anyReady = items.some((i) => (i.readyQty ?? 0) > 0);
  const anyStarted =
    anyReady ||
    current === CafeKotStatus.PREPARING ||
    current === CafeKotStatus.PRINTED;
  if (anyStarted) return CafeKotStatus.PREPARING;
  return current;
}

export type KitchenLine = { itemName: string; quantity: number };

export function aggregateOrderKitchen(
  kots: Array<{ itemsJson?: unknown; status?: CafeKotStatus }>,
) {
  /** Any ready qty (for desk / partial state). */
  const readyLines: KitchenLine[] = [];
  /** Lines fully done on KOT (ready qty = ordered qty). */
  const fullyReadyLines: KitchenLine[] = [];
  const pendingLines: KitchenLine[] = [];
  let totalUnits = 0;
  let readyUnits = 0;

  for (const kot of kots) {
    for (const item of parseKotItems(kot.itemsJson ?? [])) {
      const ready = Math.min(item.qty, item.readyQty ?? 0);
      const pending = item.qty - ready;
      totalUnits += item.qty;
      readyUnits += ready;
      if (ready > 0) {
        readyLines.push({ itemName: item.name, quantity: ready });
      }
      if (ready >= item.qty) {
        fullyReadyLines.push({ itemName: item.name, quantity: item.qty });
      }
      if (pending > 0) {
        pendingLines.push({ itemName: item.name, quantity: pending });
      }
    }
  }

  const orderKitchenComplete = totalUnits > 0 && readyUnits >= totalUnits;
  return {
    readyLines,
    fullyReadyLines,
    pendingLines,
    orderKitchenComplete,
    anyItemReady: readyUnits > 0,
  };
}
