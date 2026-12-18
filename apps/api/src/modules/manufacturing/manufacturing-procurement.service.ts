import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AuditAction,
  ManufactureGrnStatus,
  ManufactureLotStatus,
  ManufacturePoCategory,
  ManufacturePoStatus,
  ManufactureQcDecision,
  ManufactureSourceType,
  PartnerRole,
} from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditService } from '../../common/audit/audit.service';
import { InventoryRepository } from '../inventory/repositories/inventory.repository';
import {
  CreateGrnDto,
  CreatePurchaseOrderDto,
  QcDecisionDto,
} from './dto/manufacturing.dto';

@Injectable()
export class ManufacturingProcurementService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventory: InventoryRepository,
    private readonly audit: AuditService,
  ) {}

  async listPurchaseOrders(tenantId: string, limit = 50) {
    const orders = await this.prisma.manufacturePurchaseOrder.findMany({
      where: {
        tenantId,
        // Child-company IC-POs are fulfilled via plant dispatch / internal sales — not farmer GRN receive.
        poCategory: { not: ManufacturePoCategory.INTER_COMPANY },
      },
      include: { lines: { orderBy: { sortOrder: 'asc' } } },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    return {
      purchaseOrders: orders.map((o) => ({
        ...o,
        lines: o.lines.map((l) => ({
          ...l,
          quantityOrdered: Number(l.quantityOrdered),
          quantityReceived: Number(l.quantityReceived),
          rate: Number(l.rate),
        })),
      })),
    };
  }

  private async nextDocNo(tenantId: string, prefix: string, table: 'po' | 'grn' | 'lot') {
    const d = new Date();
    const ym = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
    let count = 0;
    if (table === 'po') {
      count = await this.prisma.manufacturePurchaseOrder.count({ where: { tenantId } });
    } else if (table === 'grn') {
      count = await this.prisma.manufactureGrn.count({ where: { tenantId } });
    } else {
      count = await this.prisma.manufactureRawLot.count({ where: { tenantId } });
    }
    return `${prefix}-${ym}-${String(count + 1).padStart(4, '0')}`;
  }

  async createPurchaseOrder(tenantId: string, dto: CreatePurchaseOrderDto, userId?: string) {
    const warehouse = await this.inventory.findWarehouse(tenantId, dto.warehouseId);
    if (!warehouse) throw new NotFoundException('Warehouse not found');

    let supplierName = dto.supplierName?.trim() ?? null;
    if (dto.supplierId) {
      const supplier = await this.prisma.businessPartner.findFirst({
        where: { id: dto.supplierId, tenantId, deletedAt: null },
      });
      if (!supplier) throw new NotFoundException('Supplier not found');
      supplierName = supplier.displayName;
    }

    const po = await this.prisma.manufacturePurchaseOrder.create({
      data: {
        tenantId,
        poNo: await this.nextDocNo(tenantId, 'PO', 'po'),
        supplierId: dto.supplierId ?? null,
        supplierName,
        warehouseId: dto.warehouseId,
        orderDate: new Date(dto.orderDate),
        notes: dto.notes?.trim() || null,
        createdBy: userId,
        lines: {
          create: dto.lines.map((l, i) => ({
            tenantProductVariantId: l.tenantProductVariantId,
            productName: l.productName.trim(),
            quantityOrdered: l.quantity,
            rate: l.rate,
            uom: l.uom,
            sortOrder: i,
          })),
        },
      },
      include: { lines: true },
    });

    await this.audit.log({
      tenantId,
      userId,
      action: AuditAction.CREATE,
      entityType: 'manufacture_purchase_order',
      entityId: po.id,
      newValues: { poNo: po.poNo },
    });

    return { purchaseOrder: po };
  }

  async approvePurchaseOrder(tenantId: string, id: string, userId?: string) {
    const po = await this.prisma.manufacturePurchaseOrder.findFirst({ where: { id, tenantId } });
    if (!po) throw new NotFoundException('Purchase order not found');
    if (po.status !== ManufacturePoStatus.DRAFT) {
      throw new BadRequestException('Only DRAFT PO can be approved');
    }
    const updated = await this.prisma.manufacturePurchaseOrder.update({
      where: { id },
      data: { status: ManufacturePoStatus.APPROVED },
    });
    await this.audit.log({
      tenantId,
      userId,
      action: AuditAction.UPDATE,
      entityType: 'manufacture_purchase_order',
      entityId: id,
      newValues: { status: 'APPROVED' },
    });
    return { purchaseOrder: updated };
  }

  async listGrns(tenantId: string, limit = 50) {
    const grns = await this.prisma.manufactureGrn.findMany({
      where: { tenantId },
      include: {
        lines: { orderBy: { sortOrder: 'asc' } },
        purchaseOrder: { select: { poNo: true, poCategory: true } },
        honeyCans: {
          select: {
            id: true,
            canNo: true,
            barcode: true,
            honeyTypeName: true,
            netWeightKg: true,
            lineAmount: true,
            ratePerKg: true,
            status: true,
            qcAt: true,
            grossWeightKg: true,
            tareWeightKg: true,
          },
          orderBy: { canNo: 'asc' },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    return {
      grns: grns.map((g) => {
        const lineTotal = g.lines.reduce(
          (s, l) => s + Number(l.netWeight) * Number(l.rate),
          0,
        );
        const canTotal = g.honeyCans.reduce((s, c) => s + Number(c.lineAmount), 0);
        const canKg = g.honeyCans.reduce((s, c) => s + Number(c.netWeightKg), 0);
        return {
          ...g,
          receivedDate: g.receivedDate.toISOString().slice(0, 10),
          totalAmount: g.isHoneyReceive ? canTotal : lineTotal,
          totalKg: g.isHoneyReceive ? canKg : g.lines.reduce((s, l) => s + Number(l.netWeight), 0),
          canCount: g.honeyCans.length,
          lineCount: g.lines.length,
          poNo: g.purchaseOrder?.poNo ?? null,
          poCategory: g.purchaseOrder?.poCategory ?? null,
          honeyCans: g.honeyCans.map((c) => ({
            ...c,
            netWeightKg: Number(c.netWeightKg),
            lineAmount: Number(c.lineAmount),
            ratePerKg: c.ratePerKg ? Number(c.ratePerKg) : null,
            grossWeightKg: c.grossWeightKg ? Number(c.grossWeightKg) : null,
            tareWeightKg: c.tareWeightKg ? Number(c.tareWeightKg) : null,
            qcAt: c.qcAt?.toISOString() ?? null,
          })),
          lines: g.lines.map((l) => ({
            ...l,
            declaredQty: Number(l.declaredQty),
            netWeight: Number(l.netWeight),
            acceptedQty: Number(l.acceptedQty),
            rate: Number(l.rate),
          })),
        };
      }),
    };
  }

  async createGrn(tenantId: string, dto: CreateGrnDto, userId?: string) {
    const warehouse = await this.inventory.findWarehouse(tenantId, dto.warehouseId);
    if (!warehouse) throw new NotFoundException('Warehouse not found');

    if (dto.purchaseOrderId) {
      const po = await this.prisma.manufacturePurchaseOrder.findFirst({
        where: { id: dto.purchaseOrderId, tenantId },
      });
      if (!po) throw new NotFoundException('Purchase order not found');
      if (po.status === ManufacturePoStatus.CANCELLED) {
        throw new BadRequestException('PO is cancelled');
      }
    }

    const grn = await this.prisma.manufactureGrn.create({
      data: {
        tenantId,
        grnNo: await this.nextDocNo(tenantId, 'GRN', 'grn'),
        purchaseOrderId: dto.purchaseOrderId ?? null,
        supplierId: dto.supplierId ?? null,
        supplierName: dto.supplierName?.trim() ?? null,
        warehouseId: dto.warehouseId,
        receivedDate: new Date(dto.receivedDate),
        sourceType: dto.sourceType ?? ManufactureSourceType.EXTERNAL_SUPPLIER,
        notes: dto.notes?.trim() || null,
        createdBy: userId,
        lines: {
          create: dto.lines.map((l, i) => {
            const net = l.netWeight ?? l.declaredQty ?? l.acceptedQty;
            return {
              tenantProductVariantId: l.tenantProductVariantId,
              productName: l.productName.trim(),
              declaredQty: l.declaredQty ?? net,
              grossWeight: l.grossWeight,
              tareWeight: l.tareWeight,
              netWeight: net,
              acceptedQty: l.acceptedQty ?? net,
              rejectedQty: l.rejectedQty ?? 0,
              rate: l.rate,
              supplierLotNo: l.supplierLotNo?.trim() || null,
              sortOrder: i,
            };
          }),
        },
      },
      include: { lines: true },
    });

    return { grn };
  }

  async postGrn(tenantId: string, grnId: string, userId?: string) {
    const grn = await this.prisma.manufactureGrn.findFirst({
      where: { id: grnId, tenantId },
      include: { lines: true },
    });
    if (!grn) throw new NotFoundException('GRN not found');
    if (grn.status !== ManufactureGrnStatus.DRAFT) {
      throw new BadRequestException('GRN already posted');
    }

    const lots: string[] = [];

    for (const line of grn.lines) {
      if (Number(line.acceptedQty) <= 0) continue;

      const variant = await this.prisma.tenantProductVariant.findFirst({
        where: { id: line.tenantProductVariantId, tenantId, deletedAt: null },
        include: { tenantProduct: { select: { id: true } } },
      });
      if (!variant) throw new BadRequestException(`Variant ${line.tenantProductVariantId} not found`);

      const lotNo = await this.nextDocNo(tenantId, 'RL', 'lot');
      const lot = await this.prisma.manufactureRawLot.create({
        data: {
          tenantId,
          lotNo,
          sourceType: grn.sourceType,
          grnId: grn.id,
          supplierId: grn.supplierId,
          productId: variant.tenantProduct.id,
          variantId: variant.id,
          warehouseId: grn.warehouseId,
          supplierLotNo: line.supplierLotNo,
          quantityReceived: line.acceptedQty,
          quantityRemaining: line.acceptedQty,
          unitCost: line.rate,
          status: ManufactureLotStatus.QUARANTINE,
          createdBy: userId,
        },
      });
      lots.push(lot.id);
    }

    const updated = await this.prisma.manufactureGrn.update({
      where: { id: grnId },
      data: { status: ManufactureGrnStatus.QC_PENDING },
    });

    await this.audit.log({
      tenantId,
      userId,
      action: AuditAction.UPDATE,
      entityType: 'manufacture_grn',
      entityId: grnId,
      newValues: { status: 'QC_PENDING', rawLotIds: lots },
    });

    return { grn: updated, rawLotIds: lots };
  }

  async qcDecision(tenantId: string, dto: QcDecisionDto, userId?: string) {
    const entityType = dto.entityType.toUpperCase();
    if (entityType === 'RAW_LOT') {
      return this.qcRawLot(tenantId, dto.entityId, dto.decision, dto.notes, userId);
    }
    if (entityType === 'GRN') {
      return this.qcGrn(tenantId, dto.entityId, dto.decision, dto.notes, userId);
    }
    throw new BadRequestException('entityType must be RAW_LOT or GRN');
  }

  private async qcRawLot(
    tenantId: string,
    lotId: string,
    decision: ManufactureQcDecision,
    notes?: string,
    userId?: string,
  ) {
    const lot = await this.prisma.manufactureRawLot.findFirst({ where: { id: lotId, tenantId } });
    if (!lot) throw new NotFoundException('Raw lot not found');
    if (lot.status !== ManufactureLotStatus.QUARANTINE && lot.status !== ManufactureLotStatus.HOLD) {
      throw new BadRequestException('Lot not in quarantine/hold');
    }

    await this.prisma.manufactureQcRecord.create({
      data: {
        tenantId,
        entityType: 'RAW_LOT',
        entityId: lotId,
        decision,
        notes: notes?.trim() || null,
        recordedBy: userId,
      },
    });

    if (decision === ManufactureQcDecision.PASS || decision === ManufactureQcDecision.CONDITIONAL) {
      await this.inventory.postPurchaseIn({
        tenantId,
        warehouseId: lot.warehouseId,
        variantId: lot.variantId,
        quantityIn: Number(lot.quantityReceived),
        entryDate: new Date(),
        unitCost: lot.unitCost ? Number(lot.unitCost) : undefined,
        rawLotId: lot.id,
        notes: `QC pass lot ${lot.lotNo}`,
        createdBy: userId,
      });

      const updated = await this.prisma.manufactureRawLot.update({
        where: { id: lotId },
        data: { status: ManufactureLotStatus.AVAILABLE, qcPassedAt: new Date() },
      });

      await this.audit.log({
        tenantId,
        userId,
        action: AuditAction.UPDATE,
        entityType: 'manufacture_raw_lot',
        entityId: lotId,
        newValues: { status: 'AVAILABLE', decision },
      });

      return { lot: updated };
    }

    const rejectStatus =
      decision === ManufactureQcDecision.FAIL
        ? ManufactureLotStatus.REJECTED
        : ManufactureLotStatus.HOLD;

    const updated = await this.prisma.manufactureRawLot.update({
      where: { id: lotId },
      data: { status: rejectStatus, quantityRemaining: 0 },
    });

    return { lot: updated };
  }

  private async qcGrn(
    tenantId: string,
    grnId: string,
    decision: ManufactureQcDecision,
    notes?: string,
    userId?: string,
  ) {
    const lots = await this.prisma.manufactureRawLot.findMany({
      where: { tenantId, grnId, status: ManufactureLotStatus.QUARANTINE },
    });

    const results = [];
    for (const lot of lots) {
      const res = await this.qcRawLot(tenantId, lot.id, decision, notes, userId);
      results.push(res.lot);
    }

    const grnStatus =
      decision === ManufactureQcDecision.PASS || decision === ManufactureQcDecision.CONDITIONAL
        ? ManufactureGrnStatus.ACCEPTED
        : decision === ManufactureQcDecision.FAIL
          ? ManufactureGrnStatus.REJECTED
          : ManufactureGrnStatus.HOLD;

    await this.prisma.manufactureGrn.update({
      where: { id: grnId },
      data: { status: grnStatus },
    });

    return { lots: results, grnStatus };
  }

  async listRawLots(tenantId: string, status?: ManufactureLotStatus) {
    const lots = await this.prisma.manufactureRawLot.findMany({
      where: { tenantId, ...(status ? { status } : {}) },
      orderBy: { receivedAt: 'desc' },
      take: 200,
    });

    const productIds = [...new Set(lots.map((l) => l.productId))];
    const products = await this.prisma.tenantProduct.findMany({
      where: { id: { in: productIds } },
      select: { id: true, code: true, name: true },
    });
    const productMap = new Map(products.map((p) => [p.id, p]));

    return {
      lots: lots.map((l) => ({
        ...l,
        quantityReceived: Number(l.quantityReceived),
        quantityRemaining: Number(l.quantityRemaining),
        unitCost: l.unitCost ? Number(l.unitCost) : null,
        product: productMap.get(l.productId),
      })),
    };
  }

  async listVendors(tenantId: string) {
    const partners = await this.prisma.businessPartner.findMany({
      where: {
        tenantId,
        deletedAt: null,
        roles: { some: { role: { in: [PartnerRole.VENDOR, PartnerRole.CUSTOMER_VENDOR] } } },
      },
      select: { id: true, displayName: true, gstin: true, mobile: true },
      orderBy: { displayName: 'asc' },
      take: 200,
    });
    return { vendors: partners };
  }
}
