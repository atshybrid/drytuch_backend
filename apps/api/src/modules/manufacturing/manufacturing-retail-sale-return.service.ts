import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  EntityStatus,
  ManufactureRetailSaleReturnStatus,
  ManufactureSupplyBillStatus,
  Prisma,
} from '@gumasta/database';
import { PrismaService } from '../../common/prisma/prisma.service';
import { InventoryRepository } from '../inventory/repositories/inventory.repository';
import {
  ApproveRetailSaleRefundDto,
  CreateRetailSaleReturnDto,
  RejectRetailSaleReturnDto,
} from './dto/manufacturing.dto';
import { ManufacturingTreasuryService } from './manufacturing-treasury.service';
import { roundRetailMoney } from './mfg-retail-payment-breakdown.util';
import { resolveTransactionDateToday } from './manufacturing-date.util';

function round2(n: number) {
  return roundRetailMoney(n);
}

export type RetailSaleReturnApproverScope = 'branch-manager' | 'manufacturing-hq' | 'child-depot';

@Injectable()
export class ManufacturingRetailSaleReturnService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventory: InventoryRepository,
    private readonly treasury: ManufacturingTreasuryService,
  ) {}

  async listForBranch(
    tenantId: string,
    retailBranchId: string,
    status?: ManufactureRetailSaleReturnStatus,
  ) {
    const rows = await this.prisma.manufactureRetailSaleReturn.findMany({
      where: {
        tenantId,
        retailBranchId,
        ...(status ? { status } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: {
        lines: true,
        supplyBill: { select: { billNo: true, customerName: true, grandTotal: true } },
      },
    });
    return { returns: rows.map((r) => this.mapReturn(r)) };
  }

  /** Factory HQ desk — primary GST outlets only. Child outlets use trade child desk. */
  async listForManufacturingHq(
    tenantId: string,
    status?: ManufactureRetailSaleReturnStatus,
  ) {
    const branchIds = await this.retailBranchIdsForPrimaryLegalEntity(tenantId);
    if (!branchIds.length) return { returns: [] };
    return this.listForBranchScope(tenantId, branchIds, status);
  }

  /** Child company trade desk — non-primary legal entity outlets. */
  async listForChildDepot(
    tenantId: string,
    retailBranchIds: string[],
    status?: ManufactureRetailSaleReturnStatus,
  ) {
    if (!retailBranchIds.length) return { returns: [] };
    return this.listForBranchScope(tenantId, retailBranchIds, status);
  }

  private async listForBranchScope(
    tenantId: string,
    retailBranchIds: string[],
    status?: ManufactureRetailSaleReturnStatus,
  ) {
    const rows = await this.prisma.manufactureRetailSaleReturn.findMany({
      where: {
        tenantId,
        retailBranchId: { in: retailBranchIds },
        ...(status ? { status } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        lines: true,
        supplyBill: { select: { billNo: true, customerName: true, grandTotal: true } },
      },
    });
    const branchIds = [...new Set(rows.map((r) => r.retailBranchId))];
    const branches = branchIds.length
      ? await this.prisma.manufactureRetailBranch.findMany({
          where: { tenantId, id: { in: branchIds } },
          select: { id: true, code: true, name: true },
        })
      : [];
    const branchMap = new Map(branches.map((b) => [b.id, b]));
    return {
      returns: rows.map((r) => {
        const br = branchMap.get(r.retailBranchId);
        return {
          ...this.mapReturn(r),
          branchName: br?.name,
          branchCode: br?.code,
        };
      }),
    };
  }

  async getOne(tenantId: string, returnId: string) {
    const row = await this.prisma.manufactureRetailSaleReturn.findFirst({
      where: { id: returnId, tenantId },
      include: {
        lines: true,
        supplyBill: { include: { lines: true, payments: true } },
      },
    });
    if (!row) throw new NotFoundException('Sale return not found');
    return { return: this.mapReturn(row) };
  }

  async create(
    tenantId: string,
    supplyBillId: string,
    dto: CreateRetailSaleReturnDto,
    userId: string,
  ) {
    if (!dto.lines?.length) throw new BadRequestException('Add at least one return line');

    const bill = await this.prisma.manufactureSupplyBill.findFirst({
      where: { id: supplyBillId, tenantId },
      include: { lines: true },
    });
    if (!bill) throw new NotFoundException('Bill not found');
    if (!bill.retailBranchId || !bill.warehouseId) {
      throw new BadRequestException('Returns are only for retail branch bills with stock');
    }
    if (bill.status === ManufactureSupplyBillStatus.CANCELLED) {
      throw new BadRequestException('Cannot return a cancelled bill');
    }

    const returnedByLine = await this.sumReturnedQtyByLine(tenantId, supplyBillId);
    const lineMap = new Map(bill.lines.map((l) => [l.id, l]));

    const billLineGross = bill.lines.reduce((s, l) => s + Number(l.lineTotal), 0);
    const billGrand = Number(bill.grandTotal);
    const paidFactor =
      billLineGross > 0 ? round2(Math.min(1, Math.max(0, billGrand / billLineGross))) : 1;

    let refundSubtotal = 0;
    let refundTax = 0;
    const lineCreates: Array<{
      supplyBillLineId: string;
      tenantProductVariantId: string;
      productName: string;
      quantityReturned: number;
      refundAmount: number;
    }> = [];

    for (const row of dto.lines) {
      const bl = lineMap.get(row.supplyBillLineId);
      if (!bl) throw new BadRequestException('Invalid bill line');
      const sold = Number(bl.quantity);
      const already = returnedByLine.get(row.supplyBillLineId) ?? 0;
      const qty = round2(Number(row.quantityReturned));
      if (qty <= 0) throw new BadRequestException('Return quantity must be positive');
      if (already + qty > sold + 0.0001) {
        throw new BadRequestException(
          `Cannot return more than sold for ${bl.productName} (sold ${sold}, already returned ${already})`,
        );
      }
      const lineTotal = Number(bl.lineTotal);
      const ratio = sold > 0 ? qty / sold : 0;
      const lineRefund = round2(lineTotal * ratio * paidFactor);
      const lineTax = Number(bl.taxAmount);
      const taxPart = round2(lineTax * ratio * paidFactor);
      const subPart = round2(lineRefund - taxPart);
      refundSubtotal = round2(refundSubtotal + subPart);
      refundTax = round2(refundTax + taxPart);
      lineCreates.push({
        supplyBillLineId: bl.id,
        tenantProductVariantId: bl.tenantProductVariantId,
        productName: bl.productName,
        quantityReturned: qty,
        refundAmount: lineRefund,
      });
    }

    const refundTotal = round2(refundSubtotal + refundTax);
    const returnNo = await this.nextReturnNo(tenantId);

    const requestedMode = dto.requestedRefundMode?.trim().toUpperCase();
    const noteParts = [
      dto.notes?.trim(),
      requestedMode ? `Requested refund: ${requestedMode}` : '',
    ].filter(Boolean);

    const created = await this.prisma.manufactureRetailSaleReturn.create({
      data: {
        tenantId,
        returnNo,
        supplyBillId: bill.id,
        retailBranchId: bill.retailBranchId,
        warehouseId: bill.warehouseId,
        returnType: dto.returnType,
        status: ManufactureRetailSaleReturnStatus.PENDING_REFUND,
        refundSubtotal,
        refundTax,
        refundTotal,
        reason: dto.reason?.trim(),
        notes: noteParts.length ? noteParts.join(' · ') : null,
        createdBy: userId,
        lines: { create: lineCreates },
      },
      include: { lines: true, supplyBill: { select: { billNo: true, customerName: true } } },
    });

    return { return: this.mapReturn(created) };
  }

  async approveRefund(
    tenantId: string,
    returnId: string,
    dto: ApproveRetailSaleRefundDto,
    userId: string,
    approverScope: RetailSaleReturnApproverScope = 'branch-manager',
  ) {
    const row = await this.prisma.manufactureRetailSaleReturn.findFirst({
      where: { id: returnId, tenantId },
      include: { lines: true, supplyBill: true },
    });
    if (!row) throw new NotFoundException('Sale return not found');
    if (row.status !== ManufactureRetailSaleReturnStatus.PENDING_REFUND) {
      throw new BadRequestException('Return is not pending refund');
    }

    await this.assertSaleReturnApproverScope(tenantId, row.retailBranchId, approverScope);

    const entryDate = resolveTransactionDateToday();
    const bill = row.supplyBill;

    for (const line of row.lines) {
      await this.inventory.postAdjustment({
        tenantId,
        warehouseId: row.warehouseId,
        variantId: line.tenantProductVariantId,
        quantityDelta: Number(line.quantityReturned),
        entryDate,
        notes: `Sale return ${row.returnNo} · bill ${bill.billNo}`,
        createdBy: userId,
      });
    }

    await this.treasury.postSaleRefund(
      tenantId,
      {
        returnId: row.id,
        returnNo: row.returnNo,
        amount: Number(row.refundTotal),
        refundMode: dto.refundMode,
        refundRef: dto.refundRef,
        retailBranchId: row.retailBranchId,
        legalEntityId: bill.legalEntityId,
        businessUnitId: bill.businessUnitId,
        billNo: bill.billNo,
        customerName: bill.customerName,
      },
      userId,
    );

    const updated = await this.prisma.manufactureRetailSaleReturn.update({
      where: { id: row.id },
      data: {
        status: ManufactureRetailSaleReturnStatus.REFUNDED,
        refundMode: dto.refundMode,
        refundRef: dto.refundRef?.trim(),
        notes: dto.notes?.trim() ? [row.notes, dto.notes.trim()].filter(Boolean).join(' · ') : row.notes,
        refundedBy: userId,
        refundedAt: new Date(),
      },
      include: { lines: true, supplyBill: { select: { billNo: true, customerName: true } } },
    });

    return {
      return: this.mapReturn(updated),
      message: 'Refund approved — stock restored and cash book updated for this GST unit.',
    };
  }

  async reject(
    tenantId: string,
    returnId: string,
    dto: RejectRetailSaleReturnDto,
    userId: string,
    approverScope: RetailSaleReturnApproverScope = 'branch-manager',
  ) {
    const row = await this.prisma.manufactureRetailSaleReturn.findFirst({
      where: { id: returnId, tenantId },
    });
    if (!row) throw new NotFoundException('Sale return not found');
    if (row.status !== ManufactureRetailSaleReturnStatus.PENDING_REFUND) {
      throw new BadRequestException('Only pending returns can be rejected');
    }
    await this.assertSaleReturnApproverScope(tenantId, row.retailBranchId, approverScope);
    const updated = await this.prisma.manufactureRetailSaleReturn.update({
      where: { id: row.id },
      data: {
        status: ManufactureRetailSaleReturnStatus.REJECTED,
        rejectionReason: dto.rejectionReason.trim(),
        rejectedBy: userId,
        rejectedAt: new Date(),
      },
      include: { lines: true, supplyBill: { select: { billNo: true, customerName: true } } },
    });
    return { return: this.mapReturn(updated) };
  }

  private async assertSaleReturnApproverScope(
    tenantId: string,
    retailBranchId: string,
    approverScope: RetailSaleReturnApproverScope,
  ) {
    const isChild = await this.isChildTradingRetailBranch(tenantId, retailBranchId);
    if (approverScope === 'manufacturing-hq' && isChild) {
      throw new BadRequestException(
        'Child company outlet sale returns must be approved from Trade → Child company desk (not factory HQ).',
      );
    }
    if (approverScope === 'child-depot' && !isChild) {
      throw new BadRequestException(
        'Primary company outlet sale returns are approved by manufacturing admin or the branch manager on site.',
      );
    }
  }

  private async isChildTradingRetailBranch(tenantId: string, retailBranchId: string) {
    const legalEntityId = await this.legalEntityIdForRetailBranch(tenantId, retailBranchId);
    if (!legalEntityId) return false;
    const legalEntity = await this.prisma.legalEntity.findFirst({
      where: { id: legalEntityId, tenantId },
      select: { isPrimary: true },
    });
    return Boolean(legalEntity && !legalEntity.isPrimary);
  }

  private async legalEntityIdForRetailBranch(tenantId: string, retailBranchId: string) {
    const rb = await this.prisma.manufactureRetailBranch.findFirst({
      where: { tenantId, id: retailBranchId },
      select: { branchId: true, warehouseId: true },
    });
    if (!rb) return null;
    const [identity, warehouse] = await Promise.all([
      this.prisma.branch.findFirst({
        where: { tenantId, id: rb.branchId, deletedAt: null },
        select: { legalEntityId: true },
      }),
      rb.warehouseId
        ? this.prisma.warehouse.findFirst({
            where: { tenantId, id: rb.warehouseId, deletedAt: null },
            select: { legalEntityId: true },
          })
        : Promise.resolve(null),
    ]);
    return warehouse?.legalEntityId ?? identity?.legalEntityId ?? null;
  }

  private async retailBranchIdsForPrimaryLegalEntity(tenantId: string) {
    const primary = await this.prisma.legalEntity.findFirst({
      where: { tenantId, status: EntityStatus.ACTIVE, isPrimary: true },
      select: { id: true },
    });
    if (!primary) return [];
    const branches = await this.prisma.manufactureRetailBranch.findMany({
      where: { tenantId, status: 'ACTIVE' },
      select: { id: true },
    });
    const ids: string[] = [];
    for (const b of branches) {
      const le = await this.legalEntityIdForRetailBranch(tenantId, b.id);
      if (le === primary.id) ids.push(b.id);
    }
    return ids;
  }

  private async sumReturnedQtyByLine(tenantId: string, supplyBillId: string) {
    const prior = await this.prisma.manufactureRetailSaleReturnLine.findMany({
      where: {
        returnRecord: {
          tenantId,
          supplyBillId,
          status: { in: [ManufactureRetailSaleReturnStatus.PENDING_REFUND, ManufactureRetailSaleReturnStatus.REFUNDED] },
        },
      },
      select: { supplyBillLineId: true, quantityReturned: true },
    });
    const map = new Map<string, number>();
    for (const p of prior) {
      const k = p.supplyBillLineId;
      map.set(k, round2((map.get(k) ?? 0) + Number(p.quantityReturned)));
    }
    return map;
  }

  private parseRequestedRefundMode(notes?: string | null): string | null {
    if (!notes) return null;
    const m = /Requested refund:\s*(CASH|UPI|BANK)/i.exec(notes);
    return m ? m[1].toUpperCase() : null;
  }

  private async nextReturnNo(tenantId: string) {
    const year = new Date().getFullYear();
    const prefix = `SR-${year}-`;
    const last = await this.prisma.manufactureRetailSaleReturn.findFirst({
      where: { tenantId, returnNo: { startsWith: prefix } },
      orderBy: { returnNo: 'desc' },
      select: { returnNo: true },
    });
    let seq = 1;
    if (last?.returnNo) {
      const tail = last.returnNo.slice(prefix.length);
      const n = parseInt(tail, 10);
      if (Number.isFinite(n)) seq = n + 1;
    }
    return `${prefix}${String(seq).padStart(4, '0')}`;
  }

  private mapReturn(row: {
    id: string;
    returnNo: string;
    supplyBillId: string;
    retailBranchId: string;
    returnType: string;
    status: string;
    refundSubtotal: Prisma.Decimal;
    refundTax: Prisma.Decimal;
    refundTotal: Prisma.Decimal;
    reason?: string | null;
    notes?: string | null;
    refundMode?: string | null;
    refundRef?: string | null;
    rejectionReason?: string | null;
    createdAt: Date;
    refundedAt?: Date | null;
    rejectedAt?: Date | null;
    lines?: Array<{
      id: string;
      supplyBillLineId: string;
      tenantProductVariantId: string;
      productName: string;
      quantityReturned: Prisma.Decimal;
      refundAmount: Prisma.Decimal;
    }>;
    supplyBill?: { billNo: string; customerName?: string | null; grandTotal?: Prisma.Decimal };
  }) {
    const requestedRefundMode = this.parseRequestedRefundMode(row.notes);
    return {
      id: row.id,
      returnNo: row.returnNo,
      supplyBillId: row.supplyBillId,
      retailBranchId: row.retailBranchId,
      returnType: row.returnType,
      status: row.status,
      refundSubtotal: Number(row.refundSubtotal),
      refundTax: Number(row.refundTax),
      refundTotal: Number(row.refundTotal),
      reason: row.reason,
      notes: row.notes,
      refundMode: row.refundMode,
      requestedRefundMode,
      refundRef: row.refundRef,
      rejectionReason: row.rejectionReason,
      createdAt: row.createdAt.toISOString(),
      refundedAt: row.refundedAt?.toISOString() ?? null,
      rejectedAt: row.rejectedAt?.toISOString() ?? null,
      billNo: row.supplyBill?.billNo,
      customerName: row.supplyBill?.customerName,
      billGrandTotal: row.supplyBill?.grandTotal != null ? Number(row.supplyBill.grandTotal) : undefined,
      lines: (row.lines ?? []).map((l) => ({
        id: l.id,
        supplyBillLineId: l.supplyBillLineId,
        tenantProductVariantId: l.tenantProductVariantId,
        productName: l.productName,
        quantityReturned: Number(l.quantityReturned),
        refundAmount: Number(l.refundAmount),
      })),
    };
  }
}
