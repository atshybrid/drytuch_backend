import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { TenantContext, BusinessAiContext } from '@gumasta/types';

@Injectable()
export class AiContextService {
  constructor(private readonly prisma: PrismaService) {}

  async buildBusinessContext(ctx: TenantContext): Promise<BusinessAiContext> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const [
      totalProducts,
      stockBalances,
      customers,
      vendors,
      partnersWithDues,
      todayLedger,
      branches,
      warehouses,
      recentMovements,
    ] = await Promise.all([
      this.prisma.tenantProduct.count({
        where: { tenantId: ctx.tenantId, deletedAt: null },
      }),
      this.prisma.stockBalance.findMany({
        where: { tenantId: ctx.tenantId },
        include: {
          tenantProductVariant: {
            include: { tenantProduct: { select: { name: true } } },
          },
        },
        take: 500,
      }),
      this.prisma.businessPartner.count({
        where: {
          tenantId: ctx.tenantId,
          deletedAt: null,
          roles: { some: { role: 'CUSTOMER' } },
        },
      }),
      this.prisma.businessPartner.count({
        where: {
          tenantId: ctx.tenantId,
          deletedAt: null,
          roles: { some: { role: 'VENDOR' } },
        },
      }),
      this.prisma.businessPartner.findMany({
        where: {
          tenantId: ctx.tenantId,
          deletedAt: null,
          currentOutstanding: { gt: 0 },
        },
        select: {
          id: true,
          displayName: true,
          currentOutstanding: true,
          creditLimit: true,
        },
        orderBy: { currentOutstanding: 'desc' },
        take: 20,
      }),
      this.prisma.stockLedgerEntry.count({
        where: {
          tenantId: ctx.tenantId,
          entryDate: { gte: today, lt: tomorrow },
        },
      }),
      this.prisma.branch.count({
        where: { tenantId: ctx.tenantId, deletedAt: null },
      }),
      this.prisma.warehouse.count({
        where: { tenantId: ctx.tenantId, deletedAt: null },
      }),
      this.prisma.stockLedgerEntry.findMany({
        where: { tenantId: ctx.tenantId },
        include: {
          tenantProductVariant: {
            include: { tenantProduct: { select: { name: true } } },
          },
        },
        orderBy: [{ entryDate: 'desc' }, { createdAt: 'desc' }],
        take: 10,
      }),
    ]);

    const totalStockQty = stockBalances.reduce(
      (sum, row) => sum + Number(row.quantityOnHand),
      0,
    );

    const totalOutstanding = partnersWithDues.reduce(
      (sum, p) => sum + Number(p.currentOutstanding),
      0,
    );

    const overCreditCount = partnersWithDues.filter(
      (p) => Number(p.currentOutstanding) > Number(p.creditLimit) && Number(p.creditLimit) > 0,
    ).length;

    const lowStock = stockBalances
      .filter((row) => Number(row.quantityOnHand) > 0 && Number(row.quantityOnHand) <= 10)
      .slice(0, 15)
      .map((row) => ({
        productName: row.tenantProductVariant.tenantProduct.name,
        variantName: row.tenantProductVariant.variantName,
        warehouseId: row.warehouseId,
        quantityOnHand: Number(row.quantityOnHand),
      }));

    return {
      tenantId: ctx.tenantId,
      asOf: new Date().toISOString(),
      summary: {
        totalProducts,
        totalStockLines: stockBalances.length,
        totalStockQty,
        totalCustomers: customers,
        totalVendors: vendors,
        partnersWithDues: partnersWithDues.length,
        totalOutstanding,
        overCreditCount,
        todayLedgerEntries: todayLedger,
        branchCount: branches,
        warehouseCount: warehouses,
      },
      dues: partnersWithDues.map((p) => ({
        partnerId: p.id,
        name: p.displayName,
        outstanding: Number(p.currentOutstanding),
        creditLimit: Number(p.creditLimit),
        isOverCredit:
          Number(p.creditLimit) > 0 && Number(p.currentOutstanding) > Number(p.creditLimit),
      })),
      lowStock,
      recentMovements: recentMovements.map((row) => ({
        entryType: row.entryType,
        productName: row.tenantProductVariant.tenantProduct.name,
        variantName: row.tenantProductVariant.variantName,
        quantityIn: Number(row.quantityIn),
        quantityOut: Number(row.quantityOut),
        entryDate: row.entryDate.toISOString().slice(0, 10),
      })),
    };
  }

  async getCatalogHints(tenantId: string) {
    const products = await this.prisma.tenantProduct.findMany({
      where: { tenantId, deletedAt: null, isActive: true },
      select: {
        name: true,
        code: true,
        searchAliases: true,
        brand: { select: { name: true } },
        variants: {
          where: { deletedAt: null, isActive: true },
          select: {
            id: true,
            variantName: true,
            barcode: true,
            mrp: true,
            sellingPrice: true,
          },
        },
      },
      take: 100,
      orderBy: { name: 'asc' },
    });

    const tenantHints = products.flatMap((p) =>
      p.variants.map((v) => ({
        variantId: v.id,
        productName: p.name,
        productCode: p.code,
        brandName: p.brand?.name ?? null,
        variantName: v.variantName,
        barcode: v.barcode,
        aliases: p.searchAliases ?? [],
        mrp: v.mrp ? Number(v.mrp) : null,
        sellingPrice: v.sellingPrice ? Number(v.sellingPrice) : null,
      })),
    );

    if (tenantHints.length) return tenantHints;

    const tenant = await this.prisma.tenant.findFirst({
      where: { id: tenantId, deletedAt: null },
      select: { industryId: true },
    });
    if (!tenant) return [];

    const globalProducts = await this.prisma.globalProduct.findMany({
      where: {
        industryId: tenant.industryId,
        deletedAt: null,
        isApproved: true,
        approvalStatus: 'APPROVED',
        isActive: true,
      },
      select: {
        name: true,
        code: true,
        searchKeywords: true,
        aliases: { select: { alias: true }, take: 5 },
        variants: {
          where: { deletedAt: null, isActive: true },
          select: {
            id: true,
            variantName: true,
            barcode: true,
          },
          take: 5,
        },
      },
      take: 50,
      orderBy: { name: 'asc' },
    });

    return globalProducts.flatMap((p) =>
      p.variants.map((v) => ({
        variantId: v.id,
        productName: p.name,
        productCode: p.code,
        variantName: v.variantName,
        barcode: v.barcode,
        aliases: [
          ...(Array.isArray(p.searchKeywords) ? (p.searchKeywords as string[]) : []),
          ...p.aliases.map((a) => a.alias),
        ],
        mrp: null,
        sellingPrice: null,
        source: 'global' as const,
      })),
    );
  }
}
