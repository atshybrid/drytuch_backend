import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  EntityStatus,
  ManufactureGrnStatus,
  ManufactureLotStatus,
  ManufacturePoStatus,
  ManufactureProductKind,
  ManufactureSourceType,
  ManufactureWorkOrderStatus,
  PartnerRole,
  PurchaseSource,
  StockEntryType,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { InventoryRepository } from '../inventory/repositories/inventory.repository';
import { PurchaseRepository } from '../purchase/repositories/purchase.repository';
import { ManufacturingTraceService } from './manufacturing-trace.service';
import {
  CreateBomDto,
  CreateMfgCategoryDto,
  CreateProcurementDto,
  CreateTenantProductDto,
  CreateWorkOrderDto,
  PreviewProductionPlanDto,
  RecordWasteDto,
  SyncVariantCasePacksDto,
  UpdateBomDto,
  UpdateManufactureSettingsDto,
  UpdateTenantProductDto,
  UpsertProductVariantDto,
  UpdateProductProfileDto,
  VariantCasePackDto,
} from './dto/manufacturing.dto';

const MANUFACTURING_INDUSTRY = 'MANUFACTURING';

type MfgCasePackView = {
  id: string;
  caseName: string;
  heightCm: number | null;
  breadthCm: number | null;
  lengthCm: number | null;
  unitsPerCase: number;
  labelPrefix: string | null;
  isDefault: boolean;
  sortOrder: number;
};

