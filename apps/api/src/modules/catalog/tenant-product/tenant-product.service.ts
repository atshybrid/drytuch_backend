import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { Prisma } from '@gumasta/database';
import { parsePagination } from '@gumasta/common';
import { TenantContext } from '@gumasta/types';
import { TenantProductRepository } from './repositories/tenant-product.repository';
import { UomRepository } from '../../master/uom/repositories/uom.repository';
import { BrandRepository } from '../../master/brand/repositories/brand.repository';
import { CategoryRepository } from '../../master/category/repositories/category.repository';
import { GstRepository } from '../../master/gst/repositories/gst.repository';
import { HsnRepository } from '../../master/hsn/repositories/hsn.repository';
import {
  CreateTenantProductDto,
  UpdateTenantProductDto,
  ImportTenantProductDto,
  TenantProductVariantDto,
  UpdateTenantProductVariantDto,
  TenantProductSearchQueryDto,
} from './dto/tenant-product.dto';
import { BrandService } from '../../master/brand/brand.service';
import { GstService } from '../../master/gst/gst.service';
import { UomService } from '../../master/uom/uom.service';
import { CategoryService } from '../../master/category/category.service';
import { AuthenticatedUser } from '@gumasta/types';

type VariantCreateInput = Omit<
  Prisma.TenantProductVariantUncheckedCreateWithoutTenantProductInput,
  'tenantId'
>;

@Injectable()
export class TenantProductService {
  constructor(
    private readonly tenantProductRepository: TenantProductRepository,
    private readonly uomRepository: UomRepository,
    private readonly brandRepository: BrandRepository,
    private readonly categoryRepository: CategoryRepository,
    private readonly gstRepository: GstRepository,
    private readonly hsnRepository: HsnRepository,
    private readonly brandService: BrandService,
    private readonly gstService: GstService,
    private readonly uomService: UomService,
    private readonly categoryService: CategoryService,
  ) {}

  async create(ctx: TenantContext, dto: CreateTenantProductDto, createdBy?: string) {
    const code = dto.code.toUpperCase();
    const existing = await this.tenantProductRepository.findByCode(ctx.tenantId, code);
    if (existing) throw new ConflictException('Product code already exists in your catalog');

    await this.validateMasterRefs(dto.brandId, dto.categoryId, dto.gstRateId, dto.hsnId);
    if (dto.variants?.length) {
      for (const v of dto.variants) {
        await this.validateVariant(v, ctx.tenantId);
      }
    }

    const productData: Omit<Prisma.TenantProductUncheckedCreateInput, 'tenantId' | 'variants'> = {
      code,
      name: dto.name,
      description: dto.description,
      imageUrl: dto.imageUrl,
      isActive: dto.isActive ?? true,
      createdBy,
      brandId: dto.brandId,
      categoryId: dto.categoryId,
      gstRateId: dto.gstRateId,
      hsnId: dto.hsnId,
      attributes: dto.attributes as Prisma.InputJsonValue | undefined,
      searchAliases: dto.searchAliases ?? [],
    };

    const variants = (dto.variants ?? []).map((v) =>
      this.mapVariantInput(v, ctx.tenantId, createdBy),
    );

    return this.tenantProductRepository.createWithVariants(ctx.tenantId, productData, variants);
  }

