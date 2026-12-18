import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AuditAction,
  ManufactureCreditNoteStatus,
  ManufactureGrnStatus,
  ManufactureLedgerEntryType,
  ManufactureLotStatus,
  ManufacturePoCategory,
  ManufacturePoStatus,
  ManufactureQcDecision,
  ManufactureSourceType,
  ManufactureSupplyBillStatus,
  PartnerRole,
  Prisma,
  WarehouseKind,
} from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditService } from '../../common/audit/audit.service';
import { InventoryRepository } from '../inventory/repositories/inventory.repository';
import {
  CreateHoneyGrnDto,
  CreatePurchaseOrderDto,
  QcHoneyCanDto,
  RecordPartnerPaymentDto,
  UpdateHoneyCanQcDto,
} from './dto/manufacturing.dto';
import {
  buildEan13,
  DEFAULT_HONEY_CAN_EAN_PREFIX,
} from './utils/ean13.util';
import {
  buildLedgerClearSource,
  buildLedgerSourceContext,
} from './manufacturing-ledger-source.util';
import { brandingFromSettings } from './manufacturing-invoice-config.util';
import {
  buildPartnerLedgerWhatsAppMessage,
  renderPartnerLedgerStatementHtml,
} from './manufacturing-partner-ledger-print.util';
import {
  computePartnerLedgerDisplayBalances,
  partnerLedgerEntryAffectsBookBalance,
} from './manufacturing-partner-ledger-balance.util';
import { WhatsAppService } from '../whatsapp/whatsapp.service';

