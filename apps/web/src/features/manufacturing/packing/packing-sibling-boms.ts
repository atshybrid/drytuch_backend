export type PackBom = {
  id: string;
  honeySpec?: { honeyPerUnitKg: number } | null;
  finishedProduct?: {
    id: string;
    name?: string;
    code?: string;
    tenantBrandId?: string | null;
    tenantBrand?: { id: string } | null;
  } | null;
  finishedVariant?: { variantName?: string } | null;
};

function normalizeFgFamilyName(name: string): string {
  return name
    .replace(/^\[[^\]]+\]\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** Same honey fill + variant/size — different brand FG SKUs (multi-brand pack from one tank lot). */
export function bomPackFamilyKey(b: PackBom): string {
  const honey = b.honeySpec?.honeyPerUnitKg ?? 0;
  const varName = (b.finishedVariant?.variantName ?? 'std').trim().toLowerCase();
  const rawName = (b.finishedProduct?.name ?? '').trim();
  const nameNorm = normalizeFgFamilyName(rawName);
  const code = (b.finishedProduct?.code ?? '').trim().toUpperCase();
  const parts = code.split(/[-_/]/).filter(Boolean);
  const skip = new Set(['FG', 'SKU', 'PRD', 'FIN', 'CO', 'FOODS']);
  const tail = parts.filter((p) => !skip.has(p)).slice(-2).join('-') || parts[parts.length - 1] || code;
  const family = nameNorm.length >= 3 ? nameNorm : tail.toLowerCase();
  return `${honey}|${varName}|${family}`;
}

export function siblingBomsForMultiBrand(anchor: PackBom | undefined, allBoms: PackBom[]): PackBom[] {
  if (!anchor?.honeySpec) return [];
  const key = bomPackFamilyKey(anchor);
  return allBoms.filter((b) => b.honeySpec && bomPackFamilyKey(b) === key);
}

export type TankLotBrandRef = {
  linkedFinishedProduct?: {
    id: string;
    tenantBrandId?: string | null;
    tenantBrand?: { id: string } | null;
  } | null;
  linkedFinishedProductId?: string | null;
};

function brandIdOfProduct(
  p: { tenantBrandId?: string | null; tenantBrand?: { id: string } | null } | null | undefined,
): string {
  return p?.tenantBrandId ?? p?.tenantBrand?.id ?? '__plant__';
}

/** Sealed lots for the dropdown — unlinked lots are shared across brands (multi-brand pack). */
export function tankLotMatchesBrandFilter(
  lot: TankLotBrandRef,
  brandFilterId: string,
  allBoms: PackBom[],
): boolean {
  if (!brandFilterId) return true;
  const fg = lot.linkedFinishedProduct;
  if (!fg) return true;

  const lotBrand = brandIdOfProduct(fg);
  const direct =
    brandFilterId === '__plant__' ? lotBrand === '__plant__' : lotBrand === brandFilterId;
  if (direct) return true;

  const anchor = allBoms.find((b) => b.finishedProduct?.id === fg.id);
  if (!anchor) return false;
  const siblings = siblingBomsForMultiBrand(anchor, allBoms);
  if (siblings.length < 2) return false;
  return siblings.some((b) => {
    const pb = brandIdOfProduct(b.finishedProduct ?? undefined);
    return brandFilterId === '__plant__' ? pb === '__plant__' : pb === brandFilterId;
  });
}

export function bomsAvailableForTankLot(
  allBoms: PackBom[],
  selectedLot: {
    linkedFinishedProduct?: { id: string } | null;
    linkedFinishedProductId?: string | null;
    linkedFinishedProductIds?: string[];
    compatibleBomIds?: string[];
  } | undefined,
): PackBom[] {
  const linkedIds = [
    ...new Set(
      (selectedLot?.linkedFinishedProductIds?.length
        ? selectedLot.linkedFinishedProductIds
        : selectedLot?.linkedFinishedProduct?.id ?? selectedLot?.linkedFinishedProductId
          ? [selectedLot.linkedFinishedProduct?.id ?? selectedLot.linkedFinishedProductId!]
          : []) as string[],
    ),
  ].filter(Boolean);
  if (!linkedIds.length) return allBoms;

  const out = new Map<string, PackBom>();
  for (const linkedId of linkedIds) {
    const anchor = allBoms.find((b) => b.finishedProduct?.id === linkedId);
    const siblings = anchor ? siblingBomsForMultiBrand(anchor, allBoms) : [];
    if (siblings.length > 1) {
      for (const b of siblings) out.set(b.id, b);
      continue;
    }
    const forFg = allBoms.filter((b) => b.finishedProduct?.id === linkedId);
    for (const b of forFg) out.set(b.id, b);
  }
  if (out.size > 0) return [...out.values()];

  if (selectedLot?.compatibleBomIds?.length) {
    const allowed = new Set(selectedLot.compatibleBomIds);
    return allBoms.filter((b) => allowed.has(b.id));
  }
  return [];
}
