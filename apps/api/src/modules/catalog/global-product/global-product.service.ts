import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { ProductApprovalStatus, Prisma } from '@gumasta/database';
import { parsePagination, slugify, normalizeSearchText } from '@gumasta/common';
import { GlobalProductRepository } from './repositories/global-product.repository';
import { BrandRepository } from '../../master/brand/repositories/brand.repository';
import { CategoryRepository } from '../../master/category/repositories/category.repository';
import { GstRepository } from '../../master/gst/repositories/gst.repository';
import { HsnRepository } from '../../master/hsn/repositories/hsn.repository';
import { UomRepository } from '../../master/uom/repositories/uom.repository';
import {
  CreateGlobalProductDto,
  UpdateGlobalProductDto,
  GlobalProductSearchDto,
  AddAliasDto,
  GlobalProductVariantDto,
  GlobalProductImageDto,
} from './dto/global-product.dto';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';
import { createHash } from 'crypto';

@Injectable()
export class GlobalProductService {
  constructor(
    private readonly globalProductRepository: GlobalProductRepository,
    private readonly brandRepository: BrandRepository,
    private readonly categoryRepository: CategoryRepository,
    private readonly gstRepository: GstRepository,
    private readonly hsnRepository: HsnRepository,
    private readonly uomRepository: UomRepository,
  ) {}

  async create(dto: CreateGlobalProductDto, createdBy?: string, autoApprove = true) {
    const code = dto.code.toUpperCase();
    const existing = await this.globalProductRepository.findByCode(code);
    if (existing) throw new ConflictException('Product code already exists');

    const slug = slugify(dto.name);
    const slugExists = await this.globalProductRepository.findBySlug(slug);
    if (slugExists) throw new ConflictException('Product slug already exists');

    await this.validateReferences(dto.brandId, dto.categoryId, dto.gstRateId, dto.hsnId);
    if (dto.variants?.length) {
      for (const v of dto.variants) {
        const uom = await this.uomRepository.findById(v.baseUomId);
        if (!uom) throw new NotFoundException(`UOM ${v.baseUomId} not found`);
      }
    }

    const duplicateHash = this.computeDuplicateHash(dto.name, dto.brandId);

    return this.globalProductRepository.createWithRelations({
      product: {
        code,
        name: dto.name,
        slug,
        brand: { connect: { id: dto.brandId } },
        category: { connect: { id: dto.categoryId } },
        gstRate: { connect: { id: dto.gstRateId } },
        ...(dto.hsnId && { hsn: { connect: { id: dto.hsnId } } }),
        description: dto.description,
        imageUrl: dto.imageUrl,
        isActive: dto.isActive ?? true,
        isApproved: autoApprove,
        approvalStatus: autoApprove
          ? ProductApprovalStatus.APPROVED
          : ProductApprovalStatus.PENDING,
        ...(autoApprove && { approvedBy: createdBy, approvedAt: new Date() }),
        duplicateHash,
        searchKeywords: dto.aliases?.map((a) => a.alias) ?? [],
        createdBy,
      },
      aliases: dto.aliases?.map((a) => ({
        alias: a.alias,
        normalizedAlias: normalizeSearchText(a.alias),
        language: a.language,
        createdBy,
      })),
      variants: dto.variants?.map((v) => ({
        variantName: v.variantName,
        sku: v.sku,
        barcode: v.barcode,
        cartonBarcode: v.cartonBarcode,
        baseUomId: v.baseUomId,
        cartonUomId: v.cartonUomId,
        netQuantity: v.netQuantity,
        unitsPerCarton: v.unitsPerCarton,
        weight: v.weight,
        dimensions: v.dimensions as Prisma.InputJsonValue | undefined,
        createdBy,
      })),
      images: dto.images?.map((img) => ({
        imageUrl: img.imageUrl,
        sortOrder: img.sortOrder,
        createdBy,
      })),
    });
  }

