/** Aligns with product catalog tabs (Raw honey / Packaging). */
export type RawMaterialProductRef = {
  productKind?: string;
  rawMaterialClass?: string | null;
  honeyVariety?: string | null;
  name?: string;
  code?: string;
  primaryUom?: string | null;
};

export function isHoneyRawMaterial(p: RawMaterialProductRef): boolean {
  if (p.rawMaterialClass === 'HONEY') return true;
  if (p.rawMaterialClass === 'PACKAGING') return false;
  if (p.productKind !== 'RAW_MATERIAL') return false;
  if (p.honeyVariety) return true;
  if (p.primaryUom?.toUpperCase() === 'KG') return true;
  return /honey/i.test(`${p.name ?? ''} ${p.code ?? ''}`);
}

export function isPackagingRawMaterial(p: RawMaterialProductRef): boolean {
  if (p.rawMaterialClass === 'PACKAGING') return true;
  if (p.rawMaterialClass === 'HONEY') return false;
  return p.productKind === 'RAW_MATERIAL' && !isHoneyRawMaterial(p);
}