@Injectable()
export class ManufacturingProcureV2Service {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventory: InventoryRepository,
    private readonly audit: AuditService,
    private readonly whatsapp: WhatsAppService,
  ) {}

  private honeyCanEanPrefix() {
    const fromEnv = process.env.MFG_HONEY_EAN_PREFIX?.replace(/\D/g, '');
    return fromEnv && fromEnv.length >= 3 ? fromEnv : DEFAULT_HONEY_CAN_EAN_PREFIX;
  }

  private async nextHoneyCanSequence(tenantId: string) {
    const count = await this.prisma.manufactureHoneyCan.count({ where: { tenantId } });
    return count + 1;
  }

  private async nextPoNo(tenantId: string) {
    const d = new Date();
    const ym = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
    const count = await this.prisma.manufacturePurchaseOrder.count({ where: { tenantId } });
    return `PO-${ym}-${String(count + 1).padStart(4, '0')}`;
  }

  private async nextGrnNo(tenantId: string) {
    const d = new Date();
    const ym = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
    const count = await this.prisma.manufactureGrn.count({ where: { tenantId } });
    return `GRN-${ym}-${String(count + 1).padStart(4, '0')}`;
  }

  private calcPoTotal(dto: CreatePurchaseOrderDto) {
    return dto.lines.reduce((sum, l) => {
      if (l.cansOrdered && l.estKgPerCan) {
        return sum + l.cansOrdered * l.estKgPerCan * l.rate;
      }
      return sum + l.quantity * l.rate;
    }, 0);
  }

  async createPurchaseOrderV2(tenantId: string, dto: CreatePurchaseOrderDto, userId?: string) {
    const warehouse = await this.inventory.findWarehouse(tenantId, dto.warehouseId);
    if (!warehouse) throw new NotFoundException('Warehouse not found');
    await this.assertPrimaryCompanyDeliveryWarehouse(tenantId, warehouse);

    let supplierName = dto.supplierName?.trim() ?? null;
    if (dto.supplierId) {
      const supplier = await this.prisma.businessPartner.findFirst({
        where: { id: dto.supplierId, tenantId, deletedAt: null },
      });
      if (!supplier) throw new NotFoundException('Supplier not found');
      supplierName = supplier.displayName;
    }

    const poCategory =
      dto.poCategory === 'HONEY_PROCUREMENT'
        ? ManufacturePoCategory.HONEY_PROCUREMENT
        : ManufacturePoCategory.PACKAGING;

    const totalAmount = this.calcPoTotal(dto);

    const po = await this.prisma.manufacturePurchaseOrder.create({
      data: {
        tenantId,
        poNo: await this.nextPoNo(tenantId),
        poCategory,
        supplierId: dto.supplierId ?? null,
        supplierName,
        warehouseId: dto.warehouseId,
        orderDate: new Date(dto.orderDate),
        advanceAmount: dto.advanceAmount ?? 0,
        totalAmount,
        notes: dto.notes?.trim() || null,
        createdBy: userId,
        lines: {
          create: dto.lines.map((l, i) => {
            const qty =
              l.cansOrdered && l.estKgPerCan
                ? l.cansOrdered * l.estKgPerCan
                : l.quantity;
            return {
              tenantProductVariantId: l.tenantProductVariantId,
              productName: l.productName.trim(),
              quantityOrdered: qty,
              rate: l.rate,
              uom: l.uom ?? (poCategory === ManufacturePoCategory.HONEY_PROCUREMENT ? 'KG' : 'PCS'),
              rateUom: l.rateUom ?? (poCategory === ManufacturePoCategory.HONEY_PROCUREMENT ? 'KG' : 'PCS'),
              cansOrdered: l.cansOrdered ?? null,
              estKgPerCan: l.estKgPerCan ?? null,
              gstPercent: l.gstPercent ?? null,
              isGstApplicable: l.isGstApplicable ?? true,
              sortOrder: i,
            };
          }),
        },
      },
      include: { lines: true },
    });

    if (dto.supplierId && (dto.advanceAmount ?? 0) > 0) {
      await this.postLedgerEntry(tenantId, dto.supplierId, {
        entryType: ManufactureLedgerEntryType.ADVANCE_PAID,
        refType: 'PO',
        refId: po.id,
        refNo: po.poNo,
        debit: 0,
        credit: dto.advanceAmount!,
        notes: `Advance on ${po.poNo}`,
        createdBy: userId,
      });
    }

    return { purchaseOrder: this.mapPo(po) };
  }

  private mapPo(po: {
    totalAmount: unknown;
    advanceAmount: unknown;
    lines: Array<{
      quantityOrdered: unknown;
      quantityReceived: unknown;
      rate: unknown;
      estKgPerCan: unknown | null;
      gstPercent: unknown | null;
    }>;
    [key: string]: unknown;
  }) {
    return {
      ...po,
      totalAmount: Number(po.totalAmount),
      advanceAmount: Number(po.advanceAmount),
      lines: po.lines.map((l) => ({
        ...l,
        quantityOrdered: Number(l.quantityOrdered),
        quantityReceived: Number(l.quantityReceived),
        rate: Number(l.rate),
        estKgPerCan: l.estKgPerCan ? Number(l.estKgPerCan) : null,
        gstPercent: l.gstPercent ? Number(l.gstPercent) : null,
      })),
    };
  }

  async submitPoForApproval(tenantId: string, poId: string, userId?: string) {
    const po = await this.getPo(tenantId, poId);
    if (po.status !== ManufacturePoStatus.DRAFT) {
      throw new BadRequestException('Only DRAFT PO can be submitted');
    }
    const updated = await this.prisma.manufacturePurchaseOrder.update({
      where: { id: poId },
      data: { status: ManufacturePoStatus.PENDING_L1, submittedAt: new Date() },
      include: { lines: true },
    });
    await this.audit.log({
      tenantId,
      userId,
      action: AuditAction.UPDATE,
      entityType: 'manufacture_purchase_order',
      entityId: poId,
      newValues: { status: 'PENDING_L1' },
    });
    return { purchaseOrder: this.mapPo(updated) };
  }

  async approvePoL1(tenantId: string, poId: string, userId?: string) {
    const po = await this.getPo(tenantId, poId);
    if (po.status !== ManufacturePoStatus.PENDING_L1) {
      throw new BadRequestException('PO is not awaiting L1 approval');
    }
    const updated = await this.prisma.manufacturePurchaseOrder.update({
      where: { id: poId },
      data: {
        status: ManufacturePoStatus.PENDING_L2,
        approvalL1By: userId,
        approvalL1At: new Date(),
      },
      include: { lines: true },
    });
    return { purchaseOrder: this.mapPo(updated) };
  }

  async approvePoL2(tenantId: string, poId: string, userId?: string) {
    const po = await this.getPo(tenantId, poId);
    if (po.status !== ManufacturePoStatus.PENDING_L2) {
      throw new BadRequestException('PO is not awaiting L2 approval');
    }
    const updated = await this.prisma.manufacturePurchaseOrder.update({
      where: { id: poId },
      data: {
        status: ManufacturePoStatus.APPROVED,
        approvalL2By: userId,
        approvalL2At: new Date(),
      },
      include: { lines: true },
    });

    // PO is estimate only — payable posts on GRN QC approval (actual weighed purchase).

    return { purchaseOrder: this.mapPo(updated) };
  }

  private async getPo(tenantId: string, poId: string) {
    const po = await this.prisma.manufacturePurchaseOrder.findFirst({
      where: { id: poId, tenantId },
      include: { lines: true },
    });
    if (!po) throw new NotFoundException('Purchase order not found');
    return po;
  }

  /** Raw honey & packaging POs must deliver to primary-company factory godowns / central depots. */
  private async assertPrimaryCompanyDeliveryWarehouse(
    tenantId: string,
    warehouse: { warehouseKind: WarehouseKind; legalEntityId: string | null },
  ) {
    if (
      warehouse.warehouseKind !== WarehouseKind.FACTORY &&
      warehouse.warehouseKind !== WarehouseKind.DEPOT
    ) {
      throw new BadRequestException(
        'Raw honey and packaging POs must deliver to a factory godown or central depot',
      );
    }
    const primary = await this.prisma.legalEntity.findFirst({
      where: { tenantId, isPrimary: true, status: 'ACTIVE' },
      select: { id: true },
    });
    if (primary && warehouse.legalEntityId !== primary.id) {
      throw new BadRequestException(
        'Raw honey and packaging POs must deliver to a primary company warehouse',
      );
    }
  }

  async createHoneyGrn(tenantId: string, dto: CreateHoneyGrnDto, userId?: string) {
    const warehouse = await this.inventory.findWarehouse(tenantId, dto.warehouseId);
    if (!warehouse) throw new NotFoundException('Warehouse not found');

    if (!dto.cans?.length) throw new BadRequestException('At least one can entry required');

    let supplierId = dto.supplierId ?? null;
    let supplierName = dto.supplierName?.trim() ?? null;
    if (dto.purchaseOrderId) {
      const po = await this.getPo(tenantId, dto.purchaseOrderId);
      if (po.status !== ManufacturePoStatus.APPROVED && po.status !== ManufacturePoStatus.PARTIAL) {
        throw new BadRequestException('PO must be approved before honey receive');
      }
      supplierId = po.supplierId;
      supplierName = po.supplierName;
    }

    const grn = await this.prisma.manufactureGrn.create({
      data: {
        tenantId,
        grnNo: await this.nextGrnNo(tenantId),
        purchaseOrderId: dto.purchaseOrderId ?? null,
        supplierId,
        supplierName,
        warehouseId: dto.warehouseId,
        receivedDate: new Date(dto.receivedDate),
        sourceType: ManufactureSourceType.EXTERNAL_SUPPLIER,
        isHoneyReceive: true,
        notes: dto.notes?.trim() || null,
        createdBy: userId,
        status: ManufactureGrnStatus.DRAFT,
      },
    });

    const cansCreated = [];
    let totalAmount = 0;

    for (const entry of dto.cans) {
      const variant = await this.prisma.tenantProductVariant.findFirst({
        where: { id: entry.variantId, tenantId, deletedAt: null },
        include: { tenantProduct: { select: { id: true, name: true } } },
      });
      if (!variant) throw new BadRequestException(`Variant ${entry.variantId} not found`);

      const year = new Date().getFullYear();
      const seq = await this.nextHoneyCanSequence(tenantId);
      const canNo = `CAN-${year}-${String(seq).padStart(5, '0')}`;
      const barcode = buildEan13(this.honeyCanEanPrefix(), seq);
      const lineAmount = entry.netWeightKg * entry.ratePerKg;
      totalAmount += lineAmount;

      const lotNo = `${canNo}-LOT`;
      const rawLot = await this.prisma.manufactureRawLot.create({
        data: {
          tenantId,
          lotNo,
          sourceType: ManufactureSourceType.EXTERNAL_SUPPLIER,
          grnId: grn.id,
          supplierId,
          productId: variant.tenantProduct.id,
          variantId: variant.id,
          warehouseId: dto.warehouseId,
          quantityReceived: entry.netWeightKg,
          quantityRemaining: entry.netWeightKg,
          unitCost: entry.ratePerKg,
          status: ManufactureLotStatus.QUARANTINE,
          createdBy: userId,
        },
      });

      const can = await this.prisma.manufactureHoneyCan.create({
        data: {
          tenantId,
          canNo,
          barcode,
          grnId: grn.id,
          rawLotId: rawLot.id,
          productId: variant.tenantProduct.id,
          variantId: variant.id,
          honeyTypeName: entry.honeyTypeName.trim(),
          grossWeightKg: entry.grossWeightKg ?? null,
          tareWeightKg: entry.tareWeightKg ?? null,
          netWeightKg: entry.netWeightKg,
          ratePerKg: entry.ratePerKg,
          lineAmount,
          status: ManufactureLotStatus.QUARANTINE,
          createdBy: userId,
        },
      });

      cansCreated.push({
        ...can,
        netWeightKg: Number(can.netWeightKg),
        lineAmount: Number(can.lineAmount),
        ratePerKg: Number(can.ratePerKg),
        receiveSticker: {
          canNo: can.canNo,
          barcode: can.barcode,
          honeyType: can.honeyTypeName,
          netKg: Number(can.netWeightKg),
          farmer: supplierName,
        },
      });
    }

    await this.prisma.manufactureGrn.update({
      where: { id: grn.id },
      data: { status: ManufactureGrnStatus.QC_PENDING },
    });

    // Purchase payable posts per can when QC approves (matches stock inward + GST purchase register).

    if (dto.purchaseOrderId) {
      await this.prisma.manufacturePurchaseOrder.update({
        where: { id: dto.purchaseOrderId },
        data: { status: ManufacturePoStatus.RECEIVED },
      });
    }

    return { grn, cans: cansCreated, totalAmount };
  }

  async previewHoneyCanBarcodes(tenantId: string, count: number) {
    const base = await this.nextHoneyCanSequence(tenantId) - 1;
    const prefix = this.honeyCanEanPrefix();
    const safeCount = Math.min(Math.max(count, 1), 500);
    return {
      prefix,
      format: 'EAN-13',
      barcodes: Array.from({ length: safeCount }, (_, i) =>
        buildEan13(prefix, base + i + 1),
      ),
    };
  }

  async listHoneyCans(tenantId: string, status?: ManufactureLotStatus) {
    const cans = await this.prisma.manufactureHoneyCan.findMany({
      where: { tenantId, ...(status ? { status } : {}) },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return {
      cans: cans.map((c) => ({
        ...c,
        netWeightKg: Number(c.netWeightKg),
        lineAmount: Number(c.lineAmount),
        ratePerKg: c.ratePerKg ? Number(c.ratePerKg) : null,
        grossWeightKg: c.grossWeightKg ? Number(c.grossWeightKg) : null,
        tareWeightKg: c.tareWeightKg ? Number(c.tareWeightKg) : null,
        moisturePct: c.moisturePct ? Number(c.moisturePct) : null,
        sugarBrickValue: c.sugarBrickValue ? Number(c.sugarBrickValue) : null,
        roomTempC: c.roomTempC ? Number(c.roomTempC) : null,
        qcAt: c.qcAt?.toISOString() ?? null,
      })),
    };
  }

  async qcHoneyCan(tenantId: string, dto: QcHoneyCanDto, userId?: string) {
    const can = await this.prisma.manufactureHoneyCan.findFirst({
      where: { id: dto.canId, tenantId },
      include: { grn: { select: { id: true, grnNo: true, supplierId: true, purchaseOrderId: true } } },
    });
    if (!can) throw new NotFoundException('Honey can not found');
    if (can.qcAt) {
      throw new BadRequestException(
        `Can ${can.canNo} (${can.barcode}) already QC passed — use update to revise readings only`,
      );
    }
    if (can.status !== ManufactureLotStatus.QUARANTINE && can.status !== ManufactureLotStatus.HOLD) {
      throw new BadRequestException('Can not in quarantine — first-time QC only for received cans');
    }

    await this.prisma.manufactureQcRecord.create({
      data: {
        tenantId,
        entityType: 'HONEY_CAN',
        entityId: can.id,
        decision: dto.decision,
        moisturePct: dto.moisturePct,
        sugarBrickValue: dto.sugarBrickValue,
        roomTempC: dto.roomTempC,
        notes: dto.notes?.trim() || null,
        recordedBy: userId,
      },
    });

    const pass =
      dto.decision === ManufactureQcDecision.PASS ||
      dto.decision === ManufactureQcDecision.CONDITIONAL;

    if (pass && can.rawLotId) {
      const lot = await this.prisma.manufactureRawLot.findFirst({
        where: { id: can.rawLotId, tenantId },
      });
      if (lot) {
        await this.inventory.postPurchaseIn({
          tenantId,
          warehouseId: lot.warehouseId,
          variantId: lot.variantId,
          quantityIn: Number(can.netWeightKg),
          entryDate: new Date(),
          unitCost: can.ratePerKg ? Number(can.ratePerKg) : undefined,
          rawLotId: lot.id,
          notes: `QC pass can ${can.canNo}`,
          createdBy: userId,
        });
        await this.prisma.manufactureRawLot.update({
          where: { id: lot.id },
          data: { status: ManufactureLotStatus.AVAILABLE, qcPassedAt: new Date() },
        });
      }
    }

    const newStatus = pass
      ? ManufactureLotStatus.AVAILABLE
      : dto.decision === ManufactureQcDecision.FAIL
        ? ManufactureLotStatus.REJECTED
        : ManufactureLotStatus.HOLD;

    const updated = await this.prisma.manufactureHoneyCan.update({
      where: { id: can.id },
      data: {
        status: newStatus,
        moisturePct: dto.moisturePct,
        sugarBrickValue: dto.sugarBrickValue,
        roomTempC: dto.roomTempC,
        qcDecision: dto.decision,
        qcAt: new Date(),
        qcBy: userId,
      },
    });

    if (pass && can.grn?.supplierId) {
      await this.postHoneyPurchaseOnQc(tenantId, can.grn, updated, userId);
    }

    const qcSticker = pass
      ? {
          canNo: updated.canNo,
          barcode: updated.barcode,
          honeyType: updated.honeyTypeName,
          moisturePct: dto.moisturePct,
          sugarBrickValue: dto.sugarBrickValue,
          roomTempC: dto.roomTempC,
          qcDate: new Date().toISOString(),
          status: 'QC PASSED',
        }
      : null;

    return {
      can: {
        ...updated,
        netWeightKg: Number(updated.netWeightKg),
        lineAmount: Number(updated.lineAmount),
      },
      qcSticker,
    };
  }

  async updateHoneyCanQc(
    tenantId: string,
    canId: string,
    dto: UpdateHoneyCanQcDto,
    userId?: string,
  ) {
    const can = await this.prisma.manufactureHoneyCan.findFirst({
      where: { id: canId, tenantId },
    });
    if (!can) throw new NotFoundException('Honey can not found');
    if (!can.qcAt) {
      throw new BadRequestException(
        'Can has not passed QC yet — complete first-time QC before updating readings',
      );
    }
    if (can.status !== ManufactureLotStatus.AVAILABLE) {
      throw new BadRequestException('Only QC-passed available cans can have readings updated');
    }

    await this.prisma.manufactureQcRecord.create({
      data: {
        tenantId,
        entityType: 'HONEY_CAN',
        entityId: can.id,
        decision: can.qcDecision ?? ManufactureQcDecision.PASS,
        moisturePct: dto.moisturePct,
        sugarBrickValue: dto.sugarBrickValue,
        roomTempC: dto.roomTempC,
        notes: dto.notes?.trim()
          ? `QC_UPDATE: ${dto.notes.trim()}`
          : 'QC_UPDATE: readings revised',
        recordedBy: userId,
      },
    });

    const updated = await this.prisma.manufactureHoneyCan.update({
      where: { id: can.id },
      data: {
        moisturePct: dto.moisturePct,
        sugarBrickValue: dto.sugarBrickValue,
        roomTempC: dto.roomTempC,
      },
    });

    const qcSticker = {
      canNo: updated.canNo,
      barcode: updated.barcode,
      honeyType: updated.honeyTypeName,
      moisturePct: dto.moisturePct,
      sugarBrickValue: dto.sugarBrickValue,
      roomTempC: dto.roomTempC,
      qcDate: updated.qcAt?.toISOString() ?? new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      status: 'QC PASSED (updated)',
    };

    return {
      can: {
        ...updated,
        netWeightKg: Number(updated.netWeightKg),
        lineAmount: Number(updated.lineAmount),
        qcAt: updated.qcAt?.toISOString() ?? null,
      },
      qcSticker,
      updated: true,
    };
  }

  async getPartnerLedger(
    tenantId: string,
    partnerId: string,
    query?: {
      page?: number;
      limit?: number;
      dateFrom?: string;
      dateTo?: string;
      entryType?: string;
      legalEntityId?: string;
    },
  ) {
    const page = Math.max(1, query?.page ?? 1);
    const limit = Math.min(5000, Math.max(1, query?.limit ?? 25));
    const skip = (page - 1) * limit;

    const where: Prisma.ManufacturePartnerLedgerEntryWhereInput = {
      tenantId,
      partnerId,
    };

    if (query?.entryType && query.entryType !== 'all') {
      where.entryType = query.entryType as ManufactureLedgerEntryType;
    }

    if (query?.legalEntityId) {
      where.legalEntityId = query.legalEntityId;
    }

    if (query?.dateFrom || query?.dateTo) {
      where.entryDate = {};
      if (query.dateFrom) {
        where.entryDate.gte = new Date(query.dateFrom);
      }
      if (query.dateTo) {
        const to = new Date(query.dateTo);
        to.setHours(23, 59, 59, 999);
        where.entryDate.lte = to;
      }
    }

    const [total, entries, latestEntry] = await Promise.all([
      this.prisma.manufacturePartnerLedgerEntry.count({ where }),
      this.prisma.manufacturePartnerLedgerEntry.findMany({
        where,
        orderBy: [{ entryDate: 'desc' }, { createdAt: 'desc' }],
        skip,
        take: limit,
      }),
      this.prisma.manufacturePartnerLedgerEntry.findFirst({
        where: query?.legalEntityId
          ? { tenantId, partnerId, legalEntityId: query.legalEntityId }
          : { tenantId, partnerId },
        orderBy: [{ entryDate: 'desc' }, { createdAt: 'desc' }],
        select: { balanceAfter: true },
      }),
    ]);

    const balance = latestEntry?.balanceAfter ? Number(latestEntry.balanceAfter) : 0;

    let availableSchemeReward = 0;
    let availableOpenCredit = 0;
    try {
      const openCreditNotes = await this.prisma.manufactureCreditNote.findMany({
        where: {
          tenantId,
          partnerId,
          status: {
            in: [
              ManufactureCreditNoteStatus.OPEN,
              ManufactureCreditNoteStatus.PARTIALLY_USED,
            ],
          },
        },
      });
      availableOpenCredit = openCreditNotes.reduce(
        (s, cn) => s + Number(cn.balanceRemaining),
        0,
      );
      availableSchemeReward = openCreditNotes
        .filter((cn) => cn.schemeId != null)
        .reduce((s, cn) => s + Number(cn.balanceRemaining), 0);
    } catch {
      availableSchemeReward = 0;
      availableOpenCredit = 0;
    }

    const mapped = entries.map((e) => ({
      ...e,
      debit: Number(e.debit),
      credit: Number(e.credit),
      balanceAfter: Number(e.balanceAfter),
    }));

    const balanceScopeWhere: Prisma.ManufacturePartnerLedgerEntryWhereInput = query?.legalEntityId
      ? { tenantId, partnerId, legalEntityId: query.legalEntityId }
      : { tenantId, partnerId };

    const allForDisplay = await this.prisma.manufacturePartnerLedgerEntry.findMany({
      where: balanceScopeWhere,
      orderBy: [{ entryDate: 'asc' }, { createdAt: 'asc' }],
      take: 5000,
      select: {
        id: true,
        entryType: true,
        debit: true,
        credit: true,
        balanceAfter: true,
        entryDate: true,
        createdAt: true,
      },
    });
    const displayBalanceMap = computePartnerLedgerDisplayBalances(
      allForDisplay.map((e) => ({
        id: e.id,
        entryType: e.entryType,
        debit: Number(e.debit),
        credit: Number(e.credit),
        balanceAfter: Number(e.balanceAfter),
        entryDate: e.entryDate,
        createdAt: e.createdAt,
      })),
    );

    const sourceContext = await buildLedgerSourceContext(tenantId, mapped, {
      loadBills: async (ids) => {
        if (!ids.length) return [];
        const rows = await this.prisma.manufactureSupplyBill.findMany({
          where: { tenantId, id: { in: ids } },
          select: { id: true, billNo: true, billDate: true },
        });
        return rows;
      },
      loadBillsByNo: async (nos) => {
        if (!nos.length) return [];
        const rows = await this.prisma.manufactureSupplyBill.findMany({
          where: { tenantId, billNo: { in: nos } },
          select: { id: true, billNo: true, billDate: true },
        });
        return rows;
      },
      loadCreditNotes: async (ids) => {
        if (!ids.length) return [];
        const rows = await this.prisma.manufactureCreditNote.findMany({
          where: { tenantId, id: { in: ids } },
          select: {
            id: true,
            cnNo: true,
            schemeId: true,
            sourceBillIds: true,
          },
        });
        const schemeIds = [...new Set(rows.map((r) => r.schemeId).filter(Boolean))] as string[];
        const schemes = schemeIds.length
          ? await this.prisma.manufactureSalesScheme.findMany({
              where: { tenantId, id: { in: schemeIds } },
              select: { id: true, name: true },
            })
          : [];
        const schemeNames = new Map(schemes.map((s) => [s.id, s.name]));
        return rows.map((row) => ({
          id: row.id,
          cnNo: row.cnNo,
          schemeId: row.schemeId,
          schemeName: row.schemeId ? schemeNames.get(row.schemeId) ?? null : null,
          sourceBillIds: row.sourceBillIds,
        }));
      },
      loadRewardApplications: async (creditNoteIds) => {
        if (!creditNoteIds.length) return [];
        const rows = await this.prisma.manufactureCreditNoteApplication.findMany({
          where: { tenantId, creditNoteId: { in: creditNoteIds } },
          select: {
            creditNoteId: true,
            supplyBillId: true,
            amount: true,
          },
          orderBy: { appliedAt: 'desc' },
        });
        return rows.map((row) => ({
          creditNoteId: row.creditNoteId,
          supplyBillId: row.supplyBillId,
          amount: Number(row.amount),
        }));
      },
    });

    const enriched = mapped.map((e) => ({
      ...e,
      displayBalanceAfter: displayBalanceMap.get(e.id) ?? e.balanceAfter,
      memoEntry: !partnerLedgerEntryAffectsBookBalance(e.entryType),
      clearSource: buildLedgerClearSource(e, sourceContext),
    }));

    const [
      purchaseAgg,
      paymentAgg,
      receiptAgg,
      salesAgg,
    ] = await Promise.all([
      this.prisma.manufacturePartnerLedgerEntry.aggregate({
        where: { ...where, entryType: ManufactureLedgerEntryType.GRN_PAYABLE },
        _sum: { debit: true },
      }),
      this.prisma.manufacturePartnerLedgerEntry.aggregate({
        where: {
          ...where,
          entryType: {
            in: [
              ManufactureLedgerEntryType.PAYMENT,
              ManufactureLedgerEntryType.ADVANCE_PAID,
            ],
          },
        },
        _sum: { credit: true },
      }),
      this.prisma.manufacturePartnerLedgerEntry.aggregate({
        where: { ...where, entryType: ManufactureLedgerEntryType.RECEIPT },
        _sum: { credit: true },
      }),
      this.prisma.manufacturePartnerLedgerEntry.aggregate({
        where: { ...where, entryType: ManufactureLedgerEntryType.SALE_RECEIVABLE },
        _sum: { debit: true },
      }),
    ]);

    const totalPurchases = Number(purchaseAgg._sum.debit ?? 0);
    const totalPayments = Number(paymentAgg._sum.credit ?? 0);
    const totalReceipts = Number(receiptAgg._sum.credit ?? 0);
    const totalSales = Number(salesAgg._sum.debit ?? 0);

    const pageDebit = enriched.reduce((s, e) => s + e.debit, 0);
    const pageCredit = enriched.reduce((s, e) => s + e.credit, 0);

    const bookBalance = balance;
    const walletCredits = Math.round(availableOpenCredit * 100) / 100;

    return {
      entries: enriched,
      balance: bookBalance,
      bookBalance,
      walletCredits,
      availableOpenCredit: walletCredits,
      totalPurchases: Math.round(totalPurchases * 100) / 100,
      totalPayments: Math.round(totalPayments * 100) / 100,
      totalSales: Math.round(totalSales * 100) / 100,
      totalReceipts: Math.round(totalReceipts * 100) / 100,
      availableSchemeReward: Math.round(availableSchemeReward * 100) / 100,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
      pageTotals: {
        debit: Math.round(pageDebit * 100) / 100,
        credit: Math.round(pageCredit * 100) / 100,
        count: enriched.length,
      },
    };
  }

  async getPartnerLedgerStatement(
    tenantId: string,
    partnerId: string,
    query?: { dateFrom?: string; dateTo?: string; legalEntityId?: string },
  ) {
    const partner = await this.prisma.businessPartner.findFirst({
      where: { id: partnerId, tenantId, deletedAt: null },
      include: {
        roles: true,
        addresses: {
          where: { deletedAt: null },
          orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
          take: 1,
        },
      },
    });
    if (!partner) throw new NotFoundException('Partner not found');

    const isCustomer = partner.roles.some(
      (r) => r.role === PartnerRole.CUSTOMER || r.role === PartnerRole.CUSTOMER_VENDOR,
    );
    const isReceivable = isCustomer;

    const baseWhere: Prisma.ManufacturePartnerLedgerEntryWhereInput = {
      tenantId,
      partnerId,
      ...(query?.legalEntityId ? { legalEntityId: query.legalEntityId } : {}),
    };

    const where: Prisma.ManufacturePartnerLedgerEntryWhereInput = { ...baseWhere };

    if (query?.dateFrom || query?.dateTo) {
      where.entryDate = {};
      if (query.dateFrom) where.entryDate.gte = new Date(query.dateFrom);
      if (query.dateTo) {
        const to = new Date(query.dateTo);
        to.setHours(23, 59, 59, 999);
        where.entryDate.lte = to;
      }
    }

    const openingWhere: Prisma.ManufacturePartnerLedgerEntryWhereInput = { ...baseWhere };
    if (query?.dateFrom) {
      openingWhere.entryDate = { lt: new Date(query.dateFrom) };
    }

    const [entries, openingEntry, latestEntry, settings] = await Promise.all([
      this.prisma.manufacturePartnerLedgerEntry.findMany({
        where,
        orderBy: [{ entryDate: 'asc' }, { createdAt: 'asc' }],
        take: 5000,
      }),
      query?.dateFrom
        ? this.prisma.manufacturePartnerLedgerEntry.findFirst({
            where: openingWhere,
            orderBy: [{ entryDate: 'desc' }, { createdAt: 'desc' }],
            select: { balanceAfter: true },
          })
        : Promise.resolve(null),
      this.prisma.manufacturePartnerLedgerEntry.findFirst({
        where: baseWhere,
        orderBy: [{ entryDate: 'desc' }, { createdAt: 'desc' }],
        select: { balanceAfter: true },
      }),
      this.prisma.manufactureSettings.findUnique({ where: { tenantId } }),
    ]);

    const mapped = entries.map((e) => ({
      ...e,
      debit: Number(e.debit),
      credit: Number(e.credit),
      balanceAfter: Number(e.balanceAfter),
    }));

    const sourceContext = await buildLedgerSourceContext(tenantId, mapped, {
      loadBills: async (ids) => {
        if (!ids.length) return [];
        return this.prisma.manufactureSupplyBill.findMany({
          where: { tenantId, id: { in: ids } },
          select: { id: true, billNo: true, billDate: true },
        });
      },
      loadBillsByNo: async (nos) => {
        if (!nos.length) return [];
        return this.prisma.manufactureSupplyBill.findMany({
          where: { tenantId, billNo: { in: nos } },
          select: { id: true, billNo: true, billDate: true },
        });
      },
      loadCreditNotes: async (ids) => {
        if (!ids.length) return [];
        const rows = await this.prisma.manufactureCreditNote.findMany({
          where: { tenantId, id: { in: ids } },
          select: { id: true, cnNo: true, schemeId: true, sourceBillIds: true },
        });
        const schemeIds = [...new Set(rows.map((r) => r.schemeId).filter(Boolean))] as string[];
        const schemes = schemeIds.length
          ? await this.prisma.manufactureSalesScheme.findMany({
              where: { tenantId, id: { in: schemeIds } },
              select: { id: true, name: true },
            })
          : [];
        const schemeNames = new Map(schemes.map((s) => [s.id, s.name]));
        return rows.map((row) => ({
          id: row.id,
          cnNo: row.cnNo,
          schemeId: row.schemeId,
          schemeName: row.schemeId ? schemeNames.get(row.schemeId) ?? null : null,
          sourceBillIds: row.sourceBillIds,
        }));
      },
      loadRewardApplications: async (creditNoteIds) => {
        if (!creditNoteIds.length) return [];
        const rows = await this.prisma.manufactureCreditNoteApplication.findMany({
          where: { tenantId, creditNoteId: { in: creditNoteIds } },
          select: { creditNoteId: true, supplyBillId: true, amount: true },
          orderBy: { appliedAt: 'desc' },
        });
        return rows.map((row) => ({
          creditNoteId: row.creditNoteId,
          supplyBillId: row.supplyBillId,
          amount: Number(row.amount),
        }));
      },
    });

    const enriched = mapped.map((e) => ({
      ...e,
      clearSource: buildLedgerClearSource(e, sourceContext),
    }));

    const [
      purchaseAgg,
      paymentAgg,
      receiptAgg,
      salesAgg,
    ] = await Promise.all([
      this.prisma.manufacturePartnerLedgerEntry.aggregate({
        where: { ...where, entryType: ManufactureLedgerEntryType.GRN_PAYABLE },
        _sum: { debit: true },
      }),
      this.prisma.manufacturePartnerLedgerEntry.aggregate({
        where: {
          ...where,
          entryType: {
            in: [ManufactureLedgerEntryType.PAYMENT, ManufactureLedgerEntryType.ADVANCE_PAID],
          },
        },
        _sum: { credit: true },
      }),
      this.prisma.manufacturePartnerLedgerEntry.aggregate({
        where: { ...where, entryType: ManufactureLedgerEntryType.RECEIPT },
        _sum: { credit: true },
      }),
      this.prisma.manufacturePartnerLedgerEntry.aggregate({
        where: { ...where, entryType: ManufactureLedgerEntryType.SALE_RECEIVABLE },
        _sum: { debit: true },
      }),
    ]);

    const periodDebit = enriched.reduce((s, e) => s + e.debit, 0);
    const periodCredit = enriched.reduce((s, e) => s + e.credit, 0);
    const openingBalance = openingEntry ? Number(openingEntry.balanceAfter) : 0;
    const closingBalance = enriched.length
      ? enriched[enriched.length - 1].balanceAfter
      : openingEntry
        ? Number(openingEntry.balanceAfter)
        : latestEntry
          ? Number(latestEntry.balanceAfter)
          : 0;

    let openBills: Array<{
      billNo: string;
      billDate: Date | null;
      dueDate: Date | null;
      grandTotal: number;
      balanceDue: number;
      amountPaid: number;
    }> = [];
    if (isReceivable) {
      const bills = await this.prisma.manufactureSupplyBill.findMany({
        where: {
          tenantId,
          partnerId,
          balanceDue: { gt: 0 },
          status: {
            notIn: [ManufactureSupplyBillStatus.CANCELLED, ManufactureSupplyBillStatus.INVOICED],
          },
        },
        orderBy: [{ billDate: 'asc' }, { createdAt: 'asc' }],
        select: {
          billNo: true,
          billDate: true,
          dueDate: true,
          grandTotal: true,
          balanceDue: true,
          amountPaid: true,
        },
      });
      openBills = bills.map((b) => ({
        billNo: b.billNo,
        billDate: b.billDate,
        dueDate: b.dueDate,
        grandTotal: Number(b.grandTotal),
        balanceDue: Number(b.balanceDue),
        amountPaid: Number(b.amountPaid),
      }));
    }

    const branding = brandingFromSettings(settings);
    const addr = partner.addresses[0];
    const addressLine = addr
      ? [addr.addressLine1, addr.city, addr.district, addr.state, addr.pincode]
          .filter(Boolean)
          .join(', ')
      : null;

    const generatedAt = new Date().toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });

    const periodLabel =
      query?.dateFrom && query?.dateTo
        ? `${query.dateFrom} to ${query.dateTo}`
        : query?.dateFrom
          ? `from ${query.dateFrom}`
          : query?.dateTo
            ? `up to ${query.dateTo}`
            : 'all dates';

    const html = renderPartnerLedgerStatementHtml({
      branding,
      partner: {
        displayName: partner.displayName,
        code: partner.code,
        mobile: partner.mobile,
        gstin: partner.gstin,
        addressLine,
      },
      period: { from: query?.dateFrom, to: query?.dateTo },
      isReceivable,
      openingBalance,
      closingBalance,
      totals: {
        sales: Math.round(Number(salesAgg._sum.debit ?? 0) * 100) / 100,
        receipts: Math.round(Number(receiptAgg._sum.credit ?? 0) * 100) / 100,
        purchases: Math.round(Number(purchaseAgg._sum.debit ?? 0) * 100) / 100,
        payments: Math.round(Number(paymentAgg._sum.credit ?? 0) * 100) / 100,
        debit: Math.round(periodDebit * 100) / 100,
        credit: Math.round(periodCredit * 100) / 100,
      },
      entries: enriched,
      openBills,
      generatedAt,
    });

    const openDue = openBills.reduce((s, b) => s + b.balanceDue, 0);

    return {
      html,
      partner: {
        id: partner.id,
        displayName: partner.displayName,
        code: partner.code,
        mobile: partner.mobile,
        isReceivable,
      },
      period: { from: query?.dateFrom ?? null, to: query?.dateTo ?? null, label: periodLabel },
      openingBalance,
      closingBalance,
      currentBalance: latestEntry ? Number(latestEntry.balanceAfter) : 0,
      entryCount: enriched.length,
      totals: {
        sales: Math.round(Number(salesAgg._sum.debit ?? 0) * 100) / 100,
        receipts: Math.round(Number(receiptAgg._sum.credit ?? 0) * 100) / 100,
        purchases: Math.round(Number(purchaseAgg._sum.debit ?? 0) * 100) / 100,
        payments: Math.round(Number(paymentAgg._sum.credit ?? 0) * 100) / 100,
      },
      openDue: Math.round(openDue * 100) / 100,
      whatsappMessage: buildPartnerLedgerWhatsAppMessage({
        companyName: branding.legalName || 'Manufacturing ERP',
        partnerName: partner.displayName,
        partnerCode: partner.code,
        periodLabel,
        isReceivable,
        openingBalance,
        closingBalance,
        totalSales: Number(salesAgg._sum.debit ?? 0),
        totalReceipts: Number(receiptAgg._sum.credit ?? 0),
        totalPurchases: Number(purchaseAgg._sum.debit ?? 0),
        totalPayments: Number(paymentAgg._sum.credit ?? 0),
        entryCount: enriched.length,
        openDue,
      }),
    };
  }

  async sharePartnerLedgerWhatsApp(
    tenantId: string,
    partnerId: string,
    query?: { dateFrom?: string; dateTo?: string },
  ) {
    const statement = await this.getPartnerLedgerStatement(tenantId, partnerId, query);
    const phone = statement.partner.mobile?.replace(/\D/g, '').slice(-10);
    const message = statement.whatsappMessage;

    if (!phone || !/^[6-9]\d{9}$/.test(phone)) {
      return {
        sent: false,
        message,
        whatsappUrl: `https://wa.me/?text=${encodeURIComponent(message)}`,
        hint: 'Partner mobile not set — opened WhatsApp without recipient. Add mobile on partner profile.',
        statement,
      };
    }

    const creds = this.whatsapp.globalCreds();
    if (creds) {
      try {
        const result = await this.whatsapp.sendTextMessage({ creds, to: phone, text: message });
        return { sent: true, to: phone, message, result, statement };
      } catch {
        // fall through to wa.me link
      }
    }

    const link = this.whatsapp.waMeLink(phone, message);
    const whatsappUrl = link.mode === 'link' ? link.url : undefined;
    return {
      sent: false,
      to: phone,
      message,
      whatsappUrl,
      hint: 'Opened WhatsApp — attach the PDF statement after saving from Print → Save as PDF',
      statement,
    };
  }

  /** Raw honey farmer purchase — 0% GST, posts once per QC-approved can. */
  private async postHoneyPurchaseOnQc(
    tenantId: string,
    grn: { id: string; grnNo: string; supplierId: string | null; purchaseOrderId: string | null },
    can: { id: string; canNo: string; lineAmount: unknown; netWeightKg: unknown; ratePerKg: unknown },
    userId?: string,
  ) {
    if (!grn.supplierId) return;

    const legacyBulk = await this.prisma.manufacturePartnerLedgerEntry.findFirst({
      where: {
        tenantId,
        partnerId: grn.supplierId,
        entryType: ManufactureLedgerEntryType.GRN_PAYABLE,
        refType: 'GRN',
        refId: grn.id,
      },
    });
    if (legacyBulk) return;

    const existing = await this.prisma.manufacturePartnerLedgerEntry.findFirst({
      where: {
        tenantId,
        partnerId: grn.supplierId,
        entryType: ManufactureLedgerEntryType.GRN_PAYABLE,
        refType: 'HONEY_CAN',
        refId: can.id,
      },
    });
    if (existing) return;

    const amount = Number(can.lineAmount);
    if (amount <= 0) return;

    const netKg = Number(can.netWeightKg);
    const rate = can.ratePerKg ? Number(can.ratePerKg) : 0;
    const poRef = grn.purchaseOrderId ? ' · PO linked' : '';

    await this.postLedgerEntry(tenantId, grn.supplierId, {
      entryType: ManufactureLedgerEntryType.GRN_PAYABLE,
      refType: 'HONEY_CAN',
      refId: can.id,
      refNo: grn.grnNo,
      debit: amount,
      credit: 0,
      notes: `Purchase ${grn.grnNo} · ${can.canNo} · ${netKg} kg @ ₹${rate}/kg · raw honey 0% GST${poRef}`,
      createdBy: userId,
    });
  }

  async postVendorPayable(
    tenantId: string,
    partnerId: string,
    opts: {
      amount: number;
      refType: string;
      refId: string;
      refNo: string;
      notes?: string;
      entryDate?: Date;
    },
    userId?: string,
  ) {
    return this.postLedgerEntry(tenantId, partnerId, {
      entryType: ManufactureLedgerEntryType.GRN_PAYABLE,
      refType: opts.refType,
      refId: opts.refId,
      refNo: opts.refNo,
      debit: opts.amount,
      credit: 0,
      notes: opts.notes,
      entryDate: opts.entryDate,
      createdBy: userId,
    });
  }

  async recordPartnerPayment(tenantId: string, dto: RecordPartnerPaymentDto, userId?: string) {
    const partner = await this.prisma.businessPartner.findFirst({
      where: { id: dto.partnerId, tenantId, deletedAt: null },
    });
    if (!partner) throw new NotFoundException('Partner not found');

    const entry = await this.postLedgerEntry(tenantId, dto.partnerId, {
      entryType: ManufactureLedgerEntryType.PAYMENT,
      refType: 'PAYMENT',
      refId: null,
      refNo: null,
      debit: 0,
      credit: dto.amount,
      notes: dto.notes?.trim() || 'Payment to partner',
      entryDate: dto.entryDate ? new Date(dto.entryDate) : new Date(),
      createdBy: userId,
    });

    return { entry };
  }

  private async postLedgerEntry(
    tenantId: string,
    partnerId: string,
    data: {
      entryType: ManufactureLedgerEntryType;
      refType?: string;
      refId?: string | null;
      refNo?: string | null;
      debit: number;
      credit: number;
      notes?: string;
      entryDate?: Date;
      createdBy?: string;
    },
  ) {
    const last = await this.prisma.manufacturePartnerLedgerEntry.findFirst({
      where: { tenantId, partnerId },
      orderBy: [{ entryDate: 'desc' }, { createdAt: 'desc' }],
    });
    const prevBalance = last ? Number(last.balanceAfter) : 0;
    const balanceAfter = prevBalance + data.debit - data.credit;

    return this.prisma.manufacturePartnerLedgerEntry.create({
      data: {
        tenantId,
        partnerId,
        entryType: data.entryType,
        refType: data.refType ?? null,
        refId: data.refId ?? null,
        refNo: data.refNo ?? null,
        debit: data.debit,
        credit: data.credit,
        balanceAfter,
        notes: data.notes ?? null,
        entryDate: data.entryDate ?? new Date(),
        createdBy: data.createdBy,
      },
    });
  }

  async listMfgRoles() {
    return {
      roles: [
        {
          code: 'MFG_OWNER',
          name: 'Manufacturing Owner',
          description: 'Full access — can approve L1 & L2 (final owner sign-off)',
          permissions: ['*'],
          approvalLevel: 'L1 + L2',
          demoLogin: { mobile: '9876543210', mpin: '3210' },
        },
        {
          code: 'MFG_PROCUREMENT_MANAGER',
          name: 'Procurement Manager',
          description: 'Create PO, submit, L1 approve, record advances, manage suppliers',
          permissions: [
            'manufacture.read',
            'manufacture.manage',
            'manufacture.po',
            'manufacture.po.l1',
            'manufacture.ledger',
          ],
          approvalLevel: 'L1',
          demoLogin: { mobile: '9876543211', mpin: '3211' },
        },
        {
          code: 'MFG_PLANT_MANAGER',
          name: 'Plant Manager',
          description: 'L2 PO approval (operations), production oversight',
          permissions: [
            'manufacture.read',
            'manufacture.po.l2',
            'manufacture.production',
            'manufacture.bom',
            'manufacture.expense.manage',
          ],
          approvalLevel: 'L2',
          demoLogin: { mobile: '9876543212', mpin: '3212' },
        },
        {
          code: 'MFG_STORE_KEEPER',
          name: 'Store Keeper',
          description: 'GRN receive, stock transfer dispatch/receive, packaging inward',
          permissions: [
            'manufacture.read',
            'manufacture.grn',
            'manufacture.po',
            'manufacture.warehouse.read',
            'manufacture.warehouse.transfer',
            'manufacture.warehouse.receive',
          ],
          approvalLevel: null,
          demoLogin: { mobile: '9876543213', mpin: '3213' },
        },
        {
          code: 'MFG_WAREHOUSE_SUPERVISOR',
          name: 'Warehouse Supervisor',
          description: 'Multi-state godowns — GST profiles, approve & monitor transfers',
          permissions: [
            'manufacture.read',
            'manufacture.grn',
            'manufacture.warehouse.read',
            'manufacture.warehouse.manage',
            'manufacture.warehouse.transfer',
            'manufacture.warehouse.transfer.approve',
            'manufacture.warehouse.receive',
          ],
          approvalLevel: 'Transfer L1',
          demoLogin: { mobile: '9876543219', mpin: '3219' },
        },
        {
          code: 'MFG_QC_INSPECTOR',
          name: 'QC Inspector',
          description: 'Per-can QC, moisture/sugar/temp, QC stickers',
          permissions: ['manufacture.read', 'manufacture.qc'],
          approvalLevel: null,
          demoLogin: { mobile: '9876543214', mpin: '3214' },
        },
        {
          code: 'MFG_ACCOUNTANT',
          name: 'Accounts',
          description: 'Partner ledger, payments, receipts, GST reports — credit limits need owner',
          permissions: [
            'manufacture.read',
            'manufacture.manage',
            'manufacture.ledger',
            'manufacture.sales.read',
            'manufacture.sales.collect',
            'manufacture.sales.collect.approve',
            'manufacture.sales.invoice',
            'manufacture.expense.read',
            'manufacture.expense.manage',
            'manufacture.expense.approve',
            'manufacture.reports',
          ],
          approvalLevel: null,
          demoLogin: { mobile: '9876543215', mpin: '3215' },
        },
        {
          code: 'MFG_BRANCH_MANAGER',
          name: 'Branch Manager',
          description: 'Retail branch desk — sales, stock, team & branch settings (mobile MPIN)',
          permissions: [
            'manufacture.read',
            'manufacture.branch.sales',
            'manufacture.branch.stock_request',
            'manufacture.branch.manage',
            'manufacture.expense.manage',
            'manufacture.hrm.attendance.self',
            'manufacture.hrm.leave.self',
          ],
          approvalLevel: null,
          demoLogin: { mobile: '9876543299', mpin: '3299' },
        },
        {
          code: 'MFG_SALES_EXEC',
          name: 'Sales Executive',
          description: 'Create supply bills, retail & wholesale sales, collections',
          permissions: [
            'manufacture.read',
            'manufacture.sales.read',
            'manufacture.sales.create',
            'manufacture.sales.collect',
          ],
          approvalLevel: null,
          demoLogin: { mobile: '9876543216', mpin: '3216' },
        },
        {
          code: 'MFG_GATE_WATCHMAN',
          name: 'Gate Watchman',
          description: 'Scan QR on gate pass — approve vehicle exit only',
          permissions: ['manufacture.gate.read', 'manufacture.gate.scan'],
          approvalLevel: null,
          demoLogin: { mobile: '9876543217', mpin: '3217' },
        },
        {
          code: 'MFG_HR_MANAGER',
          name: 'HR Manager',
          description: 'Employees, wages, role & warehouse assignment',
          permissions: ['manufacture.read', 'manufacture.hrm.read', 'manufacture.hrm.manage'],
          approvalLevel: null,
          demoLogin: { mobile: '9876543218', mpin: '3218' },
        },
        {
          code: 'MFG_EMPLOYEE',
          name: 'Employee (self-service)',
          description: 'Attendance, leave — optional warehouse scope when assigned',
          permissions: [
            'manufacture.read',
            'manufacture.hrm.attendance.self',
            'manufacture.hrm.leave.self',
          ],
          approvalLevel: null,
          demoLogin: null,
        },
      ],
    };
  }
}
