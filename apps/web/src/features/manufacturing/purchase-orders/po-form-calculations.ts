import { isHoneyRawMaterial, isPackagingRawMaterial } from '../products/raw-material-filters';
import type { PoCategory, PoDraftLine, PoRawProduct } from './po-form.types';

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

export function isHoneyRaw(p: PoRawProduct) {
  return isHoneyRawMaterial(p);
}

export function isPackagingRaw(p: PoRawProduct) {
  return isPackagingRawMaterial(p);
}

export function productsForPoCategory(products: PoRawProduct[], poCategory: PoCategory) {
  const withVariant = products.filter((p) => p.defaultVariantId);
  if (poCategory === 'HONEY_PROCUREMENT') {
    return withVariant.filter(isHoneyRaw);
  }
  return withVariant.filter(isPackagingRaw);
}

export function isHoneyPo(poCategory: PoCategory) {
  return poCategory === 'HONEY_PROCUREMENT';
}

export function newPoLine(): PoDraftLine {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    variantId: '',
    productName: '',
    cansOrdered: '',
    estKgPerCan: '',
    quantity: '',
    rate: '',
  };
}

export function poLineFromProduct(product: PoRawProduct, poCategory: PoCategory): PoDraftLine {
  return {
    ...newPoLine(),
    variantId: product.defaultVariantId ?? '',
    productName: product.name,
    rate: product.buyPrice != null ? String(product.buyPrice) : '',
    estKgPerCan: isHoneyPo(poCategory) && product.primaryUom === 'KG' ? '25' : '',
  };
}

export function lineQty(line: PoDraftLine, poCategory: PoCategory) {
  if (isHoneyPo(poCategory)) {
    const cans = Number(line.cansOrdered);
    const kg = Number(line.estKgPerCan);
    if (cans > 0 && kg > 0) return cans * kg;
    return 0;
  }
  return Number(line.quantity) || 0;
}

export function lineTotal(line: PoDraftLine, poCategory: PoCategory) {
  const qty = lineQty(line, poCategory);
  const rate = Number(line.rate) || 0;
  return round2(qty * rate);
}

export function isLineValid(line: PoDraftLine, poCategory: PoCategory) {
  if (!line.variantId || line.rate === '' || Number(line.rate) < 0) return false;
  if (isHoneyPo(poCategory)) {
    const cans = Number(line.cansOrdered);
    const kg = Number(line.estKgPerCan);
    return cans > 0 && kg > 0;
  }
  return Number(line.quantity) > 0;
}

export function summarizePo(lines: PoDraftLine[], poCategory: PoCategory) {
  const valid = lines.filter((l) => isLineValid(l, poCategory));
  const subtotal = valid.reduce((sum, line) => sum + lineTotal(line, poCategory), 0);
  return {
    valid,
    subtotal: round2(subtotal),
    grandTotal: round2(subtotal),
  };
}

export function poCategoryLabel(cat?: string) {
  if (cat === 'HONEY_PROCUREMENT') return 'Raw honey';
  if (cat === 'PACKAGING') return 'Packaging';
  return cat?.replace(/_/g, ' ') ?? '—';
}

export type PoWarehouseOption = {
  id: string;
  name: string;
  code?: string;
  warehouseKind?: string | null;
  legalEntityId?: string | null;
  branchLegalEntityId?: string | null;
  effectiveLegalEntityId?: string | null;
  registrationMode?: string | null;
};

export function resolveWarehouseLegalEntityId(w: PoWarehouseOption): string | null {
  return w.effectiveLegalEntityId ?? w.legalEntityId ?? w.branchLegalEntityId ?? null;
}

/** Primary GST company for procurement — flagged entity, else settings link, else sole entity. */
export function resolvePrimaryLegalEntityId(
  entities: Array<{ id: string; isPrimary?: boolean }>,
  settingsLegalEntityId?: string | null,
): string | null {
  const flagged = entities.find((e) => e.isPrimary)?.id;
  if (flagged) return flagged;
  if (settingsLegalEntityId) return settingsLegalEntityId;
  if (entities.length === 1) return entities[0].id;
  return null;
}

/** Raw honey & packaging POs deliver only to primary-company factory godowns / central depots. */
export function warehousesForPoDelivery(
  warehouses: PoWarehouseOption[],
  poCategory: PoCategory,
  primaryLegalEntityId?: string | null,
): PoWarehouseOption[] {
  if (poCategory !== 'HONEY_PROCUREMENT' && poCategory !== 'PACKAGING') {
    return warehouses;
  }
  const primaryId = primaryLegalEntityId ?? null;

  return warehouses.filter((w) => {
    const kind = (w.warehouseKind ?? '').toUpperCase();
    if (poCategory === 'HONEY_PROCUREMENT') {
      if (kind !== 'FACTORY') return false;
    } else if (kind !== 'FACTORY' && kind !== 'DEPOT') {
      return false;
    }

    const entityId = resolveWarehouseLegalEntityId(w);
    if (primaryId) {
      return entityId === primaryId;
    }
    if (w.registrationMode === 'SEPARATE_REGISTRATION') return false;
    return true;
  });
}

/** Alias — plant masters (tanks, receiving, etc.) use same scope as raw honey PO delivery. */
export function warehousesForPrimaryFactory(
  warehouses: PoWarehouseOption[],
  primaryLegalEntityId?: string | null,
): PoWarehouseOption[] {
  return warehousesForPoDelivery(warehouses, 'HONEY_PROCUREMENT', primaryLegalEntityId);
}
