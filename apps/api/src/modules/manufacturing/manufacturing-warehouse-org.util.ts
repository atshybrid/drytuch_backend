import { BadRequestException } from '@nestjs/common';

type WhLegal = {
  legalEntityId?: string | null;
  branch?: { legalEntityId?: string | null };
};

export function warehouseLegalEntityId(wh: WhLegal | null | undefined): string | null {
  if (!wh) return null;
  return wh.legalEntityId ?? wh.branch?.legalEntityId ?? null;
}

/**
 * Stock transfers are intra-GST-company only (branch ↔ branch / depot ↔ store).
 * Main manufacturing → child trading unit must use inter-company purchase + plant dispatch.
 */
/** Stock transfer notes tag for plant → child depot after internal sale (cross-GST allowed). */
export function icPoPlantDeliveryNotes(poNo: string, plantBillNo?: string) {
  const base = `Against ${poNo} · IC-PO plant delivery (GST on internal sale)`;
  const bill = plantBillNo?.trim();
  return bill ? `${base}\nPlant sale ${bill}` : base;
}

export function isIcPoPlantDeliveryTransfer(notes: string | null | undefined): boolean {
  if (!notes) return false;
  return /IC-PO-\d{4}-\d{4}/i.test(notes) && /plant delivery/i.test(notes);
}

export function assertIntraLegalEntityStockTransfer(
  fromWh: WhLegal,
  toWh: WhLegal,
  opts?: { fromLabel?: string; toLabel?: string },
) {
  const fromEntity = warehouseLegalEntityId(fromWh);
  const toEntity = warehouseLegalEntityId(toWh);

  if (!fromEntity || !toEntity) {
    throw new BadRequestException(
      'Map both warehouses to a GST company (Setup → Org) before internal stock transfer.',
    );
  }
  if (fromEntity !== toEntity) {
    throw new BadRequestException(
      `Stock transfer is only allowed within the same GST company (${opts?.fromLabel ?? 'from'} → ${opts?.toLabel ?? 'to'}). ` +
        'To move goods from the manufacturing company to a child company, raise an inter-company purchase order; the plant will dispatch after stock is available (or after production).',
    );
  }
}
