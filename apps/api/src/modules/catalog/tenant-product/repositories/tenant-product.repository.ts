import { Injectable } from '@nestjs/common';
import { Prisma } from '@gumasta/database';
import { PrismaService } from '../../../../common/prisma/prisma.service';

const productInclude = {
  brand: { select: { id: true, code: true, name: true } },
  category: { select: { id: true, code: true, name: true } },
  gstRate: { select: { id: true, code: true, percentage: true } },
  hsn: { select: { id: true, code: true, description: true } },
  globalProduct: { select: { id: true, code: true, name: true } },
  variants: {
    where: { deletedAt: null },
    include: {
      baseUom: { select: { id: true, code: true, name: true, symbol: true } },
      cartonUom: { select: { id: true, code: true, name: true, symbol: true } },
      globalVariant: { select: { id: true, variantName: true, sku: true } },
    },
    orderBy: { variantName: 'asc' as const },
  },
} satisfies Prisma.TenantProductInclude;

type VariantCreateInput = Omit<
  Prisma.TenantProductVariantUncheckedCreateWithoutTenantProductInput,
  'tenantId'
>;

@Injectable()
export class TenantProductRepository {
  constructor(private readonly prisma: PrismaService) {}

  findByCode(tenantId: string, code: string) {
    return this.prisma.tenantProduct.findFirst({
      where: { tenantId, code: code.toUpperCase(), deletedAt: null },
    });
  }

  findById(tenantId: string, id: string) {
    return this.prisma.tenantProduct.findFirst({
      where: { id, tenantId, deletedAt: null },
      include: productInclude,
    });
  }

