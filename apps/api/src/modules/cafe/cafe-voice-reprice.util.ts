import { BadRequestException } from '@nestjs/common';
import { computeCafeOrderLine, sumCafeDraftTotals } from './cafe-order-pricing.util';
import type { CreateCafeOrderDto } from './dto/cafe.dto';

export type VoiceLineInput = {
  menuItemId: string;
  quantity: number;
};

export type RepricedVoiceLine = {
  menuItemId: string;
  itemName: string;
  quantity: number;
  unitPrice: number;
  gstPercent: number;
  lineSubtotal: number;
  taxAmount: number;
  lineTotal: number;
};

export type MenuItemForReprice = {
  id: string;
  name: string;
  price: number | { toString(): string };
  gstPercent: number | { toString(): string };
  isActive: boolean;
  deletedAt: Date | null;
};

/** Server-authoritative repricing from current menu rows (ignores stored draft prices). */
export function repriceVoiceDraftLines(
  lines: VoiceLineInput[],
  menuItems: MenuItemForReprice[],
): { repricedLines: RepricedVoiceLine[]; subtotal: number; tax: number; total: number } {
  if (!lines.length) {
    throw new BadRequestException('Voice cart is empty');
  }

  const itemMap = new Map(menuItems.map((m) => [m.id, m]));
  const repricedLines: RepricedVoiceLine[] = [];

  for (const line of lines) {
    const item = itemMap.get(line.menuItemId);
    if (!item || !item.isActive || item.deletedAt) {
      throw new BadRequestException('Invalid or inactive menu item in voice cart');
    }
    const qty = Number(line.quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new BadRequestException('Invalid quantity in voice cart');
    }
    const computed = computeCafeOrderLine(
      { price: Number(item.price), gstPercent: Number(item.gstPercent) },
      qty,
    );
    repricedLines.push({
      menuItemId: item.id,
      itemName: item.name,
      quantity: qty,
      unitPrice: computed.unitPrice,
      gstPercent: computed.gstPercent,
      lineSubtotal: computed.lineSubtotal,
      taxAmount: computed.taxAmount,
      lineTotal: computed.lineTotal,
    });
  }

  const totals = sumCafeDraftTotals(
    repricedLines.map((l) => ({
      lineSubtotal: l.lineSubtotal,
      taxAmount: l.taxAmount,
      lineTotal: l.lineTotal,
    })),
  );

  return { repricedLines, ...totals };
}

export function toCreateOrderDto(
  orderType: CreateCafeOrderDto['orderType'],
  repricedLines: RepricedVoiceLine[],
  opts: {
    tableId?: string;
    deliveryLocationId?: string;
    customerName?: string;
    deliveryNote?: string;
  },
): CreateCafeOrderDto {
  return {
    orderType,
    lines: repricedLines.map((l) => ({
      menuItemId: l.menuItemId,
      quantity: l.quantity,
    })),
    tableId: opts.tableId,
    deliveryLocationId: opts.deliveryLocationId,
    customerName: opts.customerName,
    deliveryNote: opts.deliveryNote,
  };
}