  async findAll(
    query: PaginationQueryDto & { industryCode?: string },
    approvalStatus?: ProductApprovalStatus,
  ) {
    const { page, limit, skip } = parsePagination(query.page, query.limit);
    const [data, total] = await Promise.all([
      this.globalProductRepository.findMany(
        skip,
        limit,
        query.search,
        approvalStatus,
        query.industryCode,
      ),
      this.globalProductRepository.count(query.search, approvalStatus, query.industryCode),
    ]);
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async search(dto: GlobalProductSearchDto) {
    const limit = Math.min(dto.limit ?? 20, 50);
    const results = await this.globalProductRepository.search(
      dto.q,
      limit,
      dto.approvalStatus,
      dto.industryCode,
    );
    type SearchResult = Awaited<ReturnType<GlobalProductRepository['search']>>[number];
    return results.map((product: SearchResult) => ({
      product: {
        id: product.id,
        code: product.code,
        name: product.name,
        slug: product.slug,
        description: product.description,
        imageUrl: product.imageUrl,
        isApproved: product.isApproved,
        approvalStatus: product.approvalStatus,
      },
      brand: product.brand,
      category: product.category,
      industry: product.industry,
      variants: product.variants,
      aliases: product.aliases,
      images: product.images,
      gstRate: product.gstRate,
      hsn: product.hsn,
    }));
  }

  async findOne(id: string) {
    const product = await this.globalProductRepository.findById(id);
    if (!product) throw new NotFoundException('Global product not found');
    return product;
  }

  async update(id: string, dto: UpdateGlobalProductDto, updatedBy?: string) {
    const product = await this.findOne(id);
    if (dto.brandId || dto.categoryId || dto.gstRateId || dto.hsnId) {
      await this.validateReferences(
        dto.brandId ?? product.brandId,
        dto.categoryId ?? product.categoryId,
        dto.gstRateId ?? product.gstRateId,
        dto.hsnId ?? product.hsnId ?? undefined,
      );
    }
    return this.globalProductRepository.update(id, dto, updatedBy);
  }

  async remove(id: string, updatedBy?: string) {
    await this.findOne(id);
    return this.globalProductRepository.softDelete(id, updatedBy);
  }

  async approve(id: string, approvedBy: string) {
    const product = await this.findOne(id);
    if (product.approvalStatus === ProductApprovalStatus.APPROVED) {
      throw new BadRequestException('Product is already approved');
    }
    return this.globalProductRepository.approve(id, approvedBy);
  }

  async reject(id: string, reason: string, rejectedBy: string) {
    await this.findOne(id);
    return this.globalProductRepository.reject(id, reason, rejectedBy);
  }

  async addAlias(id: string, dto: AddAliasDto, createdBy?: string) {
    await this.findOne(id);
    return this.globalProductRepository.addAlias(
      id,
      dto.alias,
      normalizeSearchText(dto.alias),
      dto.language,
      createdBy,
    );
  }

  async addVariant(id: string, dto: GlobalProductVariantDto, createdBy?: string) {
    await this.findOne(id);
    const uom = await this.uomRepository.findById(dto.baseUomId);
    if (!uom) throw new NotFoundException('UOM not found');
    return this.globalProductRepository.addVariant({
      globalProductId: id,
      variantName: dto.variantName,
      sku: dto.sku,
      barcode: dto.barcode,
      cartonBarcode: dto.cartonBarcode,
      baseUomId: dto.baseUomId,
      cartonUomId: dto.cartonUomId,
      netQuantity: dto.netQuantity,
      unitsPerCarton: dto.unitsPerCarton,
      weight: dto.weight,
      dimensions: dto.dimensions as Prisma.InputJsonValue | undefined,
      createdBy,
    });
  }

  async addImage(id: string, dto: GlobalProductImageDto, createdBy?: string) {
    await this.findOne(id);
    return this.globalProductRepository.addImage(
      id,
      dto.imageUrl,
      dto.sortOrder ?? 0,
      createdBy,
    );
  }

  async findPending(query: PaginationQueryDto) {
    return this.findAll(query, ProductApprovalStatus.PENDING);
  }

  private async validateReferences(
    brandId: string,
    categoryId: string,
    gstRateId: string,
    hsnId?: string,
  ) {
    const [brand, category, gstRate] = await Promise.all([
      this.brandRepository.findById(brandId),
      this.categoryRepository.findById(categoryId),
      this.gstRepository.findById(gstRateId),
    ]);
    if (!brand) throw new NotFoundException('Brand not found');
    if (!category) throw new NotFoundException('Category not found');
    if (!gstRate) throw new NotFoundException('GST rate not found');
    if (hsnId) {
      const hsn = await this.hsnRepository.findById(hsnId);
      if (!hsn) throw new NotFoundException('HSN code not found');
    }
  }

  private computeDuplicateHash(name: string, brandId: string): string {
    return createHash('sha256')
      .update(`${normalizeSearchText(name)}:${brandId}`)
      .digest('hex');
  }
}
