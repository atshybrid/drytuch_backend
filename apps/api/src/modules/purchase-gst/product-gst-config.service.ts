import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { GstTaxability, Prisma } from '@gumasta/database';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  CreateProductGstClassificationDto,
  UpdateProductGstClassificationDto,
} from './dto/purchase-gst.dto';
import {
  fallbackFromCatalog,
  mapClassificationRow,
} from './engines/gst-product-classification.engine';
import type { ProductGstSnapshot } from './engines/gst-types';

@Injectable()
export class ProductGstConfigService {
  constructor(private readonly prisma: PrismaService) {}

  async listClassifications(tenantId: string, variantId?: string, productId?: string) {
    const where: Prisma.ProductGstClassificationWhereInput = { tenantId, isActive: true };
    if (variantId) where.tenantProductVariantId = variantId;
    if (productId) where.tenantProductId = productId;
    const rows = await this.prisma.productGstClassification.findMany({
      where,
      include: { taxRule: { select: { id: true, code: true, version: true } } },
      orderBy: [{ effectiveFrom: 'desc' }],
    });
    return { classifications: rows.map((r) => this.formatRow(r)) };
  }

  async createClassification(tenantId: string, dto: CreateProductGstClassificationDto) {
    if (!dto.tenantProductVariantId && !dto.tenantProductId) {
      throw new BadRequestException('Provide tenantProductVariantId or tenantProductId');
    }
    const row = await this.prisma.productGstClassification.create({
      data: {
        tenantId,
        tenantProductVariantId: dto.tenantProductVariantId,
        tenantProductId: dto.tenantProductId,
        hsnCode: dto.hsnCode.trim(),
        gstRatePercent: dto.gstRatePercent,
        taxability: dto.taxability,
        cessRatePercent: dto.cessRatePercent ?? 0,
        defaultRcmApplicable: dto.defaultRcmApplicable === true,
        taxRuleId: dto.taxRuleId,
        effectiveFrom: new Date(dto.effectiveFrom),
        effectiveTo: dto.effectiveTo ? new Date(dto.effectiveTo) : null,
      },
      include: { taxRule: { select: { id: true, code: true, version: true } } },
    });
    return { classification: this.formatRow(row) };
  }

  async updateClassification(
    tenantId: string,
    id: string,
    dto: UpdateProductGstClassificationDto,
  ) {
    const existing = await this.prisma.productGstClassification.findFirst({
      where: { id, tenantId },
    });
    if (!existing) throw new NotFoundException('Classification not found');
    const row = await this.prisma.productGstClassification.update({
      where: { id },
      data: {
        hsnCode: dto.hsnCode?.trim(),
        gstRatePercent: dto.gstRatePercent,
        taxability: dto.taxability,
        cessRatePercent: dto.cessRatePercent,
        defaultRcmApplicable: dto.defaultRcmApplicable,
        taxRuleId: dto.taxRuleId,
        effectiveFrom: dto.effectiveFrom ? new Date(dto.effectiveFrom) : undefined,
        effectiveTo: dto.effectiveTo ? new Date(dto.effectiveTo) : undefined,
        isActive: dto.isActive,
      },
      include: { taxRule: { select: { id: true, code: true, version: true } } },
    });
    return { classification: this.formatRow(row) };
  }

  /** Resolve product GST at transaction date — never from supplier. */
  async resolveProductGst(
    tenantId: string,
    variantId: string | null | undefined,
    transactionDate: Date,
  ): Promise<ProductGstSnapshot> {
    if (variantId) {
      const row = await this.prisma.productGstClassification.findFirst({
        where: {
          tenantId,
          tenantProductVariantId: variantId,
          isActive: true,
          effectiveFrom: { lte: transactionDate },
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: transactionDate } }],
        },
        include: { taxRule: { select: { id: true, version: true } } },
        orderBy: { effectiveFrom: 'desc' },
      });
      if (row) return mapClassificationRow(row);
    }

    if (variantId) {
      const variant = await this.prisma.tenantProductVariant.findFirst({
        where: { id: variantId, tenantId, deletedAt: null },
        include: {
          tenantProduct: {
            include: {
              hsn: true,
              gstRate: true,
              globalProduct: { include: { hsn: true, gstRate: true } },
            },
          },
        },
      });
      if (variant) {
        const tp = variant.tenantProduct;
        const hsn = tp.hsn?.code ?? tp.globalProduct?.hsn?.code ?? null;
        const gstPct = tp.gstRate
          ? Number(tp.gstRate.percentage)
          : tp.globalProduct?.gstRate
            ? Number(tp.globalProduct.gstRate.percentage)
            : 18;
        const profile = await this.prisma.manufactureProductProfile.findFirst({
          where: { tenantId, tenantProductId: variant.tenantProductId },
        });
        const taxability =
          profile && !profile.isGstApplicable
            ? GstTaxability.EXEMPT
            : GstTaxability.TAXABLE;
        return fallbackFromCatalog({
          hsnCode: profile?.hsnCode ?? hsn,
          gstRatePercent: profile ? Number(profile.gstPercent) : gstPct,
          taxability,
        });
      }
    }

    return fallbackFromCatalog({});
  }

  private formatRow(row: {
    id: string;
    tenantProductVariantId: string | null;
    tenantProductId: string | null;
    hsnCode: string;
    gstRatePercent: Prisma.Decimal;
    taxability: GstTaxability;
    cessRatePercent: Prisma.Decimal;
    defaultRcmApplicable: boolean;
    effectiveFrom: Date;
    effectiveTo: Date | null;
    isActive: boolean;
    taxRule?: { id: string; code: string; version: number } | null;
  }) {
    return {
      ...row,
      gstRatePercent: Number(row.gstRatePercent),
      cessRatePercent: Number(row.cessRatePercent),
    };
  }
}
