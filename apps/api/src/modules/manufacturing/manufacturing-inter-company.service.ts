import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  EntityStatus,
  ManufacturePoCategory,
  ManufacturePoStatus,
  ManufactureRetailStockRequestStatus,
  ManufactureStockTransferStatus,
  WarehouseKind,
} from '@gumasta/database';
import { PrismaService } from '../../common/prisma/prisma.service';
import { InventoryRepository } from '../inventory/repositories/inventory.repository';
import {
  icPoPlantDeliveryNotes,
  warehouseLegalEntityId,
} from './manufacturing-warehouse-org.util';
import { dbDateFromIstCalendar, istCalendarDate } from './manufacturing-date.util';
import { parseLinkedLegalEntityId } from './manufacturing-org-internal-customer.util';
import { stockUnitsFromBillUom } from './manufacturing-bill-stock-uom.util';
import {
  buildVariantCandidateMap,
  resolveBillVariantToPoVariant,
} from './manufacturing-variant-candidate.util';

function round2(n: number) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

const IC_PO_DEDUP_WINDOW_MS = 15 * 60 * 1000;

type IcPoLineIn = { variantId: string; productName?: string; quantity: number; rate?: number };

function normalizeIcPoLines(lines: IcPoLineIn[]) {
  const byVariant = new Map<
    string,
    { variantId: string; productName: string; quantity: number; rate?: number }
  >();
  for (const line of lines) {
    const variantId = line.variantId?.trim();
    if (!variantId) continue;
    const quantity = Math.max(Number(line.quantity) || 0, 0);
    if (quantity <= 0) continue;
    const prev = byVariant.get(variantId);
    if (prev) {
      prev.quantity += quantity;
    } else {
      byVariant.set(variantId, {
        variantId,
        productName: line.productName?.trim() || 'Product',
        quantity,
        ...(line.rate != null ? { rate: line.rate } : {}),
      });
    }
  }
  return [...byVariant.values()].sort((a, b) => a.variantId.localeCompare(b.variantId));
}

function icPoLinesFingerprint(
  lines: Array<{ variantId: string; quantity: number }>,
): string {
  return lines.map((l) => `${l.variantId}:${Math.round(l.quantity * 1000) / 1000}`).join('|');
}

function icPoLinesFingerprintFromDb(
  lines: Array<{ tenantProductVariantId: string; quantityOrdered: unknown }>,
): string {
  return icPoLinesFingerprint(
    lines.map((l) => ({
      variantId: l.tenantProductVariantId,
      quantity: Number(l.quantityOrdered),
    })),
  );
}

