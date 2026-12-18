/** GST UQC–aligned unit codes (must exist in master.unit_of_measures). */

export type MfgUomOption = { value: string; label: string; hint?: string };

/** Bulk honey — kg, cans, litres */
export const HONEY_RAW_UOMS: MfgUomOption[] = [
  { value: 'KG', label: 'Kilogram (KG)' },
  { value: 'GM', label: 'Gram (GM)' },
  { value: 'LTR', label: 'Litre (LTR)' },
  { value: 'ML', label: 'Millilitre (ML)' },
  { value: 'CAN', label: 'Can (CAN)' },
  { value: 'PCS', label: 'Pieces (PCS)' },
];

export const HONEY_SECONDARY_UOMS: MfgUomOption[] = [
  { value: '', label: '— None —' },
  { value: 'CAN', label: 'Can (CAN)', hint: 'e.g. 27.5 kg per can' },
  { value: 'BAG', label: 'Bag (BAG)' },
  { value: 'BOX', label: 'Box (BOX)' },
  { value: 'CARTON', label: 'Carton (CTN)' },
];

/** Packaging — bottles, jars, packets (stock usually in count) */
export const PACKAGING_PRIMARY_UOMS: MfgUomOption[] = [
  { value: 'PCS', label: 'Pieces / Units (PCS)' },
  { value: 'NOS', label: 'Numbers (NOS)' },
  { value: 'BTL', label: 'Bottle (BTL)' },
  { value: 'JAR', label: 'Jar (JAR)' },
  { value: 'PAC', label: 'Packet (PAC)' },
  { value: 'BOX', label: 'Box (BOX)' },
  { value: 'BAG', label: 'Bag (BAG)' },
  { value: 'CARTON', label: 'Carton (CTN)' },
  { value: 'KG', label: 'Kilogram (KG)' },
  { value: 'GM', label: 'Gram (GM)' },
];

export const PACKAGING_SECONDARY_UOMS: MfgUomOption[] = [
  { value: '', label: '— None —' },
  { value: 'CARTON', label: 'Carton (CTN)', hint: 'e.g. 24 pcs per carton' },
  { value: 'BOX', label: 'Box (BOX)' },
  { value: 'BAG', label: 'Bag (BAG)' },
  { value: 'PAC', label: 'Packet (PAC)' },
];

export const GENERIC_RAW_UOMS: MfgUomOption[] = [
  { value: 'PCS', label: 'Pieces (PCS)' },
  { value: 'KG', label: 'Kilogram (KG)' },
  { value: 'GM', label: 'Gram (GM)' },
  { value: 'LTR', label: 'Litre (LTR)' },
  { value: 'BOX', label: 'Box (BOX)' },
];

export function primaryUomOptions(rawMaterialClass: string, productKind: string): MfgUomOption[] {
  if (productKind !== 'RAW_MATERIAL') {
    return [
      { value: 'GM', label: 'Gram (GM)' },
      { value: 'KG', label: 'Kilogram (KG)' },
      { value: 'PCS', label: 'Pieces (PCS)' },
    ];
  }
  if (rawMaterialClass === 'PACKAGING') return PACKAGING_PRIMARY_UOMS;
  if (rawMaterialClass === 'HONEY') return HONEY_RAW_UOMS;
  return GENERIC_RAW_UOMS;
}

export function secondaryUomOptions(rawMaterialClass: string): MfgUomOption[] {
  if (rawMaterialClass === 'PACKAGING') return PACKAGING_SECONDARY_UOMS;
  if (rawMaterialClass === 'HONEY') return HONEY_SECONDARY_UOMS;
  return [
    { value: '', label: '— None —' },
    { value: 'BOX', label: 'Box (BOX)' },
    { value: 'CARTON', label: 'Carton (CTN)' },
  ];
}

export function defaultPrimaryUomForRawClass(rawMaterialClass: string): string {
  if (rawMaterialClass === 'PACKAGING') return 'PCS';
  if (rawMaterialClass === 'HONEY') return 'KG';
  return 'PCS';
}

export function defaultSecondaryUomForRawClass(rawMaterialClass: string): string {
  if (rawMaterialClass === 'PACKAGING') return '';
  if (rawMaterialClass === 'HONEY') return 'CAN';
  return '';
}