  findMany(tenantId: string, skip: number, limit: number, search?: string, barcode?: string) {
    const where: Prisma.TenantProductWhereInput = { tenantId, deletedAt: null };

    if (barcode) {
      where.variants = {
        some: {
          deletedAt: null,
          OR: [{ barcode }, { cartonBarcode: barcode }],
        },
      };
    } else if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { code: { contains: search, mode: 'insensitive' } },
        { searchAliases: { has: search } },
        {
          attributes: {
            path: ['technicalName'],
            string_contains: search,
          },
        },
        {
          attributes: {
            path: ['chemicalComposition'],
            string_contains: search,
          },
        },
        {
          variants: {
            some: {
              deletedAt: null,
              OR: [
                { sku: { contains: search, mode: 'insensitive' } },
                { barcode: { contains: search, mode: 'insensitive' } },
                { cartonBarcode: { contains: search, mode: 'insensitive' } },
                { variantName: { contains: search, mode: 'insensitive' } },
              ],
            },
          },
        },
      ];
    }

    return this.prisma.tenantProduct.findMany({
      where,
      include: productInclude,
      skip,
      take: limit,
      orderBy: { name: 'asc' },
    });
  }

  count(tenantId: string, search?: string, barcode?: string) {
    const where: Prisma.TenantProductWhereInput = { tenantId, deletedAt: null };

    if (barcode) {
      where.variants = {
        some: {
          deletedAt: null,
          OR: [{ barcode }, { cartonBarcode: barcode }],
        },
      };
    } else if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { code: { contains: search, mode: 'insensitive' } },
        { searchAliases: { has: search } },
        {
          attributes: {
            path: ['technicalName'],
            string_contains: search,
          },
        },
        {
          attributes: {
            path: ['chemicalComposition'],
            string_contains: search,
          },
        },
        {
          variants: {
            some: {
              deletedAt: null,
              OR: [
                { sku: { contains: search, mode: 'insensitive' } },
                { barcode: { contains: search, mode: 'insensitive' } },
                { cartonBarcode: { contains: search, mode: 'insensitive' } },
                { variantName: { contains: search, mode: 'insensitive' } },
              ],
            },
          },
        },
      ];
    }

    return this.prisma.tenantProduct.count({ where });
  }

  createWithVariants(
    tenantId: string,
    product: Omit<Prisma.TenantProductUncheckedCreateInput, 'tenantId' | 'variants'>,
    variants: VariantCreateInput[],
  ) {
    return this.prisma.tenantProduct.create({
      data: {
        ...product,
        tenantId,
        variants: variants.length ? { create: variants.map((v) => ({ ...v, tenantId })) } : undefined,
      },
      include: productInclude,
    });
  }

  update(_tenantId: string, id: string, data: Prisma.TenantProductUpdateInput) {
    return this.prisma.tenantProduct.update({
      where: { id },
      data,
      include: productInclude,
    });
  }

  softDelete(_tenantId: string, id: string, updatedBy?: string) {
    return this.prisma.tenantProduct.update({
      where: { id },
      data: { deletedAt: new Date(), updatedBy, isActive: false },
    });
  }

  addVariant(
    tenantId: string,
    tenantProductId: string,
    data: VariantCreateInput,
  ) {
    return this.prisma.tenantProductVariant.create({
      data: { ...data, tenantId, tenantProductId },
      include: {
        baseUom: { select: { id: true, code: true, name: true, symbol: true } },
        cartonUom: { select: { id: true, code: true, name: true, symbol: true } },
      },
    });
  }

  findVariantByBarcode(tenantId: string, barcode: string) {
    return this.prisma.tenantProductVariant.findFirst({
      where: {
        tenantId,
        deletedAt: null,
        OR: [{ barcode }, { cartonBarcode: barcode }],
      },
      include: {
        tenantProduct: { select: { id: true, code: true, name: true } },
        baseUom: { select: { id: true, code: true, symbol: true } },
        cartonUom: { select: { id: true, code: true, symbol: true } },
      },
    });
  }

  findVariantById(tenantId: string, productId: string, variantId: string) {
    return this.prisma.tenantProductVariant.findFirst({
      where: {
        id: variantId,
        tenantId,
        tenantProductId: productId,
        deletedAt: null,
      },
      include: {
        baseUom: { select: { id: true, code: true, name: true, symbol: true } },
        cartonUom: { select: { id: true, code: true, name: true, symbol: true } },
      },
    });
  }

  updateVariant(
    _tenantId: string,
    _productId: string,
    variantId: string,
    data: Prisma.TenantProductVariantUpdateInput,
  ) {
    return this.prisma.tenantProductVariant.update({
      where: { id: variantId },
      data,
      include: {
        baseUom: { select: { id: true, code: true, name: true, symbol: true } },
        cartonUom: { select: { id: true, code: true, name: true, symbol: true } },
      },
    });
  }

  findGlobalProduct(id: string) {
    return this.prisma.globalProduct.findFirst({
      where: { id, deletedAt: null, isApproved: true, approvalStatus: 'APPROVED' },
      include: {
        variants: { where: { deletedAt: null, isActive: true } },
      },
    });
  }

  findExistingImport(tenantId: string, globalProductId: string) {
    return this.prisma.tenantProduct.findFirst({
      where: { tenantId, globalProductId, deletedAt: null },
    });
  }

  findBillingVariants(tenantId: string, since?: Date) {
    const baseWhere: Prisma.TenantProductVariantWhereInput = {
      tenantId,
      deletedAt: null,
      isActive: true,
      tenantProduct: { deletedAt: null, isActive: true },
    };

    if (since) {
      baseWhere.OR = [
        { updatedAt: { gt: since } },
        { tenantProduct: { updatedAt: { gt: since } } },
      ];
    }

    return this.prisma.tenantProductVariant.findMany({
      where: baseWhere,
      include: {
        baseUom: { select: { code: true, symbol: true } },
        tenantProduct: { select: { id: true, name: true, searchAliases: true } },
      },
      orderBy: { updatedAt: 'asc' },
    });
  }

  billingIndexMeta(tenantId: string) {
    return this.prisma.tenantProductVariant.aggregate({
      where: {
        tenantId,
        deletedAt: null,
        isActive: true,
        tenantProduct: { deletedAt: null, isActive: true },
      },
      _max: { updatedAt: true },
      _count: true,
    });
  }

  updateSearchAliases(tenantId: string, productId: string, searchAliases: string[], updatedBy?: string) {
    return this.prisma.tenantProduct.updateMany({
      where: { id: productId, tenantId, deletedAt: null },
      data: { searchAliases, updatedBy },
    });
  }
}