@Injectable()
export class ManufacturingInterCompanyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventory: InventoryRepository,
  ) {}

  async getPrimaryLegalEntity(tenantId: string) {
    const entity = await this.prisma.legalEntity.findFirst({
      where: { tenantId, status: EntityStatus.ACTIVE, isPrimary: true },
    });
    if (!entity) {
      throw new BadRequestException('Set a primary GST company (manufacturing entity) in Setup → Org');
    }
    return entity;
  }

  async resolvePrimaryFactoryWarehouse(tenantId: string, sellerLegalEntityId: string) {
    const wh =
      (await this.prisma.warehouse.findFirst({
        where: {
          tenantId,
          deletedAt: null,
          status: EntityStatus.ACTIVE,
          warehouseKind: WarehouseKind.FACTORY,
          legalEntityId: sellerLegalEntityId,
        },
        orderBy: { createdAt: 'asc' },
      })) ??
      (await this.prisma.warehouse.findFirst({
        where: {
          tenantId,
          deletedAt: null,
          status: EntityStatus.ACTIVE,
          warehouseKind: WarehouseKind.FACTORY,
          branch: { legalEntityId: sellerLegalEntityId },
        },
        orderBy: { createdAt: 'asc' },
      }));
    if (!wh) {
      throw new BadRequestException(
        'No factory warehouse on the manufacturing company — add a FACTORY warehouse on the primary legal entity',
      );
    }
    return wh;
  }

  private async nextPoNo(tenantId: string) {
    const y = new Date().getFullYear();
    const count = await this.prisma.manufacturePurchaseOrder.count({
      where: { tenantId, poNo: { startsWith: `IC-PO-${y}-` } },
    });
    return `IC-PO-${y}-${String(count + 1).padStart(4, '0')}`;
  }

  async createPurchaseOrder(
    tenantId: string,
    dto: {
      buyerLegalEntityId: string;
      deliverWarehouseId: string;
      lines: Array<{ variantId: string; productName: string; quantity: number; rate?: number }>;
      notes?: string;
      sourceStockRequestId?: string;
      autoApprove?: boolean;
    },
    userId?: string,
  ) {
    const buyer = await this.prisma.legalEntity.findFirst({
      where: { id: dto.buyerLegalEntityId, tenantId, status: EntityStatus.ACTIVE },
    });
    if (!buyer) throw new BadRequestException('Buyer legal entity not found');
    if (buyer.isPrimary) {
      throw new BadRequestException('Inter-company PO is for child / trading units purchasing from the manufacturing company');
    }

    const seller = await this.getPrimaryLegalEntity(tenantId);
    const deliverWh = await this.prisma.warehouse.findFirst({
      where: { id: dto.deliverWarehouseId, tenantId, deletedAt: null },
      include: { branch: { select: { legalEntityId: true } } },
    });
    if (!deliverWh) throw new NotFoundException('Delivery warehouse not found');
    const deliverEntity = warehouseLegalEntityId(deliverWh);
    if (deliverEntity !== buyer.id) {
      throw new BadRequestException('Delivery warehouse must belong to the buyer GST company');
    }

    if (!dto.lines.length) throw new BadRequestException('Add at least one line');

    const mergedLines = normalizeIcPoLines(dto.lines);
    if (!mergedLines.length) throw new BadRequestException('Add at least one line');

    if (dto.sourceStockRequestId) {
      const linked = await this.prisma.manufacturePurchaseOrder.findFirst({
        where: {
          tenantId,
          sourceStockRequestId: dto.sourceStockRequestId,
          poCategory: ManufacturePoCategory.INTER_COMPANY,
          status: { not: ManufacturePoStatus.CANCELLED },
        },
        include: { lines: true },
      });
      if (linked) {
        return {
          purchaseOrder: this.mapPo(linked),
          duplicate: true as const,
          message: `Inter-company PO ${linked.poNo} already linked to this stock request`,
        };
      }
    }

    const lineFingerprint = icPoLinesFingerprint(mergedLines);
    const since = new Date(Date.now() - IC_PO_DEDUP_WINDOW_MS);
    const openStatuses: ManufacturePoStatus[] = [
      ManufacturePoStatus.DRAFT,
      ManufacturePoStatus.PENDING_L1,
      ManufacturePoStatus.PENDING_L2,
      ManufacturePoStatus.APPROVED,
      ManufacturePoStatus.PARTIAL,
    ];
    const recentDupes = await this.prisma.manufacturePurchaseOrder.findMany({
      where: {
        tenantId,
        buyerLegalEntityId: dto.buyerLegalEntityId,
        warehouseId: deliverWh.id,
        poCategory: ManufacturePoCategory.INTER_COMPANY,
        status: { in: openStatuses },
        createdAt: { gte: since },
      },
      include: { lines: true },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    for (const existing of recentDupes) {
      if (icPoLinesFingerprintFromDb(existing.lines) !== lineFingerprint) continue;
      return {
        purchaseOrder: this.mapPo(existing),
        duplicate: true as const,
        message: `Same factory request already exists as ${existing.poNo} — not created again`,
      };
    }

    const totalAmount = round2(
      mergedLines.reduce((s, l) => s + Math.max(l.quantity, 0) * Math.max(l.rate ?? 0, 0), 0),
    );

    const po = await this.prisma.manufacturePurchaseOrder.create({
      data: {
        tenantId,
        poNo: await this.nextPoNo(tenantId),
        poCategory: ManufacturePoCategory.INTER_COMPANY,
        supplierName: seller.legalName,
        warehouseId: deliverWh.id,
        buyerLegalEntityId: buyer.id,
        sellerLegalEntityId: seller.id,
        sourceStockRequestId: dto.sourceStockRequestId ?? null,
        orderDate: dbDateFromIstCalendar(istCalendarDate()),
        status: dto.autoApprove ? ManufacturePoStatus.APPROVED : ManufacturePoStatus.PENDING_L1,
        totalAmount,
        notes: dto.notes?.trim() || null,
        createdBy: userId,
        lines: {
          create: mergedLines.map((l, i) => ({
            tenantProductVariantId: l.variantId,
            productName: l.productName.trim() || 'Product',
            quantityOrdered: l.quantity,
            rate: l.rate ?? 0,
            uom: 'PCS',
            rateUom: 'PCS',
            sortOrder: i,
          })),
        },
      },
      include: { lines: true },
    });

    return { purchaseOrder: this.mapPo(po) };
  }

  async listPurchaseOrders(
    tenantId: string,
    opts?: { role?: 'buyer' | 'seller' | 'all'; legalEntityId?: string; status?: string },
  ) {
    const role = opts?.role ?? 'all';
    const where: {
      tenantId: string;
      poCategory: ManufacturePoCategory;
      buyerLegalEntityId?: string;
      sellerLegalEntityId?: string;
      status?: ManufacturePoStatus;
    } = {
      tenantId,
      poCategory: ManufacturePoCategory.INTER_COMPANY,
    };
    if (opts?.status) where.status = opts.status as ManufacturePoStatus;
    const rows = await this.prisma.manufacturePurchaseOrder.findMany({
      where: opts?.legalEntityId
        ? {
            ...where,
            ...(role === 'buyer'
              ? { buyerLegalEntityId: opts.legalEntityId }
              : role === 'seller'
                ? { sellerLegalEntityId: opts.legalEntityId }
                : {
                    OR: [
                      { buyerLegalEntityId: opts.legalEntityId },
                      { sellerLegalEntityId: opts.legalEntityId },
                    ],
                  }),
          }
        : where,
      include: { lines: true },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    const purchaseOrders = rows.map((r) => this.mapPo(r));
    await this.enrichPlantBilledQuantities(tenantId, purchaseOrders);
    await this.enrichPlantDispatchedQuantities(tenantId, purchaseOrders);
    await this.enrichPlantWorkflowMeta(tenantId, purchaseOrders);
    return { purchaseOrders };
  }

  async getPurchaseOrder(tenantId: string, poId: string) {
    const po = await this.prisma.manufacturePurchaseOrder.findFirst({
      where: {
        id: poId,
        tenantId,
        poCategory: ManufacturePoCategory.INTER_COMPANY,
      },
      include: { lines: true },
    });
    if (!po) throw new NotFoundException('Inter-company purchase order not found');
    const purchaseOrder = this.mapPo(po);
    await this.enrichPlantBilledQuantities(tenantId, [purchaseOrder]);
    await this.enrichPlantDispatchedQuantities(tenantId, [purchaseOrder]);
    await this.enrichPlantWorkflowMeta(tenantId, [purchaseOrder]);
    return { purchaseOrder };
  }

  /** Plant desk UI: linked internal bill + stock transfer for each IC-PO. */
  async enrichPlantWorkflowMeta(
    tenantId: string,
    orders: Array<{
      poNo: string;
      buyerLegalEntityId?: string | null;
      warehouseId: string;
      orderDate?: string;
      lines?: Array<{ variantId: string; quantityOrdered?: number }>;
      plantBillNo?: string;
      plantBilled?: boolean;
      linkedTransfer?: { id: string; transferNo: string; status: string };
    }>,
  ) {
    if (!orders.length) return;
    const billHints = await this.attachPlantInternalBills(
      tenantId,
      orders.map((o) => ({
        poNo: o.poNo,
        buyerLegalEntityId: o.buyerLegalEntityId,
        orderDate: o.orderDate ?? new Date().toISOString().slice(0, 10),
        lines: o.lines,
      })),
    );
    const transferMeta = await this.attachLinkedTransferMeta(
      tenantId,
      orders.map((o) => ({
        poNo: o.poNo,
        warehouseId: o.warehouseId,
        orderDate: o.orderDate,
        lines: o.lines,
      })),
    );
    for (const o of orders) {
      const bill = billHints.get(o.poNo);
      if (bill?.plantBilled) {
        o.plantBilled = true;
        if (bill.plantBillNo) o.plantBillNo = bill.plantBillNo;
      }
      const tr = transferMeta.get(o.poNo);
      if (tr) o.linkedTransfer = tr;
    }
  }

  /**
   * After plant posts internal sale against an IC-PO: persist rates on PO lines and bill↔PO link in notes.
   * Physical inward (quantityReceived) still updates on depot stock-transfer receive.
   */
  async applyPlantInternalSaleToPurchaseOrder(
    tenantId: string,
    poId: string,
    bill: {
      billNo: string;
      lines: Array<{ tenantProductVariantId: string; quantity: unknown; rate: unknown }>;
    },
  ) {
    const po = await this.prisma.manufacturePurchaseOrder.findFirst({
      where: { id: poId, tenantId, poCategory: ManufacturePoCategory.INTER_COMPANY },
      include: { lines: true },
    });
    if (!po) throw new NotFoundException('Inter-company purchase order not found');
    if (
      po.status !== ManufacturePoStatus.APPROVED &&
      po.status !== ManufacturePoStatus.PARTIAL
    ) {
      return;
    }

    const billQtyByVariant = new Map<string, { qty: number; rate: number }>();
    for (const bl of bill.lines) {
      const vid = bl.tenantProductVariantId;
      const prev = billQtyByVariant.get(vid) ?? { qty: 0, rate: 0 };
      billQtyByVariant.set(vid, {
        qty: round2(prev.qty + Number(bl.quantity)),
        rate: Number(bl.rate) > 0 ? Number(bl.rate) : prev.rate,
      });
    }

    const poVariantIds = po.lines.map((l) => l.tenantProductVariantId);
    const candidateMap = await buildVariantCandidateMap(this.prisma, tenantId, [
      ...poVariantIds,
      ...bill.lines.map((l) => l.tenantProductVariantId),
    ]);

    await this.prisma.$transaction(async (tx) => {
      let touched = false;
      for (const line of po.lines) {
        let hit = billQtyByVariant.get(line.tenantProductVariantId);
        if (!hit) {
          for (const [billVid, data] of billQtyByVariant) {
            const resolved = resolveBillVariantToPoVariant(candidateMap, billVid, [
              line.tenantProductVariantId,
            ]);
            if (resolved === line.tenantProductVariantId) {
              hit = data;
              break;
            }
          }
        }
        if (!hit) continue;
        touched = true;
        const rate = hit.rate > 0 ? hit.rate : Number(line.rate);
        await tx.manufacturePurchaseOrderLine.update({
          where: { id: line.id },
          data: { rate },
        });
      }
      if (!touched) return;

      const refreshed = await tx.manufacturePurchaseOrder.findUnique({
        where: { id: po.id },
        include: { lines: true },
      });
      if (!refreshed) return;

      const totalAmount = round2(
        refreshed.lines.reduce(
          (s, l) => s + Number(l.quantityOrdered) * Number(l.rate),
          0,
        ),
      );
      const stamp = `Plant sale ${bill.billNo}`;
      const notes = refreshed.notes?.includes(stamp)
        ? refreshed.notes
        : [refreshed.notes?.trim(), stamp].filter(Boolean).join('\n');

      await tx.manufacturePurchaseOrder.update({
        where: { id: po.id },
        data: { totalAmount, notes },
      });
    });
  }

  async enrichPlantBilledQuantities(
    tenantId: string,
    orders: Array<{
      poNo: string;
      buyerLegalEntityId?: string | null;
      orderDate?: string;
      lines?: Array<{
        variantId: string;
        quantityOrdered: number;
        quantityReceived: number;
        quantityPlantBilled?: number;
      }>;
    }>,
  ) {
    if (!orders.length) return;
    const poNos = orders.map((o) => o.poNo);
    const bills = await this.prisma.manufactureSupplyBill.findMany({
      where: {
        tenantId,
        saleChannel: 'INTERNAL',
        OR: poNos.map((poNo) => ({
          notes: { contains: poNo, mode: 'insensitive' as const },
        })),
      },
      include: {
        lines: {
          select: { tenantProductVariantId: true, quantity: true, uom: true },
        },
      },
    });

    const allVariantIds = new Set<string>();
    for (const bill of bills) {
      for (const bl of bill.lines) allVariantIds.add(bl.tenantProductVariantId);
    }
    for (const po of orders) {
      for (const l of po.lines ?? []) allVariantIds.add(l.variantId);
    }
    const candidateMap = allVariantIds.size
      ? await buildVariantCandidateMap(this.prisma, tenantId, [...allVariantIds])
      : new Map<string, string[]>();

    const qtyByPoVariant = new Map<string, number>();
    for (const bill of bills) {
      if (!bill.notes) continue;
      const poNo = poNos.find((n) => bill.notes!.toUpperCase().includes(n.toUpperCase()));
      if (!poNo) continue;
      const po = orders.find((o) => o.poNo === poNo);
      const poVariantIds = (po?.lines ?? []).map((l) => l.variantId);
      for (const bl of bill.lines) {
        const resolved =
          resolveBillVariantToPoVariant(
            candidateMap,
            bl.tenantProductVariantId,
            poVariantIds,
          ) ?? bl.tenantProductVariantId;
        const key = `${poNo}::${resolved}`;
        const stockQty = stockUnitsFromBillUom(Number(bl.quantity), bl.uom);
        qtyByPoVariant.set(key, round2((qtyByPoVariant.get(key) ?? 0) + stockQty));
      }
    }

    const needsFallback = orders.filter((po) =>
      (po.lines ?? []).every((l) => !qtyByPoVariant.get(`${po.poNo}::${l.variantId}`)),
    );
    if (needsFallback.length) {
      const billHints = await this.attachPlantInternalBills(
        tenantId,
        needsFallback.map((o) => ({
          poNo: o.poNo,
          buyerLegalEntityId: o.buyerLegalEntityId,
          orderDate: o.orderDate ?? new Date().toISOString().slice(0, 10),
          lines: (o.lines ?? []).map((l) => ({ variantId: l.variantId })),
        })),
      );
      const partnerIds = new Set<string>();
      const partners = await this.prisma.businessPartner.findMany({
        where: { tenantId, deletedAt: null, isActive: true },
        select: { id: true, customProfile: true },
      });
      const partnerByEntity = new Map<string, string>();
      for (const p of partners) {
        const le = parseLinkedLegalEntityId(p.customProfile);
        if (le) partnerByEntity.set(le, p.id);
      }
      for (const po of needsFallback) {
        const hint = billHints.get(po.poNo);
        if (!hint?.plantBillNo) continue;
        const partnerId = po.buyerLegalEntityId
          ? partnerByEntity.get(po.buyerLegalEntityId)
          : undefined;
        if (partnerId) partnerIds.add(partnerId);
      }
      if (partnerIds.size) {
        const minDate = needsFallback.reduce((min, o) => {
          const d = new Date(o.orderDate ?? min);
          return d < min ? d : min;
        }, new Date(needsFallback[0]!.orderDate ?? Date.now()));
        const fallbackBills = await this.prisma.manufactureSupplyBill.findMany({
          where: {
            tenantId,
            saleChannel: 'INTERNAL',
            partnerId: { in: [...partnerIds] },
            billDate: { gte: minDate },
          },
          include: {
            lines: { select: { tenantProductVariantId: true, quantity: true, uom: true } },
          },
          orderBy: { billDate: 'desc' },
          take: 80,
        });
        for (const po of needsFallback) {
          const hint = billHints.get(po.poNo);
          if (!hint?.plantBillNo) continue;
          const bill = fallbackBills.find((b) => b.billNo === hint.plantBillNo);
          if (!bill) continue;
          const variantIds = new Set((po.lines ?? []).map((l) => l.variantId));
          for (const bl of bill.lines) {
            if (!variantIds.has(bl.tenantProductVariantId)) continue;
            const key = `${po.poNo}::${bl.tenantProductVariantId}`;
            const stockQty = stockUnitsFromBillUom(Number(bl.quantity), bl.uom);
            qtyByPoVariant.set(key, round2((qtyByPoVariant.get(key) ?? 0) + stockQty));
          }
        }
      }
    }

    for (const po of orders) {
      for (const line of po.lines ?? []) {
        const key = `${po.poNo}::${line.variantId}`;
        line.quantityPlantBilled = qtyByPoVariant.get(key) ?? 0;
      }
    }
  }

  /** Qty on plant stock transfers linked to each IC-PO (excludes cancelled). */
  async enrichPlantDispatchedQuantities(
    tenantId: string,
    orders: Array<{
      poNo: string;
      lines?: Array<{ variantId: string; quantityPlantDispatched?: number }>;
    }>,
  ) {
    if (!orders.length) return;
    const poNos = orders.map((o) => o.poNo);
    const transfers = await this.prisma.manufactureStockTransfer.findMany({
      where: {
        tenantId,
        status: { not: ManufactureStockTransferStatus.CANCELLED },
        OR: poNos.map((poNo) => ({ notes: { contains: poNo, mode: 'insensitive' as const } })),
      },
      include: { lines: { select: { tenantProductVariantId: true, quantity: true } } },
    });
    const qtyByPoVariant = new Map<string, number>();
    for (const t of transfers) {
      const poNo = poNos.find((n) => t.notes?.toUpperCase().includes(n.toUpperCase()));
      if (!poNo) continue;
      for (const line of t.lines) {
        const key = `${poNo}::${line.tenantProductVariantId}`;
        qtyByPoVariant.set(key, round2((qtyByPoVariant.get(key) ?? 0) + Number(line.quantity)));
      }
    }
    for (const po of orders) {
      for (const line of po.lines ?? []) {
        const key = `${po.poNo}::${line.variantId}`;
        line.quantityPlantDispatched = qtyByPoVariant.get(key) ?? 0;
      }
    }
  }

  /**
   * Plant step 2: delivery challan / stock transfer to child depot after internal sale.
   * Cross-GST allowed; factory stock was already reduced on the internal supply bill.
   */
  async validateIcPoPlantStockTransfer(
    tenantId: string,
    poId: string,
    fromWarehouseId: string,
    toWarehouseId: string,
    lines: Array<{ variantId: string; quantity: number }>,
    opts?: { depotReceiveBootstrap?: boolean },
  ) {
    const po = await this.prisma.manufacturePurchaseOrder.findFirst({
      where: { id: poId, tenantId, poCategory: ManufacturePoCategory.INTER_COMPANY },
      include: { lines: true },
    });
    if (!po) throw new NotFoundException('Inter-company purchase order not found');
    if (toWarehouseId !== po.warehouseId) {
      throw new BadRequestException('Destination must be the child depot warehouse on this IC-PO');
    }
    if (!lines.length) throw new BadRequestException('At least one line is required');

    const [fromWh, toWh] = await Promise.all([
      this.prisma.warehouse.findFirst({
        where: { id: fromWarehouseId, tenantId, deletedAt: null },
        select: { name: true, legalEntityId: true, branch: { select: { legalEntityId: true } } },
      }),
      this.prisma.warehouse.findFirst({
        where: { id: toWarehouseId, tenantId, deletedAt: null },
        select: { name: true, legalEntityId: true, branch: { select: { legalEntityId: true } } },
      }),
    ]);
    if (!fromWh || !toWh) throw new NotFoundException('Warehouse not found');

    const fromEntity = warehouseLegalEntityId(fromWh);
    const toEntity = warehouseLegalEntityId(toWh);
    if (po.sellerLegalEntityId && fromEntity !== po.sellerLegalEntityId) {
      throw new BadRequestException('Dispatch from a warehouse in the manufacturing (seller) company');
    }
    if (po.buyerLegalEntityId && toEntity !== po.buyerLegalEntityId) {
      throw new BadRequestException('Deliver to the child company depot on this PO');
    }

    const purchaseOrder = this.mapPo(po);
    await this.enrichPlantBilledQuantities(tenantId, [purchaseOrder]);
    await this.enrichPlantDispatchedQuantities(tenantId, [purchaseOrder]);

    const poVariantIds = new Set(po.lines.map((l) => l.tenantProductVariantId));
    for (const line of lines) {
      if (!poVariantIds.has(line.variantId)) {
        throw new BadRequestException('A line item is not on this inter-company PO');
      }
      const poLine = purchaseOrder.lines!.find((l) => l.variantId === line.variantId)!;
      const billedRaw = poLine.quantityPlantBilled ?? 0;
      const billed =
        billedRaw > 0
          ? billedRaw
          : opts?.depotReceiveBootstrap
            ? Number(poLine.quantityOrdered)
            : 0;
      const dispatched = poLine.quantityPlantDispatched ?? 0;
      const remaining = round2(billed - dispatched);
      if (billed <= 0) {
        throw new BadRequestException(
          `Post internal sale (step 1) for ${po.poNo} before dispatching to the child depot`,
        );
      }
      if (line.quantity > remaining) {
        throw new BadRequestException(
          `Dispatch qty exceeds billed-not-yet-sent (max ${remaining} for ${poLine.productName})`,
        );
      }
    }

    return { poNo: po.poNo, notes: icPoPlantDeliveryNotes(po.poNo) };
  }

  /**
   * Plant internal bill lines use factory FG variant ids; IC-PO lines often use child-catalog clones.
   * Map to PO variant ids (pcs qty) for plant→depot delivery stock transfer.
   */
  async mapBillLinesToIcPoPlantTransferLines(
    tenantId: string,
    poVariantIds: string[],
    billLines: Array<{
      tenantProductVariantId: string;
      quantity: unknown;
      uom: string | null;
      rate: unknown;
      productionBatchId?: string | null;
      lotNo?: string | null;
      expiryDate?: Date | null;
    }>,
  ) {
    const billIds = billLines.map((l) => l.tenantProductVariantId);
    const candidateMap = await buildVariantCandidateMap(this.prisma, tenantId, [
      ...new Set([...poVariantIds, ...billIds]),
    ]);
    const byPoVariant = new Map<
      string,
      {
        quantity: number;
        unitCost?: number;
        productionBatchId?: string;
        lotNo?: string;
        expiryDate?: string;
      }
    >();
    const unmappedBillVariants: string[] = [];

    for (const bl of billLines) {
      const stockQty = stockUnitsFromBillUom(Number(bl.quantity), bl.uom);
      if (stockQty <= 0) continue;
      const poVid =
        resolveBillVariantToPoVariant(
          candidateMap,
          bl.tenantProductVariantId,
          poVariantIds,
        ) ?? bl.tenantProductVariantId;
      if (!poVariantIds.includes(poVid)) {
        unmappedBillVariants.push(bl.tenantProductVariantId);
        continue;
      }
      const prev = byPoVariant.get(poVid);
      const merge = {
        quantity: round2((prev?.quantity ?? 0) + stockQty),
        unitCost: Number(bl.rate) > 0 ? Number(bl.rate) : prev?.unitCost,
        ...(bl.productionBatchId
          ? { productionBatchId: bl.productionBatchId }
          : prev?.productionBatchId
            ? { productionBatchId: prev.productionBatchId }
            : {}),
        ...(bl.lotNo?.trim()
          ? { lotNo: bl.lotNo.trim() }
          : prev?.lotNo
            ? { lotNo: prev.lotNo }
            : {}),
        ...(bl.expiryDate
          ? { expiryDate: bl.expiryDate.toISOString().slice(0, 10) }
          : prev?.expiryDate
            ? { expiryDate: prev.expiryDate }
            : {}),
      };
      byPoVariant.set(poVid, merge);
    }

    if (unmappedBillVariants.length) {
      throw new BadRequestException(
        'One or more bill lines are not on this inter-company PO (product SKU mismatch between plant bill and child PO). Fix the PO line or pick the matching product on the bill.',
      );
    }

    return [...byPoVariant.entries()].map(([variantId, row]) => ({
      variantId,
      quantity: row.quantity,
      unitCost: row.unitCost,
      ...(row.productionBatchId ? { productionBatchId: row.productionBatchId } : {}),
      ...(row.lotNo ? { lotNo: row.lotNo } : {}),
      ...(row.expiryDate ? { expiryDate: row.expiryDate } : {}),
    }));
  }

  async fulfillPurchaseOrder(
    tenantId: string,
    poId: string,
    userId?: string,
    opts?: {
      fromWarehouseId?: string;
      lineQty?: Array<{ lineId: string; quantity: number }>;
    },
  ) {
    const po = await this.prisma.manufacturePurchaseOrder.findFirst({
      where: { id: poId, tenantId, poCategory: ManufacturePoCategory.INTER_COMPANY },
      include: { lines: true },
    });
    if (!po) throw new NotFoundException('Inter-company purchase order not found');
    if (
      po.status !== ManufacturePoStatus.APPROVED &&
      po.status !== ManufacturePoStatus.PARTIAL
    ) {
      throw new BadRequestException(`PO cannot be fulfilled while ${po.status}`);
    }
    if (!po.sellerLegalEntityId || !po.buyerLegalEntityId) {
      throw new BadRequestException('PO is missing buyer/seller company mapping');
    }

    const fromWh = opts?.fromWarehouseId
      ? await this.prisma.warehouse.findFirst({
          where: { id: opts.fromWarehouseId, tenantId, deletedAt: null },
          include: { branch: true },
        })
      : await this.resolvePrimaryFactoryWarehouse(tenantId, po.sellerLegalEntityId);
    if (!fromWh) throw new NotFoundException('Source factory warehouse not found');
    const fromEntity = warehouseLegalEntityId(fromWh);
    if (fromEntity !== po.sellerLegalEntityId) {
      throw new BadRequestException('Dispatch warehouse must belong to the manufacturing (seller) company');
    }

    const qtyOverride = new Map((opts?.lineQty ?? []).map((l) => [l.lineId, l.quantity]));
    const entryDate = new Date();
    const fulfilled: Array<{ lineId: string; variantId: string; quantity: number; shortfall: number }> =
      [];
    const shortfalls: Array<{ productName: string; ordered: number; dispatched: number; shortfall: number }> =
      [];
    const lineReceiptUpdates: Array<{ lineId: string; quantityReceived: number }> = [];

    for (const line of po.lines) {
      const ordered = Number(line.quantityOrdered);
      const already = Number(line.quantityReceived);
      const remaining = round2(ordered - already);
      if (remaining <= 0) continue;

      const dispatchQty = round2(
        Math.min(qtyOverride.has(line.id) ? qtyOverride.get(line.id)! : remaining, remaining),
      );
      if (dispatchQty <= 0) continue;

      const variantId = line.tenantProductVariantId;
      const bal = await this.prisma.stockBalance.findUnique({
        where: {
          tenantId_warehouseId_tenantProductVariantId: {
            tenantId,
            warehouseId: fromWh.id,
            tenantProductVariantId: variantId,
          },
        },
      });
      const onHand = Number(bal?.quantityOnHand ?? 0);
      const shipQty = round2(Math.min(dispatchQty, onHand));
      const shortfall = round2(dispatchQty - shipQty);

      if (shipQty > 0) {
        await this.inventory.postTransferOut({
          tenantId,
          warehouseId: fromWh.id,
          variantId,
          quantityOut: shipQty,
          entryDate,
          unitCost: Number(line.rate),
          notes: `IC-PO:${po.poNo}:OUT`,
          createdBy: userId,
        });
        await this.inventory.postTransferIn({
          tenantId,
          warehouseId: po.warehouseId,
          variantId,
          quantityIn: shipQty,
          entryDate,
          unitCost: Number(line.rate),
          notes: `IC-PO:${po.poNo}:IN`,
          createdBy: userId,
        });
        lineReceiptUpdates.push({ lineId: line.id, quantityReceived: round2(already + shipQty) });
      }

      fulfilled.push({ lineId: line.id, variantId, quantity: shipQty, shortfall });
      if (shortfall > 0) {
        shortfalls.push({
          productName: line.productName,
          ordered: remaining,
          dispatched: shipQty,
          shortfall,
        });
      }
    }

    const anyReceived = lineReceiptUpdates.length > 0;

    let branchWarehouseId: string | null = null;
    if (po.sourceStockRequestId && anyReceived) {
      const stockReq = await this.prisma.manufactureRetailBranchStockRequest.findFirst({
        where: { id: po.sourceStockRequestId, tenantId },
        select: { retailBranch: { select: { warehouseId: true } } },
      });
      branchWarehouseId = stockReq?.retailBranch?.warehouseId ?? null;
    }

    if (branchWarehouseId && branchWarehouseId !== po.warehouseId) {
      for (const row of fulfilled) {
        if (row.quantity <= 0) continue;
        const line = po.lines.find((l) => l.id === row.lineId);
        const unitCost = Number(line?.rate ?? 0);
        await this.inventory.postTransferOut({
          tenantId,
          warehouseId: po.warehouseId,
          variantId: row.variantId,
          quantityOut: row.quantity,
          entryDate,
          unitCost,
          notes: `IC-PO:${po.poNo}:TO-BRANCH:OUT`,
          createdBy: userId,
        });
        await this.inventory.postTransferIn({
          tenantId,
          warehouseId: branchWarehouseId,
          variantId: row.variantId,
          quantityIn: row.quantity,
          entryDate,
          unitCost,
          notes: `IC-PO:${po.poNo}:TO-BRANCH:IN`,
          createdBy: userId,
        });
      }
    }

    await this.prisma.$transaction(async (tx) => {
      for (const u of lineReceiptUpdates) {
        await tx.manufacturePurchaseOrderLine.update({
          where: { id: u.lineId },
          data: { quantityReceived: u.quantityReceived },
        });
      }

      const refreshed = await tx.manufacturePurchaseOrder.findUnique({
        where: { id: po.id },
        include: { lines: true },
      });
      if (!refreshed) return;

      const allReceived = refreshed.lines.every(
        (l) => Number(l.quantityReceived) >= Number(l.quantityOrdered),
      );

      await tx.manufacturePurchaseOrder.update({
        where: { id: po.id },
        data: {
          status: allReceived
            ? ManufacturePoStatus.RECEIVED
            : anyReceived
              ? ManufacturePoStatus.PARTIAL
              : refreshed.status,
          notes: [
            refreshed.notes?.trim(),
            shortfalls.length
              ? `Plant shortfall on ${new Date().toISOString().slice(0, 10)} — produce FG then fulfill again`
              : null,
          ]
            .filter(Boolean)
            .join('\n'),
        },
      });

      if (po.sourceStockRequestId && anyReceived) {
        await tx.manufactureRetailBranchStockRequest.updateMany({
          where: { id: po.sourceStockRequestId, tenantId },
          data: {
            status: 'DISPATCHED',
            approvedAt: new Date(),
            approvedBy: userId,
            notes: `Group PO ${po.poNo} dispatched from ${fromWh.name}`,
          },
        });
      }
    });

    const updated = await this.prisma.manufacturePurchaseOrder.findUnique({
      where: { id: poId },
      include: { lines: true },
    });

    return {
      purchaseOrder: updated ? this.mapPo(updated) : null,
      fulfilled,
      shortfalls,
      needsProduction: shortfalls.length > 0,
      message: shortfalls.length
        ? 'Partial dispatch — complete production at the plant, then fulfill this PO again for remaining qty'
        : 'Inter-company dispatch completed — stock is in the buyer warehouse',
    };
  }

  /** Parse IC-PO number from stock transfer notes (e.g. "Against IC-PO-2026-0004"). */
  static parseIcPoNoFromText(text: string | null | undefined): string | null {
    if (!text) return null;
    const m = text.match(/IC-PO-\d{4}-\d{4}/i);
    return m ? m[0].toUpperCase() : null;
  }

  /**
   * Plant fulfilment is internal sale + stock transfer — not fulfill API.
   * When the child depot receives the transfer, sync PO line quantityReceived + status.
   */
  async syncPoFromStockTransferReceive(
    tenantId: string,
    transfer: {
      id: string;
      toWarehouseId: string;
      notes: string | null;
      transferNo: string;
    },
    received: Array<{ variantId: string; goodQty: number }>,
    opts?: { poId?: string },
  ) {
    if (!received.length) return { synced: false as const };

    let po = opts?.poId
      ? await this.prisma.manufacturePurchaseOrder.findFirst({
          where: { id: opts.poId, tenantId, poCategory: ManufacturePoCategory.INTER_COMPANY },
          include: { lines: true },
        })
      : null;

    if (!po) {
      const poNo = ManufacturingInterCompanyService.parseIcPoNoFromText(transfer.notes);
      if (!poNo) return { synced: false as const };
      po = await this.prisma.manufacturePurchaseOrder.findFirst({
        where: { tenantId, poNo, poCategory: ManufacturePoCategory.INTER_COMPANY },
        include: { lines: true },
      });
    }
    if (!po || po.warehouseId !== transfer.toWarehouseId) return { synced: false as const };

    const poNoOnTransfer = ManufacturingInterCompanyService.parseIcPoNoFromText(transfer.notes);
    if (poNoOnTransfer && poNoOnTransfer.toUpperCase() !== po.poNo.toUpperCase()) {
      return { synced: false as const };
    }
    if (opts?.poId && po.id !== opts.poId) return { synced: false as const };

    const qtyByVariant = new Map(
      received.filter((r) => r.goodQty > 0).map((r) => [r.variantId, r.goodQty]),
    );
    if (!qtyByVariant.size) return { synced: false as const };

    const lineUpdates: Array<{ lineId: string; quantityReceived: number }> = [];
    for (const line of po.lines) {
      const add = qtyByVariant.get(line.tenantProductVariantId) ?? 0;
      if (add <= 0) continue;
      const ordered = Number(line.quantityOrdered);
      const already = Number(line.quantityReceived);
      const next = round2(Math.min(ordered, already + add));
      if (next > already) {
        lineUpdates.push({ lineId: line.id, quantityReceived: next });
      }
    }
    if (!lineUpdates.length) return { synced: false as const };

    await this.prisma.$transaction(async (tx) => {
      for (const u of lineUpdates) {
        await tx.manufacturePurchaseOrderLine.update({
          where: { id: u.lineId },
          data: { quantityReceived: u.quantityReceived },
        });
      }
      const refreshed = await tx.manufacturePurchaseOrder.findUnique({
        where: { id: po.id },
        include: { lines: true },
      });
      if (!refreshed) return;
      const allReceived = refreshed.lines.every(
        (l) => Number(l.quantityReceived) >= Number(l.quantityOrdered),
      );
      await tx.manufacturePurchaseOrder.update({
        where: { id: po.id },
        data: {
          status: allReceived ? ManufacturePoStatus.RECEIVED : ManufacturePoStatus.PARTIAL,
          notes: [refreshed.notes?.trim(), `Depot received via ${transfer.transferNo}`]
            .filter(Boolean)
            .join('\n'),
        },
      });
    });

    return { synced: true as const, poNo: po.poNo };
  }

  /**
   * PO quantityReceived was sometimes bumped by a wrong transfer reconcile — reset when this
   * plant bill's delivery ST is still in transit (child has not confirmed inward).
   */
  async repairIcPoReceiptBeforeBillTransferReceived(
    tenantId: string,
    poId: string,
    plantBillNo: string,
    depotWarehouseId: string,
  ) {
    const billNo = plantBillNo.trim();
    if (!billNo) return { repaired: false as const };

    const transfer = await this.prisma.manufactureStockTransfer.findFirst({
      where: {
        tenantId,
        toWarehouseId: depotWarehouseId,
        status: {
          in: [
            ManufactureStockTransferStatus.DRAFT,
            ManufactureStockTransferStatus.APPROVED,
            ManufactureStockTransferStatus.DISPATCHED,
            ManufactureStockTransferStatus.IN_TRANSIT,
          ],
        },
        notes: { contains: billNo, mode: 'insensitive' },
      },
      select: { id: true },
    });
    if (!transfer) return { repaired: false as const };

    const po = await this.prisma.manufacturePurchaseOrder.findFirst({
      where: { id: poId, tenantId, poCategory: ManufacturePoCategory.INTER_COMPANY },
      include: { lines: true },
    });
    if (!po) return { repaired: false as const };

    const anyReceived = po.lines.some((l) => Number(l.quantityReceived) > 0);
    if (!anyReceived) return { repaired: false as const };

    await this.prisma.$transaction(async (tx) => {
      for (const line of po.lines) {
        if (Number(line.quantityReceived) <= 0) continue;
        await tx.manufacturePurchaseOrderLine.update({
          where: { id: line.id },
          data: { quantityReceived: 0 },
        });
      }
      await tx.manufacturePurchaseOrder.update({
        where: { id: po.id },
        data: {
          status:
            po.status === ManufacturePoStatus.RECEIVED
              ? ManufacturePoStatus.APPROVED
              : po.status,
        },
      });
    });

    return { repaired: true as const, poNo: po.poNo };
  }

  /** Backfill PO receipt for transfers already received before sync existed. */
  async reconcileIcPosFromReceivedTransfers(tenantId: string, depotWarehouseId: string) {
    const transfers = await this.prisma.manufactureStockTransfer.findMany({
      where: {
        tenantId,
        toWarehouseId: depotWarehouseId,
        status: ManufactureStockTransferStatus.RECEIVED,
        notes: { contains: 'IC-PO', mode: 'insensitive' },
      },
      include: { lines: true },
      orderBy: { receivedAt: 'desc' },
      take: 40,
    });
    for (const t of transfers) {
      const summary = t.lines.map((l) => ({
        variantId: l.tenantProductVariantId,
        goodQty: Number(l.quantity),
      }));
      await this.syncPoFromStockTransferReceive(tenantId, t, summary);
    }

    const openPos = await this.prisma.manufacturePurchaseOrder.findMany({
      where: {
        tenantId,
        warehouseId: depotWarehouseId,
        poCategory: ManufacturePoCategory.INTER_COMPANY,
        status: { in: [ManufacturePoStatus.APPROVED, ManufacturePoStatus.PARTIAL] },
      },
      include: { lines: true },
      take: 50,
    });

    for (const po of openPos) {
      const pending = po.lines.some(
        (l) => Number(l.quantityReceived) < Number(l.quantityOrdered),
      );
      if (!pending) continue;
      const transfer = await this.prisma.manufactureStockTransfer.findFirst({
        where: {
          tenantId,
          toWarehouseId: depotWarehouseId,
          status: ManufactureStockTransferStatus.RECEIVED,
          notes: { contains: po.poNo, mode: 'insensitive' },
        },
        include: { lines: true },
        orderBy: { receivedAt: 'desc' },
      });
      if (!transfer) continue;
      const variantIds = new Set(po.lines.map((l) => l.tenantProductVariantId));
      const summary = transfer.lines
        .filter((l) => variantIds.has(l.tenantProductVariantId))
        .map((l) => ({
          variantId: l.tenantProductVariantId,
          goodQty: Number(l.quantity),
        }));
      await this.syncPoFromStockTransferReceive(tenantId, transfer, summary, { poId: po.id });
    }
  }

  async attachLinkedTransferStatus(
    tenantId: string,
    orders: Array<{
      poNo: string;
      warehouseId: string;
      orderDate?: string;
      lines?: Array<{ variantId: string }>;
    }>,
  ) {
    const meta = await this.attachLinkedTransferMeta(tenantId, orders);
    const byPo = new Map<string, string>();
    for (const [poNo, row] of meta) byPo.set(poNo, row.status);
    return byPo;
  }

  private transferLinkRank(status: string) {
    switch (status) {
      case ManufactureStockTransferStatus.IN_TRANSIT:
        return 6;
      case ManufactureStockTransferStatus.DISPATCHED:
        return 5;
      case ManufactureStockTransferStatus.RECEIVED:
        return 4;
      case ManufactureStockTransferStatus.APPROVED:
        return 3;
      case ManufactureStockTransferStatus.DRAFT:
        return 2;
      default:
        return 0;
    }
  }

  /**
   * Link APPROVED BSRs to depot→outlet transfers only (never plant→depot ST).
   * Plant leg progress is exposed separately as `icPlantTransferStatus` on list API.
   */
  async syncBranchStockRequestsFromIcPoPlantTransfers(
    tenantId: string,
    scope?: {
      retailBranchId?: string;
      retailBranchIds?: string[];
      stockRequestIds?: string[];
      poNos?: string[];
    },
  ) {
    const transitStatuses: ManufactureStockTransferStatus[] = [
      ManufactureStockTransferStatus.IN_TRANSIT,
      ManufactureStockTransferStatus.DISPATCHED,
      ManufactureStockTransferStatus.RECEIVED,
    ];

    const bsrWhere = {
      tenantId,
      status: ManufactureRetailStockRequestStatus.APPROVED,
      ...(scope?.retailBranchId ? { retailBranchId: scope.retailBranchId } : {}),
      ...(scope?.retailBranchIds?.length ? { retailBranchId: { in: scope.retailBranchIds } } : {}),
      ...(scope?.stockRequestIds?.length ? { id: { in: scope.stockRequestIds } } : {}),
    };

    const approvedRequests = await this.prisma.manufactureRetailBranchStockRequest.findMany({
      where: bsrWhere,
      select: { id: true, requestNo: true },
    });
    if (!approvedRequests.length) return { updated: 0 };

    let updated = 0;
    for (const req of approvedRequests) {
      const needle = `Branch stock request ${req.requestNo}`;
      const depotToBranch = await this.prisma.manufactureStockTransfer.findFirst({
        where: {
          tenantId,
          notes: { contains: needle },
          status: { in: transitStatuses },
        },
        orderBy: { createdAt: 'desc' },
        select: { id: true },
      });
      if (!depotToBranch) continue;
      const result = await this.prisma.manufactureRetailBranchStockRequest.updateMany({
        where: {
          id: req.id,
          tenantId,
          status: ManufactureRetailStockRequestStatus.APPROVED,
        },
        data: {
          status: ManufactureRetailStockRequestStatus.DISPATCHED,
          stockTransferId: depotToBranch.id,
        },
      });
      updated += result.count;
    }
    return { updated };
  }

  async attachLinkedTransferMeta(
    tenantId: string,
    orders: Array<{
      poNo: string;
      warehouseId: string;
      orderDate?: string;
      lines?: Array<{ variantId: string }>;
    }>,
  ) {
    if (!orders.length) return new Map<string, { id: string; transferNo: string; status: string }>();
    const poNos = orders.map((o) => o.poNo);
    const transfers = await this.prisma.manufactureStockTransfer.findMany({
      where: {
        tenantId,
        status: { not: ManufactureStockTransferStatus.CANCELLED },
        OR: poNos.map((poNo) => ({ notes: { contains: poNo, mode: 'insensitive' } })),
      },
      select: { id: true, transferNo: true, notes: true, status: true, toWarehouseId: true },
      orderBy: { updatedAt: 'desc' },
      take: 200,
    });

    const depotIds = [...new Set(orders.map((o) => o.warehouseId))];
    const depotTransfers = await this.prisma.manufactureStockTransfer.findMany({
      where: {
        tenantId,
        toWarehouseId: { in: depotIds },
        status: {
          in: [
            ManufactureStockTransferStatus.DISPATCHED,
            ManufactureStockTransferStatus.IN_TRANSIT,
            ManufactureStockTransferStatus.RECEIVED,
          ],
        },
      },
      include: { lines: { select: { tenantProductVariantId: true } } },
      orderBy: { updatedAt: 'desc' },
      take: 120,
    });

    const byPo = new Map<string, { id: string; transferNo: string; status: string }>();
    for (const po of orders) {
      const hits = transfers.filter(
        (t) =>
          t.toWarehouseId === po.warehouseId &&
          t.notes?.toUpperCase().includes(po.poNo.toUpperCase()),
      );
      const hit = hits.sort(
        (a, b) => this.transferLinkRank(b.status) - this.transferLinkRank(a.status),
      )[0];
      if (hit) {
        byPo.set(po.poNo, { id: hit.id, transferNo: hit.transferNo, status: hit.status });
        continue;
      }
      const variantIds = new Set((po.lines ?? []).map((l) => l.variantId));
      if (!variantIds.size) continue;
      const orderDate = po.orderDate ? new Date(po.orderDate) : null;
      const fallback = depotTransfers.find((t) => {
        if (t.toWarehouseId !== po.warehouseId) return false;
        const overlap = t.lines.some((l) => variantIds.has(l.tenantProductVariantId));
        if (!overlap) return false;
        if (orderDate && t.transferDate < orderDate) return false;
        return true;
      });
      if (fallback) {
        byPo.set(po.poNo, {
          id: fallback.id,
          transferNo: fallback.transferNo,
          status: fallback.status,
        });
      }
    }
    return byPo;
  }

  private async partnerIdForLegalEntity(tenantId: string, legalEntityId: string) {
    const partners = await this.prisma.businessPartner.findMany({
      where: { tenantId, deletedAt: null, isActive: true },
      select: { id: true, customProfile: true },
    });
    for (const p of partners) {
      if (parseLinkedLegalEntityId(p.customProfile) === legalEntityId) return p.id;
    }
    return null;
  }

  /**
   * Factory internal sale with no IC-PO yet → create child purchase order so depot can inward + pay.
   */
  async syncIcPosFromOrphanInternalBills(
    tenantId: string,
    buyerLegalEntityId: string,
    deliverWarehouseId: string,
    userId?: string,
  ) {
    const partnerId = await this.partnerIdForLegalEntity(tenantId, buyerLegalEntityId);
    if (!partnerId) return;

    const pos = await this.prisma.manufacturePurchaseOrder.findMany({
      where: {
        tenantId,
        buyerLegalEntityId,
        poCategory: ManufacturePoCategory.INTER_COMPANY,
      },
      select: { poNo: true, notes: true },
    });

    const billIsLinked = (bill: { billNo: string; notes: string | null }) => {
      const notesUp = `${bill.notes ?? ''}`.toUpperCase();
      if (pos.some((po) => notesUp.includes(po.poNo.toUpperCase()))) return true;
      if (pos.some((po) => (po.notes ?? '').includes(bill.billNo))) return true;
      return false;
    };

    const bills = await this.prisma.manufactureSupplyBill.findMany({
      where: { tenantId, partnerId, saleChannel: 'INTERNAL' },
      include: { lines: true },
      orderBy: [{ billDate: 'desc' }, { createdAt: 'desc' }],
      take: 40,
    });

    for (const bill of bills) {
      if (billIsLinked(bill) || !bill.lines.length) continue;

      const lines = bill.lines.map((l) => ({
        variantId: l.tenantProductVariantId,
        productName: l.productName,
        quantity: Number(l.quantity),
        rate: Number(l.rate),
      }));

      const { purchaseOrder } = await this.createPurchaseOrder(
        tenantId,
        {
          buyerLegalEntityId,
          deliverWarehouseId,
          lines,
          notes: `Plant sale ${bill.billNo} · auto-sync child purchase`,
          autoApprove: true,
        },
        userId,
      );

      pos.push({ poNo: purchaseOrder.poNo, notes: purchaseOrder.notes ?? '' });

      const tag = `Against ${purchaseOrder.poNo} · child IC-PO plant sale`;
      await this.prisma.manufactureSupplyBill.update({
        where: { id: bill.id },
        data: {
          notes: [bill.notes?.trim(), tag].filter(Boolean).join(' · ') || tag,
        },
      });
    }
  }

  /**
   * Links orphan internal sale bills (no IC-PO in notes) to open POs 1:1 by SKU qty + date, then updates PO rates.
   */
  async reconcileOpenIcPosFromInternalBills(tenantId: string, buyerLegalEntityId: string) {
    let partnerId: string | null = null;
    const partners = await this.prisma.businessPartner.findMany({
      where: { tenantId, deletedAt: null, isActive: true },
      select: { id: true, customProfile: true },
    });
    for (const p of partners) {
      if (parseLinkedLegalEntityId(p.customProfile) === buyerLegalEntityId) {
        partnerId = p.id;
        break;
      }
    }
    if (!partnerId) return;

    const openPos = await this.prisma.manufacturePurchaseOrder.findMany({
      where: {
        tenantId,
        buyerLegalEntityId,
        poCategory: ManufacturePoCategory.INTER_COMPANY,
        status: { in: [ManufacturePoStatus.APPROVED, ManufacturePoStatus.PARTIAL] },
      },
      include: { lines: true },
      orderBy: [{ orderDate: 'asc' }, { createdAt: 'asc' }],
    });
    if (!openPos.length) return;

    const minDate = openPos[0]!.orderDate;
    const bills = await this.prisma.manufactureSupplyBill.findMany({
      where: {
        tenantId,
        partnerId,
        saleChannel: 'INTERNAL',
        billDate: { gte: minDate },
      },
      include: { lines: true },
      orderBy: [{ billDate: 'asc' }, { createdAt: 'asc' }],
      take: 100,
    });
    const usedBillIds = new Set<string>();

    for (const po of openPos) {
      const poDate = po.orderDate;
      const poQtyByVariant = new Map(
        po.lines.map((l) => [l.tenantProductVariantId, Number(l.quantityOrdered)]),
      );

      const bill = bills.find((b) => {
        if (usedBillIds.has(b.id) || b.billDate < poDate) return false;
        if (b.notes?.toUpperCase().includes(po.poNo.toUpperCase())) return true;
        if (!this.billLinesMatchPoQty(b.lines, poQtyByVariant)) return false;
        return true;
      });
      if (!bill) continue;

      usedBillIds.add(bill.id);
      const tag = `Against ${po.poNo} · child IC-PO plant sale`;
      if (!bill.notes?.includes(po.poNo)) {
        await this.prisma.manufactureSupplyBill.update({
          where: { id: bill.id },
          data: {
            notes: [bill.notes?.trim(), tag].filter(Boolean).join(' · ') || tag,
          },
        });
      }
      await this.applyPlantInternalSaleToPurchaseOrder(tenantId, po.id, {
        billNo: bill.billNo,
        lines: bill.lines.map((l) => ({
          tenantProductVariantId: l.tenantProductVariantId,
          quantity: l.quantity,
          rate: l.rate,
        })),
      });
    }
  }

  private billLinesMatchPoQty(
    billLines: Array<{ tenantProductVariantId: string; quantity: unknown }>,
    poQtyByVariant: Map<string, number>,
  ) {
    if (!poQtyByVariant.size) return false;
    const billQty = new Map<string, number>();
    for (const l of billLines) {
      const id = l.tenantProductVariantId;
      billQty.set(id, round2((billQty.get(id) ?? 0) + Number(l.quantity)));
    }
    for (const [vid, ordered] of poQtyByVariant) {
      const billed = billQty.get(vid) ?? 0;
      if (round2(billed) !== round2(ordered)) return false;
    }
    for (const [vid] of billQty) {
      if (!poQtyByVariant.has(vid)) return false;
    }
    return true;
  }

  async attachPlantInternalBills(
    tenantId: string,
    orders: Array<{
      poNo: string;
      buyerLegalEntityId?: string | null;
      orderDate: string;
      lines?: Array<{ variantId: string; quantityOrdered?: number }>;
    }>,
  ) {
    const hints = new Map<string, { plantBilled: boolean; plantBillNo?: string }>();
    if (!orders.length) return hints;

    const partners = await this.prisma.businessPartner.findMany({
      where: { tenantId, deletedAt: null, isActive: true },
      select: { id: true, customProfile: true },
    });
    const partnerByEntity = new Map<string, string>();
    for (const p of partners) {
      const le = parseLinkedLegalEntityId(p.customProfile);
      if (le) partnerByEntity.set(le, p.id);
    }

    const partnerIds = [
      ...new Set(
        orders
          .map((o) => (o.buyerLegalEntityId ? partnerByEntity.get(o.buyerLegalEntityId) : undefined))
          .filter(Boolean) as string[],
      ),
    ];
    if (!partnerIds.length) return hints;

    const minDate = orders.reduce((min, o) => {
      const d = new Date(o.orderDate);
      return d < min ? d : min;
    }, new Date(orders[0]!.orderDate));

    const bills = await this.prisma.manufactureSupplyBill.findMany({
      where: {
        tenantId,
        partnerId: { in: partnerIds },
        saleChannel: 'INTERNAL',
        billDate: { gte: minDate },
      },
      include: { lines: { select: { tenantProductVariantId: true, quantity: true } } },
      orderBy: { billDate: 'asc' },
      take: 80,
    });

    const usedBillIds = new Set<string>();
    const sortedPos = [...orders].sort(
      (a, b) => new Date(a.orderDate).getTime() - new Date(b.orderDate).getTime(),
    );

    for (const po of sortedPos) {
      const partnerId = po.buyerLegalEntityId
        ? partnerByEntity.get(po.buyerLegalEntityId)
        : undefined;
      if (!partnerId) continue;
      const poDate = new Date(po.orderDate);
      const poQtyByVariant = new Map(
        (po.lines ?? []).map((l) => [l.variantId, Number(l.quantityOrdered ?? 0)]),
      );
      const bill = bills.find((b) => {
        if (usedBillIds.has(b.id) || b.partnerId !== partnerId || b.billDate < poDate) return false;
        if (b.notes?.toUpperCase().includes(po.poNo.toUpperCase())) return true;
        if (!poQtyByVariant.size) return false;
        return this.billLinesMatchPoQty(b.lines, poQtyByVariant);
      });
      if (bill) {
        usedBillIds.add(bill.id);
        hints.set(po.poNo, { plantBilled: true, plantBillNo: bill.billNo });
      }
    }
    return hints;
  }

  private mapPo(po: {
    id: string;
    poNo: string;
    poCategory: ManufacturePoCategory;
    status: ManufacturePoStatus;
    supplierName: string | null;
    warehouseId: string;
    buyerLegalEntityId: string | null;
    sellerLegalEntityId: string | null;
    sourceStockRequestId: string | null;
    orderDate: Date;
    totalAmount: unknown;
    notes: string | null;
    lines?: Array<{
      id: string;
      productName: string;
      tenantProductVariantId: string;
      quantityOrdered: unknown;
      quantityReceived: unknown;
      rate: unknown;
    }>;
  }) {
    return {
      id: po.id,
      poNo: po.poNo,
      poCategory: po.poCategory,
      status: po.status,
      supplierName: po.supplierName,
      warehouseId: po.warehouseId,
      buyerLegalEntityId: po.buyerLegalEntityId,
      sellerLegalEntityId: po.sellerLegalEntityId,
      sourceStockRequestId: po.sourceStockRequestId,
      orderDate: po.orderDate.toISOString().slice(0, 10),
      totalAmount: Number(po.totalAmount),
      notes: po.notes,
      lines: (po.lines ?? []).map((l) => ({
        id: l.id,
        variantId: l.tenantProductVariantId,
        productName: l.productName,
        quantityOrdered: Number(l.quantityOrdered),
        quantityReceived: Number(l.quantityReceived),
        quantityPlantBilled: 0,
        quantityPlantDispatched: 0,
        rate: Number(l.rate),
      })),
    };
  }
}