@Injectable()
export class ManufacturingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventory: InventoryRepository,
    private readonly purchaseRepository: PurchaseRepository,
    private readonly trace: ManufacturingTraceService,
  ) {}

  async assertManufacturingTenant(tenantId: string) {
    const tenant = await this.prisma.tenant.findFirst({
      where: { id: tenantId, deletedAt: null },
      include: {
        industry: { select: { code: true } },
        subscription: true,
      },
    });
    if (!tenant) throw new BadRequestException('Tenant not found');
    if (tenant.industry?.code !== MANUFACTURING_INDUSTRY) {
      throw new BadRequestException('Not a manufacturing tenant');
    }
    if (tenant.status === EntityStatus.SUSPENDED || tenant.status === EntityStatus.INACTIVE) {
      throw new BadRequestException('Account suspended');
    }
    return tenant;
  }

  async getSettings(tenantId: string) {
    const settings = await this.prisma.manufactureSettings.findUnique({
      where: { tenantId },
    });
    return {
      settings: settings
        ? {
            ...settings,
            defaultGstPercent: Number(settings.defaultGstPercent),
          }
        : null,
    };
  }

  async updateSettings(tenantId: string, dto: UpdateManufactureSettingsDto) {
    const existing = await this.prisma.manufactureSettings.findUnique({ where: { tenantId } });
    if (!existing) throw new NotFoundException('Manufacturing settings not found');

    const settings = await this.prisma.manufactureSettings.update({
      where: { tenantId },
      data: {
        businessName: dto.businessName?.trim() ?? existing.businessName,
        legalName: dto.legalName?.trim() ?? existing.legalName,
        tagline: dto.tagline?.trim() ?? existing.tagline,
        phone: dto.phone?.trim() ?? existing.phone,
        email: dto.email?.trim() ?? existing.email,
        gstin: dto.gstin?.trim().toUpperCase() ?? existing.gstin,
        pan: dto.pan?.trim().toUpperCase() ?? existing.pan,
        address: dto.address?.trim() ?? existing.address,
        city: dto.city?.trim() ?? existing.city,
        state: dto.state?.trim() ?? existing.state,
        pincode: dto.pincode?.trim() ?? existing.pincode,
        stateCode: dto.stateCode?.trim() ?? existing.stateCode,
        defaultGstPercent: dto.defaultGstPercent ?? existing.defaultGstPercent,
        bankName: dto.bankName?.trim() ?? existing.bankName,
        bankAccount: dto.bankAccount?.trim() ?? existing.bankAccount,
        bankIfsc: dto.bankIfsc?.trim().toUpperCase() ?? existing.bankIfsc,
        invoicePrefix: dto.invoicePrefix?.trim() ?? existing.invoicePrefix,
        logoUrl: dto.logoUrl?.trim().slice(0, 500) ?? existing.logoUrl,
        invoiceStampUrl: dto.invoiceStampUrl?.trim().slice(0, 500) ?? existing.invoiceStampUrl,
        invoiceSignatureUrl:
          dto.invoiceSignatureUrl?.trim().slice(0, 500) ?? existing.invoiceSignatureUrl,
        authorizedSignatoryName:
          dto.authorizedSignatoryName?.trim().slice(0, 120) ?? existing.authorizedSignatoryName,
        invoiceTermsNote: dto.invoiceTermsNote?.trim() ?? existing.invoiceTermsNote,
        invoiceFooterNote: dto.invoiceFooterNote?.trim() ?? existing.invoiceFooterNote,
        bankBranch: dto.bankBranch?.trim().slice(0, 120) ?? existing.bankBranch,
        bankUpi: dto.bankUpi?.trim().slice(0, 100) ?? existing.bankUpi,
        bankAccountHolder:
          dto.bankAccountHolder?.trim().slice(0, 120) ?? existing.bankAccountHolder,
        invoiceConfig:
          dto.invoiceConfig !== undefined
            ? (dto.invoiceConfig as Prisma.InputJsonValue)
            : (existing.invoiceConfig as Prisma.InputJsonValue),
      },
    });
    return { settings: { ...settings, defaultGstPercent: Number(settings.defaultGstPercent) } };
  }

  async dashboard(tenantId: string) {
    const [
      settings,
      productCounts,
      woCounts,
      lowRaw,
      quarantineLots,
      availableLots,
      draftGrns,
      approvedPos,
      activeWorkOrders,
    ] = await Promise.all([
      this.prisma.manufactureSettings.findUnique({ where: { tenantId } }),
      this.prisma.manufactureProductProfile.groupBy({
        by: ['productKind'],
        where: { tenantId },
        _count: true,
      }),
      this.prisma.manufactureWorkOrder.groupBy({
        by: ['status'],
        where: { tenantId },
        _count: true,
      }),
      this.listLowStockRawMaterials(tenantId, 5),
      this.prisma.manufactureRawLot.count({
        where: { tenantId, status: ManufactureLotStatus.QUARANTINE },
      }),
      this.prisma.manufactureRawLot.count({
        where: { tenantId, status: ManufactureLotStatus.AVAILABLE },
      }),
      this.prisma.manufactureGrn.count({
        where: { tenantId, status: ManufactureGrnStatus.DRAFT },
      }),
      this.prisma.manufacturePurchaseOrder.count({
        where: { tenantId, status: ManufacturePoStatus.APPROVED },
      }),
      this.prisma.manufactureWorkOrder.findMany({
        where: {
          tenantId,
          status: {
            in: [
              ManufactureWorkOrderStatus.DRAFT,
              ManufactureWorkOrderStatus.RELEASED,
              ManufactureWorkOrderStatus.IN_PROGRESS,
            ],
          },
        },
        orderBy: { updatedAt: 'desc' },
        take: 8,
      }),
    ]);

    const kindMap = Object.fromEntries(
      productCounts.map((r) => [r.productKind, r._count]),
    );
    const statusMap = Object.fromEntries(woCounts.map((r) => [r.status, r._count]));

    const exceptions: Array<{
      id: string;
      severity: 'critical' | 'warning' | 'info';
      title: string;
      detail: string;
      actionLabel: string;
      actionHref: string;
    }> = [];

    if (quarantineLots > 0) {
      exceptions.push({
        id: 'qc-pending',
        severity: 'warning',
        title: `${quarantineLots} lot(s) waiting for QC`,
        detail: 'Material is in quarantine — pass QC before production can consume it.',
        actionLabel: 'Release QC',
        actionHref: '/manufacturing/quality',
      });
    }
    if (draftGrns > 0) {
      exceptions.push({
        id: 'grn-draft',
        severity: 'info',
        title: `${draftGrns} GRN(s) not posted`,
        detail: 'Post GRN to move received material into quarantine lots.',
        actionLabel: 'Post GRN',
        actionHref: '/manufacturing/receiving',
      });
    }
    if (approvedPos > 0) {
      exceptions.push({
        id: 'po-await-receive',
        severity: 'info',
        title: `${approvedPos} PO(s) ready to receive`,
        detail: 'Supplier material expected — start weighment and GRN.',
        actionLabel: 'Receive now',
        actionHref: '/manufacturing/receiving',
      });
    }
    for (const row of lowRaw) {
      exceptions.push({
        id: `low-${row.product.code}`,
        severity: 'critical',
        title: `Low stock: ${row.product.name}`,
        detail: `Only ${row.qty} on hand — reorder or receive before production stalls.`,
        actionLabel: 'Procure',
        actionHref: '/manufacturing/purchase-orders',
      });
    }

    const productIds = activeWorkOrders.map((wo) => wo.finishedProductId);
    const woProducts = productIds.length
      ? await this.prisma.tenantProduct.findMany({
          where: { id: { in: productIds } },
          select: { id: true, name: true, code: true },
        })
      : [];
    const woProductMap = new Map(woProducts.map((p) => [p.id, p]));

    const activeWoPayload = activeWorkOrders.map((wo) => ({
      id: wo.id,
      woNo: wo.woNo,
      status: wo.status,
      qtyPlanned: Number(wo.qtyPlanned),
      qtyProduced: Number(wo.qtyProduced),
      productName: woProductMap.get(wo.finishedProductId)?.name ?? 'Product',
      progressPct:
        Number(wo.qtyPlanned) > 0
          ? Math.round((Number(wo.qtyProduced) / Number(wo.qtyPlanned)) * 100)
          : 0,
    }));

    return {
      settings,
      stats: {
        rawMaterials: kindMap.RAW_MATERIAL ?? 0,
        finishedGoods: kindMap.FINISHED_GOOD ?? 0,
        trading: kindMap.TRADING ?? 0,
        workOrdersDraft: statusMap.DRAFT ?? 0,
        workOrdersActive:
          (statusMap.RELEASED ?? 0) + (statusMap.IN_PROGRESS ?? 0),
        workOrdersCompleted: statusMap.COMPLETED ?? 0,
        quarantineLots,
        availableLots,
        draftGrns,
        approvedPos,
        productionBatches: statusMap.COMPLETED ?? 0,
      },
      lowStockRaw: lowRaw,
      activeWorkOrders: activeWoPayload,
      exceptions,
    };
  }

  private async listLowStockRawMaterials(tenantId: string, limit = 10) {
    const profiles = await this.prisma.manufactureProductProfile.findMany({
      where: { tenantId, productKind: ManufactureProductKind.RAW_MATERIAL },
      take: 50,
    });
    const productIds = profiles.map((p) => p.tenantProductId);
    if (!productIds.length) return [];

    const balances = await this.prisma.stockBalance.findMany({
      where: {
        tenantId,
        tenantProductVariant: { tenantProductId: { in: productIds } },
      },
      include: {
        tenantProductVariant: {
          include: { tenantProduct: { select: { id: true, code: true, name: true } } },
        },
      },
      take: 100,
    });

    const agg = new Map<string, { product: { id: string; code: string; name: string }; qty: number }>();
    for (const b of balances) {
      const pid = b.tenantProductVariant.tenantProduct.id;
      const prev = agg.get(pid);
      const qty = Number(b.quantityOnHand) + (prev?.qty ?? 0);
      agg.set(pid, {
        product: b.tenantProductVariant.tenantProduct,
        qty,
      });
    }

    return [...agg.values()]
      .filter((x) => x.qty < 50)
      .sort((a, b) => a.qty - b.qty)
      .slice(0, limit);
  }

  async listProducts(
    tenantId: string,
    kind?: ManufactureProductKind,
    rawClass?: string,
  ) {
    const profiles = await this.prisma.manufactureProductProfile.findMany({
      where: {
        tenantId,
        ...(kind ? { productKind: kind } : {}),
        ...(rawClass
          ? { rawMaterialClass: rawClass as 'HONEY' | 'PACKAGING' | 'OTHER' }
          : {}),
      },
      include: {
        category: { select: { id: true, name: true, code: true } },
      },
    });
    const profileMap = new Map(profiles.map((p) => [p.tenantProductId, p]));

    const profileIds = profiles.length && (kind || rawClass)
      ? profiles.map((p) => p.tenantProductId)
      : null;

    const products = await this.prisma.tenantProduct.findMany({
      where: {
        tenantId,
        deletedAt: null,
        ...(profileIds ? { id: { in: profileIds } } : { isActive: true }),
      },
      include: {
        category: { select: { id: true, name: true } },
        variants: {
          where: { deletedAt: null },
          orderBy: { createdAt: 'asc' },
          include: { baseUom: { select: { code: true } } },
        },
      },
      orderBy: { name: 'asc' },
    });

    const variantIds = products.flatMap((p) => p.variants.map((v) => v.id));
    const stockRows =
      variantIds.length > 0
        ? await this.prisma.stockBalance.groupBy({
            by: ['tenantProductVariantId'],
            where: { tenantId, tenantProductVariantId: { in: variantIds } },
            _sum: { quantityOnHand: true },
          })
        : [];
    const variantStock = new Map(
      stockRows.map((r) => [r.tenantProductVariantId, Number(r._sum.quantityOnHand ?? 0)]),
    );

    const casePacksByVariant = await this.fetchCasePacksByVariantIds(tenantId, variantIds);

    return {
      products: products
        .filter((p) => !kind && !rawClass ? profileMap.has(p.id) || p.isActive : true)
        .map((p) => this.mapMfgProduct(p, profileMap.get(p.id), variantStock, casePacksByVariant)),
    };
  }

  private mapMfgProduct(
    p: {
      id: string;
      code: string;
      name: string;
      description: string | null;
      isActive: boolean;
      category?: { id: string; name: string } | null;
      variants: Array<{
        id: string;
        variantName: string;
        sku: string | null;
        barcode: string | null;
        netQuantity: unknown;
        mrp: unknown;
        sellingPrice: unknown;
        isActive: boolean;
        baseUom?: { code: string } | null;
      }>;
    },
    profile: {
      productKind: ManufactureProductKind;
      buyPrice: unknown;
      mrp: unknown;
      sellPrice: unknown;
      discountPct: unknown;
      hsnCode: string | null;
      gstPercent: unknown;
      isGstApplicable: boolean;
      primaryUom: string | null;
      secondaryUom: string | null;
      secondaryUomFactor: unknown;
      sourceLevel: string | null;
      honeyVariety: string | null;
      rawMaterialClass: string | null;
      finishType: string | null;
      categoryLabel: string | null;
      categoryId: string | null;
      unitsPerCase: number | null;
      caseLabelPrefix: string | null;
      category?: { id: string; name: string; code: string } | null;
    } | undefined,
    variantStock: Map<string, number>,
    casePacksByVariant: Map<string, MfgCasePackView[]> = new Map(),
  ) {
    const variants = p.variants.map((v) => ({
      id: v.id,
      variantName: v.variantName,
      sku: v.sku,
      barcode: v.barcode,
      netQuantity: Number(v.netQuantity),
      primaryUom: v.baseUom?.code ?? profile?.primaryUom ?? null,
      mrp: v.mrp ? Number(v.mrp) : null,
      sellingPrice: v.sellingPrice ? Number(v.sellingPrice) : null,
      isActive: v.isActive,
      stockOnHand: variantStock.get(v.id) ?? 0,
      casePacks: casePacksByVariant.get(v.id) ?? [],
      caseLabelPrefix:
        casePacksByVariant.get(v.id)?.find((c) => c.labelPrefix)?.labelPrefix ??
        casePacksByVariant.get(v.id)?.[0]?.labelPrefix ??
        null,
    }));
    const stockOnHand = variants.reduce((s, v) => s + v.stockOnHand, 0);
    const defaultVariant = variants.find((v) => v.isActive) ?? variants[0];

    return {
      id: p.id,
      code: p.code,
      name: p.name,
      description: p.description,
      isActive: p.isActive,
      categoryId: profile?.categoryId ?? profile?.category?.id ?? null,
      categoryName: profile?.category?.name ?? profile?.categoryLabel ?? null,
      productKind: profile?.productKind ?? ManufactureProductKind.TRADING,
      defaultVariantId: defaultVariant?.id ?? null,
      sku: defaultVariant?.sku ?? null,
      sellingPrice: defaultVariant?.sellingPrice ?? null,
      stockOnHand,
      variants,
      buyPrice: profile?.buyPrice ? Number(profile.buyPrice) : null,
      mrp: profile?.mrp ? Number(profile.mrp) : defaultVariant?.mrp ?? null,
      sellPrice: profile?.sellPrice ? Number(profile.sellPrice) : null,
      discountPct: profile?.discountPct ? Number(profile.discountPct) : null,
      hsnCode: profile?.hsnCode ?? null,
      gstPercent: profile?.gstPercent ? Number(profile.gstPercent) : null,
      isGstApplicable: profile?.isGstApplicable ?? true,
      primaryUom: profile?.primaryUom ?? null,
      secondaryUom: profile?.secondaryUom ?? null,
      secondaryUomFactor: profile?.secondaryUomFactor
        ? Number(profile.secondaryUomFactor)
        : null,
      sourceLevel: profile?.sourceLevel ?? null,
      honeyVariety: profile?.honeyVariety ?? null,
      rawMaterialClass: profile?.rawMaterialClass ?? null,
      finishType: profile?.finishType ?? null,
      categoryLabel: profile?.categoryLabel ?? null,
      unitsPerCase: profile?.unitsPerCase ?? null,
      caseLabelPrefix: profile?.caseLabelPrefix ?? null,
    };
  }

  async getProduct(tenantId: string, productId: string) {
    const product = await this.prisma.tenantProduct.findFirst({
      where: { id: productId, tenantId, deletedAt: null },
      include: {
        category: { select: { id: true, name: true } },
        variants: {
          where: { deletedAt: null },
          orderBy: { createdAt: 'asc' },
          include: { baseUom: { select: { code: true } } },
        },
      },
    });
    if (!product) throw new NotFoundException('Product not found');

    const profile = await this.prisma.manufactureProductProfile.findUnique({
      where: { tenantId_tenantProductId: { tenantId, tenantProductId: productId } },
    });

    const variantIds = product.variants.map((v) => v.id);
    const stockRows = await this.prisma.stockBalance.groupBy({
      by: ['tenantProductVariantId'],
      where: { tenantId, tenantProductVariantId: { in: variantIds } },
      _sum: { quantityOnHand: true },
    });
    const variantStock = new Map(
      stockRows.map((r) => [r.tenantProductVariantId, Number(r._sum.quantityOnHand ?? 0)]),
    );

    const casePacksByVariant = await this.fetchCasePacksByVariantIds(tenantId, variantIds);

    return {
      product: this.mapMfgProduct(product, profile ?? undefined, variantStock, casePacksByVariant),
    };
  }

  async createProduct(tenantId: string, dto: CreateTenantProductDto, userId?: string) {
    const gst = await this.prisma.gstRate.findFirst({
      where: { deletedAt: null, percentage: 5 },
    });

    const bundleVariants = dto.variants?.length ? dto.variants : null;
    const defaultUom = await this.resolveUomByCode(dto.primaryUom ?? 'PCS');

    const variantCreates = bundleVariants
      ? await Promise.all(
          bundleVariants.map(async (v, idx) => {
            const uom = await this.resolveUomByCode(v.primaryUom ?? dto.primaryUom ?? 'PCS');
            const code = dto.code.trim();
            return {
              tenantId,
              variantName: v.variantName.trim(),
              sku: v.sku?.trim() || `${code}-${idx + 1}`,
              baseUomId: uom.id,
              netQuantity: v.netQuantity,
              mrp: v.mrp ?? null,
              sellingPrice: v.sellingPrice ?? dto.sellPrice ?? dto.sellingPrice ?? 0,
              createdBy: userId,
            };
          }),
        )
      : [
          {
            tenantId,
            variantName: dto.variantName?.trim() || 'Default',
            sku: dto.sku?.trim() || dto.code.trim(),
            baseUomId: defaultUom.id,
            netQuantity: 1,
            mrp: dto.mrp ?? null,
            sellingPrice: dto.sellingPrice ?? dto.sellPrice ?? 0,
            createdBy: userId,
          },
        ];

    const product = await this.prisma.tenantProduct.create({
      data: {
        tenantId,
        code: dto.code.trim(),
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        gstRateId: gst?.id,
        createdBy: userId,
        variants: { create: variantCreates },
      },
      include: { variants: { orderBy: { createdAt: 'asc' } } },
    });

    const defaultCaseUnits =
      bundleVariants?.[0]?.casePacks?.find((c) => c.isDefault)?.unitsPerCase ??
      bundleVariants?.[0]?.casePacks?.[0]?.unitsPerCase ??
      dto.unitsPerCase ??
      (dto.productKind === 'FINISHED_GOOD' ? 12 : null);

    const profilePrimaryUom =
      bundleVariants?.[0]?.primaryUom?.trim() ||
      dto.primaryUom?.trim() ||
      (bundleVariants?.[0] ? 'PCS' : null);

    await this.prisma.manufactureProductProfile.upsert({
      where: {
        tenantId_tenantProductId: { tenantId, tenantProductId: product.id },
      },
      create: {
        tenantId,
        tenantProductId: product.id,
        productKind: dto.productKind,
        buyPrice: dto.buyPrice ?? null,
        mrp: dto.mrp ?? bundleVariants?.[0]?.mrp ?? null,
        sellPrice: dto.sellPrice ?? dto.sellingPrice ?? bundleVariants?.[0]?.sellingPrice ?? null,
        discountPct: dto.discountPct ?? 0,
        hsnCode: dto.hsnCode?.trim() || null,
        gstPercent: dto.gstPercent ?? null,
        isGstApplicable: dto.isGstApplicable ?? true,
        primaryUom: profilePrimaryUom,
        secondaryUom: dto.secondaryUom?.trim() || null,
        secondaryUomFactor: dto.secondaryUomFactor ?? null,
        sourceLevel: dto.sourceLevel as never,
        honeyVariety: dto.honeyVariety?.trim() || null,
        rawMaterialClass: dto.rawMaterialClass as never,
        finishType: dto.finishType?.trim() || null,
        categoryLabel: dto.categoryLabel?.trim() || null,
        categoryId: dto.categoryId ?? null,
        unitsPerCase: defaultCaseUnits,
        caseLabelPrefix: bundleVariants?.[0]?.caseLabelPrefix?.trim() || dto.caseLabelPrefix?.trim() || null,
      },
      update: { productKind: dto.productKind },
    });

    if (bundleVariants) {
      for (let i = 0; i < product.variants.length; i++) {
        const packs = bundleVariants[i]?.casePacks;
        if (packs?.length) {
          await this.replaceVariantCasePacks(
            tenantId,
            product.variants[i].id,
            packs,
            bundleVariants[i]?.caseLabelPrefix,
          );
        }
      }
    }

    const full = await this.getProduct(tenantId, product.id);
    return full;
  }

  async updateProductProfile(
    tenantId: string,
    productId: string,
    dto: UpdateProductProfileDto,
  ) {
    const product = await this.prisma.tenantProduct.findFirst({
      where: { id: productId, tenantId, deletedAt: null },
    });
    if (!product) throw new NotFoundException('Product not found');

    const profile = await this.prisma.manufactureProductProfile.upsert({
      where: { tenantId_tenantProductId: { tenantId, tenantProductId: productId } },
      create: {
        tenantId,
        tenantProductId: productId,
        productKind: dto.productKind ?? ManufactureProductKind.TRADING,
        buyPrice: dto.buyPrice ?? null,
        mrp: dto.mrp ?? null,
        sellPrice: dto.sellPrice ?? null,
        discountPct: dto.discountPct ?? null,
        hsnCode: dto.hsnCode?.trim() || null,
        gstPercent: dto.gstPercent ?? null,
        isGstApplicable: dto.isGstApplicable,
        primaryUom: dto.primaryUom?.trim() || null,
        secondaryUom: dto.secondaryUom?.trim() || null,
        secondaryUomFactor: dto.secondaryUomFactor ?? null,
        sourceLevel: dto.sourceLevel as never,
        honeyVariety: dto.honeyVariety?.trim() || null,
        rawMaterialClass: dto.rawMaterialClass as never,
        finishType: dto.finishType?.trim() || null,
        categoryLabel: dto.categoryLabel?.trim() || null,
      },
      update: {
        ...(dto.productKind ? { productKind: dto.productKind } : {}),
        ...(dto.buyPrice !== undefined ? { buyPrice: dto.buyPrice } : {}),
        ...(dto.mrp !== undefined ? { mrp: dto.mrp } : {}),
        ...(dto.sellPrice !== undefined ? { sellPrice: dto.sellPrice } : {}),
        ...(dto.discountPct !== undefined ? { discountPct: dto.discountPct } : {}),
        ...(dto.hsnCode !== undefined ? { hsnCode: dto.hsnCode?.trim() || null } : {}),
        ...(dto.gstPercent !== undefined ? { gstPercent: dto.gstPercent } : {}),
        ...(dto.isGstApplicable !== undefined ? { isGstApplicable: dto.isGstApplicable } : {}),
        ...(dto.primaryUom !== undefined ? { primaryUom: dto.primaryUom?.trim() || null } : {}),
        ...(dto.secondaryUom !== undefined ? { secondaryUom: dto.secondaryUom?.trim() || null } : {}),
        ...(dto.secondaryUomFactor !== undefined
          ? { secondaryUomFactor: dto.secondaryUomFactor }
          : {}),
        ...(dto.sourceLevel !== undefined ? { sourceLevel: dto.sourceLevel as never } : {}),
        ...(dto.honeyVariety !== undefined ? { honeyVariety: dto.honeyVariety?.trim() || null } : {}),
        ...(dto.rawMaterialClass !== undefined
          ? { rawMaterialClass: dto.rawMaterialClass as never }
          : {}),
        ...(dto.finishType !== undefined ? { finishType: dto.finishType?.trim() || null } : {}),
        ...(dto.categoryLabel !== undefined
          ? { categoryLabel: dto.categoryLabel?.trim() || null }
          : {}),
        ...(dto.categoryId !== undefined ? { categoryId: dto.categoryId || null } : {}),
        ...(dto.unitsPerCase !== undefined ? { unitsPerCase: dto.unitsPerCase } : {}),
        ...(dto.caseLabelPrefix !== undefined
          ? { caseLabelPrefix: dto.caseLabelPrefix?.trim() || null }
          : {}),
      },
    });
    return { profile };
  }

  async updateTenantProduct(tenantId: string, productId: string, dto: UpdateTenantProductDto) {
    const product = await this.prisma.tenantProduct.findFirst({
      where: { id: productId, tenantId, deletedAt: null },
    });
    if (!product) throw new NotFoundException('Product not found');

    if (dto.code && dto.code.trim() !== product.code) {
      const dup = await this.prisma.tenantProduct.findFirst({
        where: { tenantId, code: dto.code.trim(), deletedAt: null, NOT: { id: productId } },
      });
      if (dup) throw new BadRequestException('Product code already exists');
    }

    const updated = await this.prisma.tenantProduct.update({
      where: { id: productId },
      data: {
        ...(dto.code !== undefined ? { code: dto.code.trim() } : {}),
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description?.trim() || null } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });
    return { product: updated };
  }

  async deleteProduct(tenantId: string, productId: string) {
    const product = await this.prisma.tenantProduct.findFirst({
      where: { id: productId, tenantId, deletedAt: null },
      include: { variants: { where: { deletedAt: null } } },
    });
    if (!product) throw new NotFoundException('Product not found');

    const variantIds = product.variants.map((v) => v.id);
    if (variantIds.length > 0) {
      const stock = await this.prisma.stockBalance.aggregate({
        where: { tenantId, tenantProductVariantId: { in: variantIds } },
        _sum: { quantityOnHand: true },
      });
      const onHand = Number(stock._sum.quantityOnHand ?? 0);
      if (onHand > 0.001) {
        throw new BadRequestException(
          `Cannot delete — ${onHand} units still in stock. Deactivate instead.`,
        );
      }
    }

    await this.prisma.$transaction([
      this.prisma.tenantProductVariant.updateMany({
        where: { tenantProductId: productId, tenantId },
        data: { deletedAt: new Date(), isActive: false },
      }),
      this.prisma.tenantProduct.update({
        where: { id: productId },
        data: { deletedAt: new Date(), isActive: false },
      }),
    ]);

    return { ok: true };
  }

  async upsertProductVariant(
    tenantId: string,
    productId: string,
    dto: UpsertProductVariantDto,
    variantId?: string,
    userId?: string,
  ) {
    const product = await this.prisma.tenantProduct.findFirst({
      where: { id: productId, tenantId, deletedAt: null },
    });
    if (!product) throw new NotFoundException('Product not found');

    const uom = await this.resolveUomByCode(dto.primaryUom ?? 'PCS');

    if (variantId) {
      const existing = await this.prisma.tenantProductVariant.findFirst({
        where: { id: variantId, tenantId, tenantProductId: productId, deletedAt: null },
      });
      if (!existing) throw new NotFoundException('Variant not found');

      const variant = await this.prisma.tenantProductVariant.update({
        where: { id: variantId },
        data: {
          variantName: dto.variantName.trim(),
          sku: dto.sku?.trim() || existing.sku,
          barcode: dto.barcode?.trim() || null,
          baseUomId: dto.primaryUom ? uom.id : existing.baseUomId,
          netQuantity: dto.netQuantity ?? Number(existing.netQuantity),
          mrp: dto.mrp ?? existing.mrp,
          sellingPrice: dto.sellingPrice ?? existing.sellingPrice,
          isActive: dto.isActive ?? existing.isActive,
          updatedBy: userId,
        },
      });
      if (dto.caseLabelPrefix !== undefined) {
        await this.prisma.manufactureVariantCasePack.updateMany({
          where: { tenantId, tenantProductVariantId: variantId },
          data: { labelPrefix: dto.caseLabelPrefix?.trim() || null },
        });
      }
      return { variant };
    }

    const variant = await this.prisma.tenantProductVariant.create({
      data: {
        tenantId,
        tenantProductId: productId,
        variantName: dto.variantName.trim(),
        sku: dto.sku?.trim() || `${product.code}-V`,
        barcode: dto.barcode?.trim() || null,
        baseUomId: uom.id,
        netQuantity: dto.netQuantity ?? 1,
        mrp: dto.mrp ?? null,
        sellingPrice: dto.sellingPrice ?? 0,
        isActive: dto.isActive ?? true,
        createdBy: userId,
      },
    });
    return { variant };
  }

  async listVariantCasePacks(tenantId: string, productId: string, variantId: string) {
    await this.assertVariant(tenantId, productId, variantId);
    const rows = await this.prisma.manufactureVariantCasePack.findMany({
      where: { tenantId, tenantProductVariantId: variantId },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
    return { casePacks: rows.map((r) => this.mapCasePackRow(r)) };
  }

  async syncVariantCasePacks(
    tenantId: string,
    productId: string,
    variantId: string,
    dto: SyncVariantCasePacksDto,
  ) {
    await this.assertVariant(tenantId, productId, variantId);
    const casePacks = await this.replaceVariantCasePacks(
      tenantId,
      variantId,
      dto.casePacks,
      dto.caseLabelPrefix,
    );
    const defaultPack = casePacks.find((c) => c.isDefault) ?? casePacks[0];
    if (defaultPack) {
      await this.prisma.manufactureProductProfile.updateMany({
        where: { tenantId, tenantProductId: productId },
        data: { unitsPerCase: defaultPack.unitsPerCase },
      });
    }
    return { casePacks };
  }

  async deleteProductVariant(tenantId: string, productId: string, variantId: string) {
    const variant = await this.prisma.tenantProductVariant.findFirst({
      where: { id: variantId, tenantId, tenantProductId: productId, deletedAt: null },
    });
    if (!variant) throw new NotFoundException('Variant not found');

    const stock = await this.prisma.stockBalance.aggregate({
      where: { tenantId, tenantProductVariantId: variantId },
      _sum: { quantityOnHand: true },
    });
    if (Number(stock._sum.quantityOnHand ?? 0) > 0.001) {
      throw new BadRequestException('Cannot delete variant with stock on hand');
    }

    await this.prisma.tenantProductVariant.update({
      where: { id: variantId },
      data: { deletedAt: new Date(), isActive: false },
    });
    return { ok: true };
  }

  async listBoms(tenantId: string) {
    const boms = await this.prisma.manufactureBom.findMany({
      where: { tenantId, isActive: true },
      include: {
        lines: true,
      },
      orderBy: { updatedAt: 'desc' },
    });

    const specs = await this.prisma.manufactureHoneyBomSpec.findMany({
      where: { tenantId, bomId: { in: boms.map((b) => b.id) } },
    });
    const specMap = new Map(specs.map((s) => [s.bomId, s]));

    const productIds = new Set<string>();
    for (const b of boms) {
      productIds.add(b.finishedProductId);
      for (const l of b.lines) productIds.add(l.componentProductId);
    }
    for (const s of specs) {
      if (s.bottleProductId) productIds.add(s.bottleProductId);
      if (s.capProductId) productIds.add(s.capProductId);
      if (s.stickerProductId) productIds.add(s.stickerProductId);
    }

    const products = await this.prisma.tenantProduct.findMany({
      where: { id: { in: [...productIds] } },
      select: { id: true, code: true, name: true },
    });
    const productMap = new Map(products.map((p) => [p.id, p]));

    return {
      boms: boms.map((b) => {
        const spec = specMap.get(b.id);
        return {
          ...b,
          finishedProduct: productMap.get(b.finishedProductId),
          honeySpec: spec
            ? {
                rawHoneyName: spec.rawHoneyName,
                honeyPerUnitKg: Number(spec.honeyPerUnitKg),
                bottlesPerUnit: spec.bottlesPerUnit,
                capsPerUnit: spec.capsPerUnit,
                stickersPerUnit: spec.stickersPerUnit,
                bottleProduct: spec.bottleProductId
                  ? productMap.get(spec.bottleProductId)
                  : null,
                capProduct: spec.capProductId ? productMap.get(spec.capProductId) : null,
                stickerProduct: spec.stickerProductId
                  ? productMap.get(spec.stickerProductId)
                  : null,
              }
            : null,
          lines: b.lines.map((l) => ({
            ...l,
            qtyPerUnit: Number(l.qtyPerUnit),
            scrapPct: Number(l.scrapPct),
            componentProduct: productMap.get(l.componentProductId),
          })),
        };
      }),
    };
  }

  async createBom(tenantId: string, dto: CreateBomDto) {
    const fgProfile = await this.prisma.manufactureProductProfile.findUnique({
      where: {
        tenantId_tenantProductId: {
          tenantId,
          tenantProductId: dto.finishedProductId,
        },
      },
    });
    if (fgProfile?.productKind !== ManufactureProductKind.FINISHED_GOOD) {
      throw new BadRequestException('BOM finished product must be FINISHED_GOOD type');
    }

    const latest = await this.prisma.manufactureBom.findFirst({
      where: { tenantId, finishedProductId: dto.finishedProductId },
      orderBy: { version: 'desc' },
    });
    const version = (latest?.version ?? 0) + 1;

    const bom = await this.prisma.manufactureBom.create({
      data: {
        tenantId,
        finishedProductId: dto.finishedProductId,
        version,
        name: dto.name?.trim() || null,
        lines: {
          create: dto.lines.map((l) => ({
            componentProductId: l.componentProductId,
            qtyPerUnit: l.qtyPerUnit,
            scrapPct: l.scrapPct ?? 0,
          })),
        },
      },
      include: { lines: true },
    });

    return { bom };
  }

  async updateBom(tenantId: string, bomId: string, dto: UpdateBomDto) {
    const bom = await this.prisma.manufactureBom.findFirst({
      where: { id: bomId, tenantId },
    });
    if (!bom) throw new NotFoundException('BOM not found');

    if (dto.lines) {
      await this.prisma.manufactureBomLine.deleteMany({ where: { bomId } });
      await this.prisma.manufactureBomLine.createMany({
        data: dto.lines.map((l) => ({
          bomId,
          componentProductId: l.componentProductId,
          qtyPerUnit: l.qtyPerUnit,
          scrapPct: l.scrapPct ?? 0,
        })),
      });
    }

    const updated = await this.prisma.manufactureBom.update({
      where: { id: bomId },
      data: {
        name: dto.name?.trim() || bom.name,
        isActive: dto.isActive ?? bom.isActive,
      },
      include: { lines: true },
    });

    return { bom: updated };
  }

  async listWorkOrders(tenantId: string, status?: ManufactureWorkOrderStatus) {
    const orders = await this.prisma.manufactureWorkOrder.findMany({
      where: {
        tenantId,
        ...(status ? { status } : {}),
      },
      include: { bom: { include: { lines: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    const productIds = orders.map((o) => o.finishedProductId);
    const products = await this.prisma.tenantProduct.findMany({
      where: { id: { in: productIds } },
      select: { id: true, code: true, name: true },
    });
    const productMap = new Map(products.map((p) => [p.id, p]));

    return {
      workOrders: orders.map((o) => ({
        ...o,
        qtyPlanned: Number(o.qtyPlanned),
        qtyProduced: Number(o.qtyProduced),
        finishedProduct: productMap.get(o.finishedProductId),
      })),
    };
  }

  private async nextWoNo(tenantId: string) {
    const count = await this.prisma.manufactureWorkOrder.count({ where: { tenantId } });
    const d = new Date();
    const ym = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
    return `WO-${ym}-${String(count + 1).padStart(4, '0')}`;
  }

  async createWorkOrder(tenantId: string, dto: CreateWorkOrderDto, userId?: string) {
    let bomId = dto.bomId;
    if (!bomId) {
      const bom = await this.prisma.manufactureBom.findFirst({
        where: {
          tenantId,
          finishedProductId: dto.finishedProductId,
          isActive: true,
        },
        orderBy: { version: 'desc' },
      });
      if (!bom) throw new BadRequestException('No active BOM for this product');
      bomId = bom.id;
    }

    const bom = await this.prisma.manufactureBom.findFirst({
      where: { id: bomId, tenantId },
      include: { lines: true },
    });
    if (!bom) throw new NotFoundException('BOM not found');

    let finishedVariantId = dto.finishedVariantId;
    if (!finishedVariantId) {
      const variant = await this.prisma.tenantProductVariant.findFirst({
        where: {
          tenantId,
          tenantProductId: dto.finishedProductId,
          deletedAt: null,
          isActive: true,
        },
        orderBy: { createdAt: 'asc' },
      });
      if (!variant) throw new BadRequestException('No variant for finished product');
      finishedVariantId = variant.id;
    }

    const warehouse = await this.prisma.warehouse.findFirst({
      where: { id: dto.warehouseId, tenantId, deletedAt: null },
    });
    if (!warehouse) throw new NotFoundException('Warehouse not found');

    const wo = await this.prisma.manufactureWorkOrder.create({
      data: {
        tenantId,
        woNo: await this.nextWoNo(tenantId),
        finishedProductId: dto.finishedProductId,
        finishedVariantId,
        bomId,
        warehouseId: dto.warehouseId,
        qtyPlanned: dto.qtyPlanned,
        scheduledDate: dto.scheduledDate ? new Date(dto.scheduledDate) : null,
        notes: dto.notes?.trim() || null,
        createdBy: userId,
      },
    });

    return { workOrder: wo };
  }

  async releaseWorkOrder(tenantId: string, id: string, userId?: string) {
    const wo = await this.getWorkOrderOrThrow(tenantId, id);
    if (wo.status !== ManufactureWorkOrderStatus.DRAFT) {
      throw new BadRequestException('Only DRAFT work orders can be released');
    }

    const { reservations } = await this.trace.reserveMaterialsForWorkOrder(tenantId, id, userId);

    const updated = await this.prisma.manufactureWorkOrder.update({
      where: { id },
      data: { status: ManufactureWorkOrderStatus.RELEASED },
    });
    return { workOrder: updated, reservations };
  }

  async startWorkOrder(tenantId: string, id: string) {
    const wo = await this.getWorkOrderOrThrow(tenantId, id);
    if (
      wo.status !== ManufactureWorkOrderStatus.RELEASED &&
      wo.status !== ManufactureWorkOrderStatus.DRAFT
    ) {
      throw new BadRequestException('Work order cannot start from current status');
    }
    const updated = await this.prisma.manufactureWorkOrder.update({
      where: { id },
      data: { status: ManufactureWorkOrderStatus.IN_PROGRESS },
    });
    return { workOrder: updated };
  }

  async completeWorkOrder(
    tenantId: string,
    id: string,
    qtyProduced?: number,
    userId?: string,
  ) {
    return this.trace.completeWithTraceability(tenantId, id, qtyProduced, userId);
  }

  async cancelWorkOrder(tenantId: string, id: string) {
    const wo = await this.getWorkOrderOrThrow(tenantId, id);
    if (wo.status === ManufactureWorkOrderStatus.COMPLETED) {
      throw new BadRequestException('Cannot cancel completed work order');
    }
    const updated = await this.prisma.manufactureWorkOrder.update({
      where: { id },
      data: { status: ManufactureWorkOrderStatus.CANCELLED },
    });
    return { workOrder: updated };
  }

  private classifyComponentStage(code: string, name: string): 'PROCESS' | 'PACKAGING' {
    const c = code.toUpperCase();
    const n = name.toLowerCase();
    if (
      c.includes('HONEY') ||
      (n.includes('honey') && (n.includes('bulk') || n.includes('raw') || c.startsWith('RM-HONEY')))
    ) {
      return 'PROCESS';
    }
    return 'PACKAGING';
  }

  private async buildMaterialLines(
    tenantId: string,
    bomId: string,
    warehouseId: string,
    qtyPlanned: number,
    workOrderId?: string,
  ) {
    const bom = await this.prisma.manufactureBom.findFirst({
      where: { id: bomId, tenantId },
      include: { lines: true },
    });
    if (!bom) throw new NotFoundException('BOM not found');

    const productIds = bom.lines.map((l) => l.componentProductId);
    const products = await this.prisma.tenantProduct.findMany({
      where: { id: { in: productIds } },
      select: { id: true, code: true, name: true },
    });
    const productMap = new Map(products.map((p) => [p.id, p]));

    const variants = await this.prisma.tenantProductVariant.findMany({
      where: {
        tenantId,
        tenantProductId: { in: productIds },
        deletedAt: null,
        isActive: true,
      },
      orderBy: { createdAt: 'asc' },
    });
    const variantByProduct = new Map<string, string>();
    for (const v of variants) {
      if (!variantByProduct.has(v.tenantProductId)) {
        variantByProduct.set(v.tenantProductId, v.id);
      }
    }

    const reservations = workOrderId
      ? await this.prisma.stockReservation.findMany({
          where: {
            tenantId,
            workOrderId,
            status: { in: ['ACTIVE', 'CONSUMED'] },
          },
        })
      : [];

    const lotIds = reservations.map((r) => r.rawLotId).filter(Boolean) as string[];
    const lotRows =
      lotIds.length > 0
        ? await this.prisma.manufactureRawLot.findMany({
            where: { id: { in: lotIds } },
            select: { id: true, lotNo: true },
          })
        : [];
    const lotNoMap = new Map(lotRows.map((l) => [l.id, l.lotNo]));

    const lines = [];
    for (const line of bom.lines) {
      const product = productMap.get(line.componentProductId);
      if (!product) continue;

      const scrapMult = 1 + Number(line.scrapPct) / 100;
      const requiredQty = Number(line.qtyPerUnit) * qtyPlanned * scrapMult;
      const variantId = variantByProduct.get(line.componentProductId);

      const lots = variantId
        ? await this.prisma.manufactureRawLot.findMany({
            where: {
              tenantId,
              variantId,
              warehouseId,
              status: ManufactureLotStatus.AVAILABLE,
              quantityRemaining: { gt: 0 },
            },
            orderBy: { receivedAt: 'asc' },
            select: { lotNo: true, quantityRemaining: true },
          })
        : [];

      const availableQty = lots.reduce((s, l) => s + Number(l.quantityRemaining), 0);
      const resForVariant = reservations.filter((r) => r.tenantProductVariantId === variantId);
      const reservedQty = resForVariant.reduce((s, r) => s + Number(r.quantity), 0);
      const coverQty = reservedQty > 0 ? reservedQty : availableQty;

      lines.push({
        componentProductId: line.componentProductId,
        code: product.code,
        name: product.name,
        stage: this.classifyComponentStage(product.code, product.name),
        qtyPerUnit: Number(line.qtyPerUnit),
        scrapPct: Number(line.scrapPct),
        requiredQty: Math.round(requiredQty * 10000) / 10000,
        availableQty: Math.round(availableQty * 10000) / 10000,
        reservedQty: Math.round(reservedQty * 10000) / 10000,
        shortfall: Math.max(0, Math.round((requiredQty - coverQty) * 10000) / 10000),
        sufficient: coverQty >= requiredQty,
        lots: lots.map((l) => ({
          lotNo: l.lotNo,
          quantityRemaining: Number(l.quantityRemaining),
        })),
        reservations: resForVariant.map((r) => ({
          lotNo: r.rawLotId ? lotNoMap.get(r.rawLotId) ?? '—' : '—',
          quantity: Number(r.quantity),
        })),
      });
    }

    const processRaw = lines.filter((l) => l.stage === 'PROCESS');
    const packaging = lines.filter((l) => l.stage === 'PACKAGING');

    return {
      processRaw,
      packaging,
      allSufficient: lines.every((l) => l.sufficient),
    };
  }

  async previewProductionPlan(tenantId: string, dto: PreviewProductionPlanDto) {
    const bom = await this.prisma.manufactureBom.findFirst({
      where: {
        tenantId,
        finishedProductId: dto.finishedProductId,
        isActive: true,
      },
      orderBy: { version: 'desc' },
    });
    if (!bom) throw new BadRequestException('No active BOM for this product');

    const fg = await this.prisma.tenantProduct.findFirst({
      where: { id: dto.finishedProductId, tenantId },
      select: { id: true, code: true, name: true },
    });

    const materials = await this.buildMaterialLines(
      tenantId,
      bom.id,
      dto.warehouseId,
      dto.qtyPlanned,
    );

    return {
      finishedProduct: fg,
      bomId: bom.id,
      bomName: bom.name,
      qtyPlanned: dto.qtyPlanned,
      warehouseId: dto.warehouseId,
      ...materials,
    };
  }

  async getWorkOrderExecution(tenantId: string, id: string) {
    const wo = await this.getWorkOrderOrThrow(tenantId, id);
    if (!wo.bomId) throw new BadRequestException('Work order has no BOM');

    const fg = await this.prisma.tenantProduct.findFirst({
      where: { id: wo.finishedProductId, tenantId },
      select: { id: true, code: true, name: true },
    });

    const qtyPlanned = Number(wo.qtyPlanned);
    const materials = await this.buildMaterialLines(
      tenantId,
      wo.bomId,
      wo.warehouseId,
      qtyPlanned,
      wo.id,
    );

    const batchRow =
      wo.status === ManufactureWorkOrderStatus.COMPLETED
        ? await this.prisma.manufactureProductionBatch.findFirst({
            where: { tenantId, workOrderId: wo.id },
          })
        : null;

    return {
      workOrder: {
        id: wo.id,
        woNo: wo.woNo,
        status: wo.status,
        qtyPlanned,
        qtyProduced: Number(wo.qtyProduced),
        warehouseId: wo.warehouseId,
      },
      finishedProduct: fg,
      productionBatch: batchRow
        ? {
            batchNo: batchRow.batchNo,
            quantityProduced: Number(batchRow.quantityProduced),
          }
        : null,
      qtyPlanned,
      ...materials,
    };
  }

  private async getWorkOrderOrThrow(tenantId: string, id: string) {
    const wo = await this.prisma.manufactureWorkOrder.findFirst({
      where: { id, tenantId },
    });
    if (!wo) throw new NotFoundException('Work order not found');
    return wo;
  }

  async listWarehouses(tenantId: string) {
    const warehouses = await this.prisma.warehouse.findMany({
      where: { tenantId, deletedAt: null, status: EntityStatus.ACTIVE },
      include: { branch: { select: { name: true, code: true } } },
      orderBy: { name: 'asc' },
    });
    return { warehouses };
  }

  async listVendors(tenantId: string) {
    const partners = await this.prisma.businessPartner.findMany({
      where: {
        tenantId,
        deletedAt: null,
        roles: { some: { role: { in: [PartnerRole.VENDOR, PartnerRole.CUSTOMER_VENDOR] } } },
      },
      select: {
        id: true,
        displayName: true,
        gstin: true,
        mobile: true,
        email: true,
      },
      orderBy: { displayName: 'asc' },
      take: 200,
    });
    return { vendors: partners };
  }

  async listProcurement(tenantId: string, limit = 50) {
    const purchases = await this.prisma.purchaseInvoice.findMany({
      where: { tenantId },
      include: { lines: { orderBy: { sortOrder: 'asc' }, take: 20 } },
      orderBy: { invoiceDate: 'desc' },
      take: limit,
    });
    return {
      purchases: purchases.map((p) => ({
        id: p.id,
        purchaseNo: p.purchaseNo,
        supplierName: p.supplierName,
        invoiceDate: p.invoiceDate,
        subtotal: Number(p.subtotal),
        taxAmount: Number(p.taxAmount),
        grandTotal: Number(p.grandTotal),
        lineCount: p.lines.length,
      })),
    };
  }

  async createProcurement(tenantId: string, dto: CreateProcurementDto, userId?: string) {
    const warehouse = await this.inventory.findWarehouse(tenantId, dto.warehouseId);
    if (!warehouse) throw new NotFoundException('Warehouse not found');

    const settings = await this.prisma.manufactureSettings.findUnique({ where: { tenantId } });
    const gstPct = dto.gstPercent ?? Number(settings?.defaultGstPercent ?? 18);

    let supplierName = dto.supplierName?.trim() ?? null;
    if (dto.supplierId) {
      const supplier = await this.purchaseRepository.findSupplier(tenantId, dto.supplierId);
      if (!supplier) throw new NotFoundException('Supplier not found');
      supplierName = supplier.displayName;
    }

    const invoiceDate = new Date(dto.invoiceDate);
    const resolvedLines: Array<{
      tenantProductVariantId: string;
      productName: string;
      quantity: number;
      uom?: string;
      rate: number;
      amount: number;
      sortOrder: number;
    }> = [];

    for (let i = 0; i < dto.lines.length; i++) {
      const line = dto.lines[i];
      const variant = await this.purchaseRepository.findVariantWithProduct(
        tenantId,
        line.tenantProductVariantId,
      );
      if (!variant) {
        throw new NotFoundException(`Variant ${line.tenantProductVariantId} not found`);
      }
      const amount = Math.round(line.quantity * line.rate * 100) / 100;
      resolvedLines.push({
        tenantProductVariantId: line.tenantProductVariantId,
        productName: `${variant.tenantProduct.name} ${variant.variantName}`.trim(),
        quantity: line.quantity,
        uom: line.uom,
        rate: line.rate,
        amount,
        sortOrder: i,
      });
    }

    const subtotal = resolvedLines.reduce((sum, l) => sum + l.amount, 0);
    const taxAmount = Math.round(subtotal * gstPct) / 100;
    const grandTotal = subtotal + taxAmount;

    const count = await this.purchaseRepository.countPurchasesOnDate(tenantId, invoiceDate);
    const datePart = dto.invoiceDate.replace(/-/g, '');
    const purchaseNo = `PI-${datePart}-${String(count + 1).padStart(4, '0')}`;

    const purchase = await this.purchaseRepository.createPurchase({
      tenantId,
      branchId: warehouse.branchId,
      warehouseId: dto.warehouseId,
      purchaseNo,
      supplierId: dto.supplierId ?? null,
      supplierName,
      externalInvoiceNo: dto.invoiceNo?.trim() ?? null,
      invoiceDate,
      source: PurchaseSource.MANUAL,
      subtotal,
      taxAmount,
      grandTotal,
      createdBy: userId,
      lines: resolvedLines.map((l) => ({
        tenantProductVariantId: l.tenantProductVariantId,
        productName: l.productName,
        quantity: l.quantity,
        uom: l.uom,
        rate: l.rate,
        amount: l.amount,
        sortOrder: l.sortOrder,
      })),
    });

    const lotIds: string[] = [];
    const lotCount = await this.prisma.manufactureRawLot.count({ where: { tenantId } });
    let lotSeq = lotCount;

    for (const line of resolvedLines) {
      const variant = await this.prisma.tenantProductVariant.findFirst({
        where: { id: line.tenantProductVariantId, tenantId, deletedAt: null },
        include: { tenantProduct: { select: { id: true, name: true } } },
      });
      if (!variant) continue;

      lotSeq += 1;
      const d = new Date();
      const ym = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
      const lotNo = `RL-${ym}-${String(lotSeq).padStart(4, '0')}`;

      const lot = await this.prisma.manufactureRawLot.create({
        data: {
          tenantId,
          lotNo,
          sourceType: ManufactureSourceType.EXTERNAL_SUPPLIER,
          supplierId: dto.supplierId ?? null,
          productId: variant.tenantProduct.id,
          variantId: line.tenantProductVariantId,
          warehouseId: dto.warehouseId,
          quantityReceived: line.quantity,
          quantityRemaining: line.quantity,
          unitCost: line.rate,
          status: ManufactureLotStatus.AVAILABLE,
          qcPassedAt: new Date(),
          createdBy: userId,
        },
      });
      lotIds.push(lot.id);

      await this.inventory.postPurchaseIn({
        tenantId,
        warehouseId: dto.warehouseId,
        variantId: line.tenantProductVariantId,
        quantityIn: line.quantity,
        entryDate: invoiceDate,
        unitCost: line.rate,
        rawLotId: lot.id,
        notes: `Purchase ${purchaseNo} lot ${lotNo}`,
        createdBy: userId,
      });
    }

    return {
      purchaseId: purchase.id,
      purchaseNo: purchase.purchaseNo,
      subtotal,
      taxAmount,
      grandTotal,
      gstPercent: gstPct,
      rawLotIds: lotIds,
    };
  }

  async listInventory(tenantId: string, kind?: ManufactureProductKind) {
    const profiles = await this.prisma.manufactureProductProfile.findMany({
      where: {
        tenantId,
        ...(kind ? { productKind: kind } : {}),
      },
      include: {
        category: { select: { id: true, name: true, code: true } },
      },
    });

    if (profiles.length === 0) {
      return {
        summary: { totalSku: 0, totalUnits: 0, totalCases: 0, totalLoose: 0 },
        warehouses: [],
        items: [],
      };
    }

    const productIds = profiles.map((p) => p.tenantProductId);
    const profileMap = new Map(profiles.map((p) => [p.tenantProductId, p]));

    const products = await this.prisma.tenantProduct.findMany({
      where: { tenantId, id: { in: productIds }, deletedAt: null },
      include: {
        variants: {
          where: { deletedAt: null, isActive: true },
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: { name: 'asc' },
    });

    const allVariantIds = products.flatMap((p) => p.variants.map((v) => v.id));

    const warehouses = await this.prisma.warehouse.findMany({
      where: { tenantId, deletedAt: null },
      select: { id: true, name: true, code: true },
    });
    const warehouseMap = new Map(warehouses.map((w) => [w.id, w.name]));

    const balances =
      allVariantIds.length > 0
        ? await this.prisma.stockBalance.findMany({
            where: { tenantId, tenantProductVariantId: { in: allVariantIds } },
          })
        : [];

    const balanceByVariant = new Map<string, Array<{ warehouseId: string; qty: number }>>();
    for (const b of balances) {
      const rows = balanceByVariant.get(b.tenantProductVariantId) ?? [];
      rows.push({ warehouseId: b.warehouseId, qty: Number(b.quantityOnHand) });
      balanceByVariant.set(b.tenantProductVariantId, rows);
    }

    const batches =
      !kind || kind === ManufactureProductKind.FINISHED_GOOD
        ? await this.prisma.manufactureProductionBatch.findMany({
            where: {
              tenantId,
              productId: { in: productIds },
              quantityRemaining: { gt: 0 },
            },
            orderBy: { producedAt: 'desc' },
          })
        : [];

    const items = products.map((p) => {
      const profile = profileMap.get(p.id);
      const unitsPerCase = profile?.unitsPerCase && profile.unitsPerCase > 0
        ? profile.unitsPerCase
        : 12;

      const variants = p.variants.map((v) => {
        const whRows = balanceByVariant.get(v.id) ?? [];
        const stockOnHand = whRows.reduce((s, r) => s + r.qty, 0);
        const fullCases = Math.floor(stockOnHand / unitsPerCase);
        const looseUnits = stockOnHand % unitsPerCase;
        return {
          variantId: v.id,
          variantName: v.variantName,
          sku: v.sku,
          barcode: v.barcode,
          netQuantity: Number(v.netQuantity),
          mrp: v.mrp ? Number(v.mrp) : null,
          sellingPrice: v.sellingPrice ? Number(v.sellingPrice) : null,
          stockOnHand,
          fullCases,
          looseUnits,
          byWarehouse: whRows.map((r) => ({
            warehouseId: r.warehouseId,
            warehouseName: warehouseMap.get(r.warehouseId) ?? 'Warehouse',
            qty: r.qty,
            fullCases: Math.floor(r.qty / unitsPerCase),
            looseUnits: r.qty % unitsPerCase,
          })),
        };
      });

      const stockOnHand = variants.reduce((s, v) => s + v.stockOnHand, 0);
      const fullCases = Math.floor(stockOnHand / unitsPerCase);
      const looseUnits = stockOnHand % unitsPerCase;

      const productBatches = batches
        .filter((b) => b.productId === p.id)
        .map((b) => {
          const rem = Number(b.quantityRemaining);
          return {
            id: b.id,
            batchNo: b.batchNo,
            quantityRemaining: rem,
            unitCost: b.unitCost ? Number(b.unitCost) : null,
            fullCases: Math.floor(rem / unitsPerCase),
            looseUnits: rem % unitsPerCase,
            producedAt: b.producedAt,
          };
        });

      return {
        productId: p.id,
        code: p.code,
        name: p.name,
        productKind: profile?.productKind ?? ManufactureProductKind.TRADING,
        categoryId: profile?.categoryId ?? null,
        categoryName: profile?.category?.name ?? profile?.categoryLabel ?? null,
        categoryCode: profile?.category?.code ?? null,
        unitsPerCase,
        caseLabelPrefix: profile?.caseLabelPrefix ?? null,
        finishType: profile?.finishType ?? null,
        hsnCode: profile?.hsnCode ?? null,
        mrp: profile?.mrp ? Number(profile.mrp) : null,
        primaryUom: profile?.primaryUom ?? null,
        stockOnHand,
        fullCases,
        looseUnits,
        variants,
        batches: productBatches,
      };
    });

    const totalUnits = items.reduce((s, i) => s + i.stockOnHand, 0);
    const totalCases = items.reduce((s, i) => s + i.fullCases, 0);
    const totalLoose = items.reduce((s, i) => s + i.looseUnits, 0);

    return {
      summary: {
        totalSku: items.length,
        totalUnits,
        totalCases,
        totalLoose,
      },
      warehouses,
      items,
    };
  }

  async listProductCategories(tenantId: string, productKind?: ManufactureProductKind) {
    const categories = await this.prisma.manufactureProductCategory.findMany({
      where: {
        tenantId,
        isActive: true,
        ...(productKind ? { productKind } : {}),
      },
      orderBy: [{ productKind: 'asc' }, { sortOrder: 'asc' }, { name: 'asc' }],
    });
    return { categories };
  }

  async createProductCategory(tenantId: string, dto: CreateMfgCategoryDto) {
    const code = dto.code.trim().toUpperCase().replace(/\s+/g, '-');
    const dup = await this.prisma.manufactureProductCategory.findFirst({
      where: { tenantId, code },
    });
    if (dup) throw new BadRequestException('Category code already exists');

    const category = await this.prisma.manufactureProductCategory.create({
      data: {
        tenantId,
        productKind: dto.productKind,
        code,
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
      },
    });
    return { category };
  }

  async listWaste(tenantId: string, limit = 100) {
    const [manualEntries, tankWastage] = await Promise.all([
      this.prisma.manufactureWasteEntry.findMany({
        where: { tenantId },
        orderBy: { recordedAt: 'desc' },
        take: limit,
      }),
      this.prisma.manufactureTankWastageRequest.findMany({
        where: { tenantId, wastageKg: { gt: 0 } },
        orderBy: { createdAt: 'desc' },
        take: limit,
        include: {
          tank: { select: { id: true, name: true, tankCode: true } },
        },
      }),
    ]);

    const lotIds = tankWastage.map((w) => w.tankLotId).filter(Boolean) as string[];
    const lots = lotIds.length
      ? await this.prisma.manufactureTankLot.findMany({
          where: { id: { in: lotIds } },
          select: {
            id: true,
            lotNo: true,
            sourceProductId: true,
            linkedFinishedProductId: true,
            avgCostPerKg: true,
          },
        })
      : [];
    const lotMap = new Map(lots.map((l) => [l.id, l]));

    const productIds = new Set<string>();
    for (const e of manualEntries) productIds.add(e.productId);
    for (const l of lots) {
      if (l.sourceProductId) productIds.add(l.sourceProductId);
      if (l.linkedFinishedProductId) productIds.add(l.linkedFinishedProductId);
    }

    const products = productIds.size
      ? await this.prisma.tenantProduct.findMany({
          where: { id: { in: [...productIds] } },
          select: { id: true, code: true, name: true },
        })
      : [];
    const productMap = new Map(products.map((p) => [p.id, p]));

    const manualRows = manualEntries.map((e) => ({
      id: e.id,
      source: 'MANUAL' as const,
      wasteType: e.wasteType,
      quantity: Number(e.quantity),
      unit: 'units',
      unitCost: e.unitCost ? Number(e.unitCost) : null,
      totalCost: e.unitCost ? Number(e.quantity) * Number(e.unitCost) : null,
      reason: e.reason,
      recordedAt: e.recordedAt,
      workOrderId: e.workOrderId,
      product: productMap.get(e.productId),
      warehouseId: e.warehouseId,
      tankCode: null as string | null,
      lotNo: null as string | null,
      status: null as string | null,
    }));

    const productionRows = tankWastage.map((w) => {
      const lot = w.tankLotId ? lotMap.get(w.tankLotId) : null;
      const avgCost = lot ? Number(lot.avgCostPerKg) : 0;
      const qty = Number(w.wastageKg);
      const product =
        (lot?.linkedFinishedProductId
          ? productMap.get(lot.linkedFinishedProductId)
          : null) ??
        (lot?.sourceProductId ? productMap.get(lot.sourceProductId) : null);
      return {
        id: w.id,
        source: 'PRODUCTION' as const,
        wasteType: 'PROCESS_LOSS',
        quantity: qty,
        unit: 'kg',
        unitCost: avgCost > 0 ? avgCost : null,
        totalCost: avgCost > 0 ? Math.round(qty * avgCost * 100) / 100 : null,
        reason:
          w.reason ??
          `Tank ${w.tank?.tankCode ?? ''} leftover honey after packing`.trim(),
        recordedAt: w.approvedAt ?? w.createdAt,
        workOrderId: null,
        product: product ?? { name: 'Tank honey wastage', code: 'TANK' },
        warehouseId: null,
        tankCode: w.tank?.tankCode ?? null,
        lotNo: lot?.lotNo ?? null,
        status: w.status,
      };
    });

    const entries = [...manualRows, ...productionRows]
      .sort((a, b) => new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime())
      .slice(0, limit);

    const summary = {
      totalEntries: entries.length,
      manualCount: manualRows.length,
      productionCount: productionRows.length,
      totalKg: productionRows.reduce((s, e) => s + e.quantity, 0),
      totalCost: entries.reduce((s, e) => s + (e.totalCost ?? 0), 0),
    };

    return { entries, summary };
  }

  async recordWaste(tenantId: string, dto: RecordWasteDto, userId?: string) {
    const warehouse = await this.inventory.findWarehouse(tenantId, dto.warehouseId);
    if (!warehouse) throw new NotFoundException('Warehouse not found');

    let variantId = dto.variantId;
    if (!variantId) {
      const variant = await this.prisma.tenantProductVariant.findFirst({
        where: {
          tenantId,
          tenantProductId: dto.productId,
          deletedAt: null,
          isActive: true,
        },
        orderBy: { createdAt: 'asc' },
      });
      if (!variant) throw new BadRequestException('No variant for product');
      variantId = variant.id;
    }

    const onHand = await this.getStockQty(tenantId, dto.warehouseId, variantId);
    if (onHand < dto.quantity) {
      throw new BadRequestException(`Insufficient stock (${onHand} on hand)`);
    }

    const unitCost = await this.getVariantUnitCost(tenantId, dto.warehouseId, variantId);
    const entryDate = new Date();

    await this.inventory.postWasteOut({
      tenantId,
      warehouseId: dto.warehouseId,
      variantId,
      quantityOut: dto.quantity,
      entryDate,
      unitCost,
      notes: dto.reason?.trim() || 'Manual waste entry',
      createdBy: userId,
    });

    const entry = await this.prisma.manufactureWasteEntry.create({
      data: {
        tenantId,
        workOrderId: dto.workOrderId ?? null,
        productId: dto.productId,
        variantId,
        warehouseId: dto.warehouseId,
        wasteType: dto.wasteType,
        quantity: dto.quantity,
        unitCost,
        reason: dto.reason?.trim() ?? null,
        createdBy: userId,
      },
    });

    return { entry };
  }

  private async getVariantUnitCost(tenantId: string, warehouseId: string, variantId: string) {
    const last = await this.prisma.stockLedgerEntry.findFirst({
      where: {
        tenantId,
        warehouseId,
        tenantProductVariantId: variantId,
        unitCost: { not: null },
        entryType: {
          in: [StockEntryType.PURCHASE, StockEntryType.OPENING, StockEntryType.PRODUCTION_IN],
        },
      },
      orderBy: { entryDate: 'desc' },
    });
    return last ? Number(last.unitCost) : 0;
  }

  private async getStockQty(tenantId: string, warehouseId: string, variantId: string) {
    const bal = await this.prisma.stockBalance.findUnique({
      where: {
        tenantId_warehouseId_tenantProductVariantId: {
          tenantId,
          warehouseId,
          tenantProductVariantId: variantId,
        },
      },
    });
    return Number(bal?.quantityOnHand ?? 0);
  }

  private mapCasePackRow(row: {
    id: string;
    caseName: string;
    heightCm: unknown;
    breadthCm: unknown;
    lengthCm: unknown;
    unitsPerCase: number;
    labelPrefix?: string | null;
    isDefault: boolean;
    sortOrder: number;
  }): MfgCasePackView {
    return {
      id: row.id,
      caseName: row.caseName,
      heightCm: row.heightCm != null ? Number(row.heightCm) : null,
      breadthCm: row.breadthCm != null ? Number(row.breadthCm) : null,
      lengthCm: row.lengthCm != null ? Number(row.lengthCm) : null,
      unitsPerCase: row.unitsPerCase,
      labelPrefix: row.labelPrefix?.trim() || null,
      isDefault: row.isDefault,
      sortOrder: row.sortOrder,
    };
  }

  private async fetchCasePacksByVariantIds(tenantId: string, variantIds: string[]) {
    const map = new Map<string, MfgCasePackView[]>();
    if (!variantIds.length) return map;
    const rows = await this.prisma.manufactureVariantCasePack.findMany({
      where: { tenantId, tenantProductVariantId: { in: variantIds } },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
    for (const row of rows) {
      const list = map.get(row.tenantProductVariantId) ?? [];
      list.push(this.mapCasePackRow(row));
      map.set(row.tenantProductVariantId, list);
    }
    return map;
  }

  private async replaceVariantCasePacks(
    tenantId: string,
    variantId: string,
    packs: VariantCasePackDto[],
    variantLabelPrefix?: string,
  ) {
    await this.prisma.manufactureVariantCasePack.deleteMany({
      where: { tenantId, tenantProductVariantId: variantId },
    });
    if (!packs.length) return [] as MfgCasePackView[];

    const hasDefault = packs.some((p) => p.isDefault);
    const created = await this.prisma.$transaction(
      packs.map((pack, idx) =>
        this.prisma.manufactureVariantCasePack.create({
          data: {
            tenantId,
            tenantProductVariantId: variantId,
            caseName: pack.caseName.trim(),
            heightCm: pack.heightCm ?? null,
            breadthCm: pack.breadthCm ?? null,
            lengthCm: pack.lengthCm ?? null,
            unitsPerCase: pack.unitsPerCase,
            labelPrefix: variantLabelPrefix?.trim() || null,
            sortOrder: idx,
            isDefault: pack.isDefault ?? (!hasDefault && idx === 0),
          },
        }),
      ),
    );
    return created.map((r) => this.mapCasePackRow(r));
  }

  private async resolveUomByCode(code: string) {
    const normalized = code.trim().toUpperCase() === 'GMS' ? 'GM' : code.trim().toUpperCase();
    const uom = await this.prisma.unitOfMeasure.findFirst({
      where: { code: normalized, deletedAt: null, isActive: true },
    });
    if (!uom) {
      throw new BadRequestException(`UOM "${code}" not found — run db:seed`);
    }
    return uom;
  }

  private async assertVariant(tenantId: string, productId: string, variantId: string) {
    const variant = await this.prisma.tenantProductVariant.findFirst({
      where: { id: variantId, tenantId, tenantProductId: productId, deletedAt: null },
    });
    if (!variant) throw new NotFoundException('Variant not found');
    return variant;
  }
}