  async importFromGlobal(ctx: TenantContext, dto: ImportTenantProductDto, createdBy?: string) {
    const globalProduct = await this.tenantProductRepository.findGlobalProduct(dto.globalProductId);
    if (!globalProduct) {
      throw new NotFoundException('Approved global product not found');
    }

    const existing = await this.tenantProductRepository.findExistingImport(
      ctx.tenantId,
      dto.globalProductId,
    );
    if (existing) {
      throw new ConflictException('This global product is already in your tenant catalog');
    }

    const selectedVariants = dto.globalVariantIds?.length
      ? globalProduct.variants.filter((v) => dto.globalVariantIds!.includes(v.id))
      : globalProduct.variants;

    if (!selectedVariants.length) {
      throw new BadRequestException('No variants selected for import');
    }

    const code = (dto.code ?? globalProduct.code).toUpperCase();
    const codeExists = await this.tenantProductRepository.findByCode(ctx.tenantId, code);
    if (codeExists) throw new ConflictException('Product code already exists in your catalog');

    const productData: Omit<Prisma.TenantProductUncheckedCreateInput, 'tenantId' | 'variants'> = {
      code,
      name: dto.name ?? globalProduct.name,
      description: globalProduct.description ?? undefined,
      imageUrl: globalProduct.imageUrl ?? undefined,
      isActive: true,
      createdBy,
      globalProductId: globalProduct.id,
      brandId: globalProduct.brandId,
      categoryId: globalProduct.categoryId,
      gstRateId: globalProduct.gstRateId,
      hsnId: globalProduct.hsnId ?? undefined,
    };

    const variants = selectedVariants.map((gv) => ({
      variantName: gv.variantName,
      sku: gv.sku ?? undefined,
      barcode: gv.barcode ?? undefined,
      cartonBarcode: gv.cartonBarcode ?? undefined,
      baseUomId: gv.baseUomId,
      cartonUomId: gv.cartonUomId ?? undefined,
      netQuantity: gv.netQuantity,
      unitsPerCarton: gv.unitsPerCarton ?? undefined,
      isActive: gv.isActive,
      createdBy,
      globalVariantId: gv.id,
    }));

    return this.tenantProductRepository.createWithVariants(ctx.tenantId, productData, variants);
  }

