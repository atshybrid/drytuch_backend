import { Injectable } from '@nestjs/common';
import { Prisma, ProductApprovalStatus } from '@gumasta/database';
import { PrismaService } from '../../../../common/prisma/prisma.service';

const productInclude = {
  brand: true,
  category: true,
  industry: { select: { id: true, code: true, name: true } },
  hsn: { include: { gstRate: true } },
  gstRate: true,
  aliases: true,
  variants: {
    where: { deletedAt: null },
    include: { baseUom: true, cartonUom: true },
  },
  images: { orderBy: { sortOrder: 'asc' as const } },
};

@Injectable()
export class GlobalProductRepository {
  constructor(private readonly prisma: PrismaService) {}

  private notDeleted = { deletedAt: null };

  createWithRelations(data: {
    product: Prisma.GlobalProductCreateInput;
    aliases?: Array<{ alias: string; normalizedAlias: string; language?: string; createdBy?: string }>;
    variants?: Array<{
      variantName: string;
      sku?: string;
      barcode?: string;
      baseUomId: string;
      netQuantity: number;
      weight?: number;
      dimensions?: Prisma.InputJsonValue;
      createdBy?: string;
    }>;
    images?: Array<{ imageUrl: string; sortOrder?: number; createdBy?: string }>;
  }) {
    return this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const product = await tx.globalProduct.create({ data: data.product });

      if (data.aliases?.length) {
        await tx.globalProductAlias.createMany({
          data: data.aliases.map((a) => ({
            globalProductId: product.id,
            alias: a.alias,
            normalizedAlias: a.normalizedAlias,
            language: a.language,
            createdBy: a.createdBy,
          })),
        });
      }

      if (data.variants?.length) {
        for (const v of data.variants) {
          await tx.globalProductVariant.create({
            data: {
              globalProductId: product.id,
              variantName: v.variantName,
              sku: v.sku,
              barcode: v.barcode,
              baseUomId: v.baseUomId,
              netQuantity: v.netQuantity,
              weight: v.weight,
              dimensions: v.dimensions,
              createdBy: v.createdBy,
            },
          });
        }
      }

      if (data.images?.length) {
        await tx.globalProductImage.createMany({
          data: data.images.map((img) => ({
            globalProductId: product.id,
            imageUrl: img.imageUrl,
            sortOrder: img.sortOrder ?? 0,
            createdBy: img.createdBy,
          })),
        });
      }

      return tx.globalProduct.findUnique({
        where: { id: product.id },
        include: productInclude,
      });
    });
  }

  findMany(
    skip: number,
    take: number,
    search?: string,
    approvalStatus?: ProductApprovalStatus,
    industryCode?: string,
  ) {
    return this.prisma.globalProduct.findMany({
      where: {
        ...this.notDeleted,
        ...(approvalStatus && { approvalStatus }),
        ...(industryCode ? { industry: { code: industryCode } } : {}),
        ...(search && {
          OR: [
            { name: { contains: search, mode: 'insensitive' } },
            { code: { contains: search, mode: 'insensitive' } },
          ],
        }),
      },
      include: productInclude,
      skip,
      take,
      orderBy: { name: 'asc' },
    });
  }

  count(search?: string, approvalStatus?: ProductApprovalStatus, industryCode?: string) {
    return this.prisma.globalProduct.count({
      where: {
        ...this.notDeleted,
        ...(approvalStatus && { approvalStatus }),
        ...(industryCode ? { industry: { code: industryCode } } : {}),
        ...(search && {
          OR: [
            { name: { contains: search, mode: 'insensitive' } },
            { code: { contains: search, mode: 'insensitive' } },
          ],
        }),
      },
    });
  }

  search(query: string, limit: number, approvalStatus?: ProductApprovalStatus, industryCode?: string) {
    const normalized = query.toLowerCase().trim();
    return this.prisma.globalProduct.findMany({
      where: {
        ...this.notDeleted,
        ...(approvalStatus ? { approvalStatus } : { approvalStatus: ProductApprovalStatus.APPROVED }),
        ...(industryCode ? { industry: { code: industryCode } } : {}),
        OR: [
          { name: { contains: query, mode: 'insensitive' } },
          { code: { contains: query, mode: 'insensitive' } },
          { slug: { contains: normalized, mode: 'insensitive' } },
          { aliases: { some: { normalizedAlias: { contains: normalized } } } },
          { brand: { name: { contains: query, mode: 'insensitive' } } },
          {
            variants: {
              some: {
                deletedAt: null,
                OR: [
                  { sku: { contains: query, mode: 'insensitive' } },
                  { barcode: { contains: query, mode: 'insensitive' } },
                  { variantName: { contains: query, mode: 'insensitive' } },
                ],
              },
            },
          },
        ],
      },
      include: productInclude,
      take: limit,
      orderBy: { name: 'asc' },
    });
  }

  findById(id: string) {
    return this.prisma.globalProduct.findFirst({
      where: { id, ...this.notDeleted },
      include: productInclude,
    });
  }

  findByCode(code: string) {
    return this.prisma.globalProduct.findFirst({
      where: { code, ...this.notDeleted },
    });
  }

  findBySlug(slug: string) {
    return this.prisma.globalProduct.findFirst({
      where: { slug, ...this.notDeleted },
    });
  }

  update(id: string, data: object, updatedBy?: string) {
    return this.prisma.globalProduct.update({
      where: { id },
      data: { ...data, updatedBy },
      include: productInclude,
    });
  }

  softDelete(id: string, updatedBy?: string) {
    return this.prisma.globalProduct.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false, updatedBy },
    });
  }

  approve(id: string, approvedBy: string) {
    return this.prisma.globalProduct.update({
      where: { id },
      data: {
        isApproved: true,
        approvalStatus: ProductApprovalStatus.APPROVED,
        approvedBy,
        approvedAt: new Date(),
        rejectedReason: null,
        updatedBy: approvedBy,
      },
      include: productInclude,
    });
  }

  reject(id: string, reason: string, rejectedBy: string) {
    return this.prisma.globalProduct.update({
      where: { id },
      data: {
        isApproved: false,
        approvalStatus: ProductApprovalStatus.REJECTED,
        rejectedReason: reason,
        approvedBy: null,
        approvedAt: null,
        updatedBy: rejectedBy,
      },
      include: productInclude,
    });
  }

  addAlias(
    globalProductId: string,
    alias: string,
    normalizedAlias: string,
    language?: string,
    createdBy?: string,
  ) {
    return this.prisma.globalProductAlias.create({
      data: { globalProductId, alias, normalizedAlias, language, createdBy },
    });
  }

  addVariant(data: {
    globalProductId: string;
    variantName: string;
    sku?: string;
    barcode?: string;
    cartonBarcode?: string;
    baseUomId: string;
    cartonUomId?: string;
    netQuantity: number;
    unitsPerCarton?: number;
    weight?: number;
    dimensions?: Prisma.InputJsonValue;
    createdBy?: string;
  }) {
    return this.prisma.globalProductVariant.create({
      data,
      include: { baseUom: true },
    });
  }

  addImage(globalProductId: string, imageUrl: string, sortOrder: number, createdBy?: string) {
    return this.prisma.globalProductImage.create({
      data: { globalProductId, imageUrl, sortOrder, createdBy },
    });
  }
}