  async findAll(ctx: TenantContext, query: TenantProductSearchQueryDto) {
    const { page, limit, skip } = parsePagination(query.page, query.limit);
    const [data, total] = await Promise.all([
      this.tenantProductRepository.findMany(
        ctx.tenantId,
        skip,
        limit,
        query.search,
        query.barcode,
      ),
      this.tenantProductRepository.count(ctx.tenantId, query.search, query.barcode),
    ]);
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async findOne(ctx: TenantContext, id: string) {
    const product = await this.tenantProductRepository.findById(ctx.tenantId, id);
    if (!product) throw new NotFoundException('Tenant product not found');
    return product;
  }

  async findByBarcode(ctx: TenantContext, barcode: string) {
    const variant = await this.tenantProductRepository.findVariantByBarcode(
      ctx.tenantId,
      barcode,
    );
    if (!variant) throw new NotFoundException('No item found for this barcode');
    const scannedAsCarton = variant.cartonBarcode === barcode;
    return {
      ...variant,
      scannedAsCarton,
      effectiveQuantityMultiplier: scannedAsCarton
        ? Number(variant.unitsPerCarton ?? 1)
        : Number(variant.netQuantity),
    };
  }

  async getBillingIndex(ctx: TenantContext, since?: string) {
    const sinceDate = since ? new Date(since) : undefined;
    const [variants, meta] = await Promise.all([
      this.tenantProductRepository.findBillingVariants(ctx.tenantId, sinceDate),
      this.tenantProductRepository.billingIndexMeta(ctx.tenantId),
    ]);

    const syncedAt = new Date().toISOString();
    const version = meta._max.updatedAt
      ? Math.floor(meta._max.updatedAt.getTime() / 1000)
      : 0;

    return {
      syncedAt,
      version,
      totalVariants: meta._count,
      delta: Boolean(sinceDate),
      variants: variants.map((v) => ({
        variantId: v.id,
        productId: v.tenantProduct.id,
        displayName: `${v.tenantProduct.name} ${v.variantName}`.trim(),
        barcode: v.barcode,
        cartonBarcode: v.cartonBarcode,
        sellingPrice: v.sellingPrice ? Number(v.sellingPrice) : null,
        mrp: v.mrp ? Number(v.mrp) : null,
        uom: v.baseUom.symbol ?? v.baseUom.code,
        aliases: v.tenantProduct.searchAliases ?? [],
      })),
    };
  }

  async updateAliases(
    ctx: TenantContext,
    productId: string,
    searchAliases: string[],
    updatedBy?: string,
  ) {
    await this.findOne(ctx, productId);
    await this.tenantProductRepository.updateSearchAliases(
      ctx.tenantId,
      productId,
      searchAliases,
      updatedBy,
    );
    return this.findOne(ctx, productId);
  }

  async update(
    ctx: TenantContext,
    id: string,
    dto: UpdateTenantProductDto,
    updatedBy?: string,
  ) {
    await this.findOne(ctx, id);
    await this.validateMasterRefs(dto.brandId, dto.categoryId, dto.gstRateId, dto.hsnId);

    const data: Prisma.TenantProductUpdateInput = {
      ...(dto.name !== undefined && { name: dto.name }),
      ...(dto.description !== undefined && { description: dto.description }),
      ...(dto.imageUrl !== undefined && { imageUrl: dto.imageUrl }),
      ...(dto.isActive !== undefined && { isActive: dto.isActive }),
      ...(dto.attributes !== undefined && {
        attributes: dto.attributes as Prisma.InputJsonValue,
      }),
      ...(dto.searchAliases !== undefined && { searchAliases: dto.searchAliases }),
      updatedBy,
      ...(dto.brandId !== undefined && { brand: { connect: { id: dto.brandId } } }),
      ...(dto.categoryId !== undefined && { category: { connect: { id: dto.categoryId } } }),
      ...(dto.gstRateId !== undefined && { gstRate: { connect: { id: dto.gstRateId } } }),
      ...(dto.hsnId !== undefined && { hsn: { connect: { id: dto.hsnId } } }),
    };

    return this.tenantProductRepository.update(ctx.tenantId, id, data);
  }

  async getLookups(user: AuthenticatedUser) {
    const lookupLimit = 200;
    const [brands, gstRates, uoms, categories] = await Promise.all([
      this.brandService.findAll({ page: 1, limit: lookupLimit }),
      this.gstService.findAll({ page: 1, limit: lookupLimit }),
      this.uomService.findAll({ page: 1, limit: lookupLimit }),
      this.categoryService.findTree(undefined, undefined, user),
    ]);

    return {
      brands: brands.data.map((b) => ({ id: b.id, code: b.code, name: b.name })),
      gstRates: gstRates.data.map((g) => ({
        id: g.id,
        code: g.code,
        percentage: Number(g.percentage),
        description: g.description,
      })),
      uoms: uoms.data.map((u) => ({
        id: u.id,
        code: u.code,
        name: u.name,
        symbol: u.symbol,
        type: u.type,
      })),
      categories,
    };
  }

  async remove(ctx: TenantContext, id: string, updatedBy?: string) {
    await this.findOne(ctx, id);
    return this.tenantProductRepository.softDelete(ctx.tenantId, id, updatedBy);
  }

  async addVariant(
    ctx: TenantContext,
    productId: string,
    dto: TenantProductVariantDto,
    createdBy?: string,
  ) {
    await this.findOne(ctx, productId);
    await this.validateVariant(dto, ctx.tenantId);
    return this.tenantProductRepository.addVariant(
      ctx.tenantId,
      productId,
      this.mapVariantInput(dto, ctx.tenantId, createdBy),
    );
  }

  async updateVariant(
    ctx: TenantContext,
    productId: string,
    variantId: string,
    dto: UpdateTenantProductVariantDto,
    updatedBy?: string,
  ) {
    const variant = await this.tenantProductRepository.findVariantById(
      ctx.tenantId,
      productId,
      variantId,
    );
    if (!variant) throw new NotFoundException('Variant not found');

    if (dto.barcode && dto.barcode !== variant.barcode) {
      const hit = await this.tenantProductRepository.findVariantByBarcode(ctx.tenantId, dto.barcode);
      if (hit && hit.id !== variantId) {
        throw new ConflictException(`Barcode ${dto.barcode} already used in your catalog`);
      }
    }
    if (dto.cartonBarcode && dto.cartonBarcode !== variant.cartonBarcode) {
      const hit = await this.tenantProductRepository.findVariantByBarcode(
        ctx.tenantId,
        dto.cartonBarcode,
      );
      if (hit && hit.id !== variantId) {
        throw new ConflictException(`Carton barcode ${dto.cartonBarcode} already used`);
      }
    }

    return this.tenantProductRepository.updateVariant(ctx.tenantId, productId, variantId, {
      ...(dto.mrp !== undefined && { mrp: dto.mrp }),
      ...(dto.sellingPrice !== undefined && { sellingPrice: dto.sellingPrice }),
      ...(dto.barcode !== undefined && { barcode: dto.barcode }),
      ...(dto.cartonBarcode !== undefined && { cartonBarcode: dto.cartonBarcode }),
      ...(dto.isActive !== undefined && { isActive: dto.isActive }),
      updatedBy,
    });
  }

  private mapVariantInput(
    dto: TenantProductVariantDto,
    _tenantId: string,
    createdBy?: string,
  ): VariantCreateInput {
    return {
      variantName: dto.variantName,
      sku: dto.sku,
      barcode: dto.barcode,
      cartonBarcode: dto.cartonBarcode,
      baseUomId: dto.baseUomId,
      cartonUomId: dto.cartonUomId,
      netQuantity: dto.netQuantity,
      unitsPerCarton: dto.unitsPerCarton,
      mrp: dto.mrp,
      sellingPrice: dto.sellingPrice,
      isActive: dto.isActive ?? true,
      createdBy,
    };
  }

  private async validateVariant(dto: TenantProductVariantDto, tenantId: string) {
    const uom = await this.uomRepository.findById(dto.baseUomId);
    if (!uom) throw new NotFoundException('Base UOM not found');

    if (dto.unitsPerCarton && !dto.cartonUomId) {
      throw new BadRequestException('cartonUomId is required when unitsPerCarton is set');
    }
    if (dto.cartonUomId) {
      const cartonUom = await this.uomRepository.findById(dto.cartonUomId);
      if (!cartonUom) throw new NotFoundException('Carton UOM not found');
    }
    if (dto.cartonBarcode || dto.unitsPerCarton) {
      if (!dto.unitsPerCarton) {
        throw new BadRequestException('unitsPerCarton is required for carton packing');
      }
    }

    if (dto.barcode) {
      const hit = await this.tenantProductRepository.findVariantByBarcode(tenantId, dto.barcode);
      if (hit) throw new ConflictException(`Barcode ${dto.barcode} already used in your catalog`);
    }
    if (dto.cartonBarcode) {
      const hit = await this.tenantProductRepository.findVariantByBarcode(
        tenantId,
        dto.cartonBarcode,
      );
      if (hit) {
        throw new ConflictException(`Carton barcode ${dto.cartonBarcode} already used in your catalog`);
      }
    }
  }

  private async validateMasterRefs(
    brandId?: string,
    categoryId?: string,
    gstRateId?: string,
    hsnId?: string,
  ) {
    if (brandId) {
      const brand = await this.brandRepository.findById(brandId);
      if (!brand) throw new NotFoundException('Brand not found');
    }
    if (categoryId) {
      const category = await this.categoryRepository.findById(categoryId);
      if (!category) throw new NotFoundException('Category not found');
    }
    if (gstRateId) {
      const gst = await this.gstRepository.findById(gstRateId);
      if (!gst) throw new NotFoundException('GST rate not found');
    }
    if (hsnId) {
      const hsn = await this.hsnRepository.findById(hsnId);
      if (!hsn) throw new NotFoundException('HSN code not found');
    }
  }
}
