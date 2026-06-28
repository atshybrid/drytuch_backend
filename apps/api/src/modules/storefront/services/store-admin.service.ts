import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { AdminCategoryDto, AdminProductDto } from '../dto/storefront.dto';
import { slugify } from '../utils/storefront.utils';
import { StorefrontTenantService } from './storefront-tenant.service';

@Injectable()
export class StoreAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: StorefrontTenantService,
  ) {}

  async createProduct(dto: AdminProductDto) {
    const tenantId = await this.tenant.getTenantId();
    const slug = slugify(dto.name);

    const product = await this.prisma.storeProduct.create({
      data: {
        tenantId,
        categoryId: dto.categoryId,
        name: dto.name,
        slug,
        description: dto.description,
        price: dto.price,
        compareAt: dto.compareAt,
        weight: dto.weight,
        unit: dto.unit,
        stock: dto.stock ?? 0,
        image: dto.image,
        featured: dto.featured ?? false,
        active: dto.active ?? true,
      },
      include: { category: { select: { name: true, slug: true } } },
    });

    return { product };
  }

  async updateProduct(id: string, dto: Partial<AdminProductDto>) {
    const tenantId = await this.tenant.getTenantId();
    const existing = await this.prisma.storeProduct.findFirst({
      where: { id, tenantId },
    });
    if (!existing) throw new NotFoundException('Product not found');

    const product = await this.prisma.storeProduct.update({
      where: { id },
      data: {
        ...(dto.name != null ? { name: dto.name, slug: slugify(dto.name) } : {}),
        ...(dto.categoryId != null ? { categoryId: dto.categoryId } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.price != null ? { price: dto.price } : {}),
        ...(dto.compareAt !== undefined ? { compareAt: dto.compareAt } : {}),
        ...(dto.weight !== undefined ? { weight: dto.weight } : {}),
        ...(dto.unit !== undefined ? { unit: dto.unit } : {}),
        ...(dto.stock != null ? { stock: dto.stock } : {}),
        ...(dto.image !== undefined ? { image: dto.image } : {}),
        ...(dto.featured != null ? { featured: dto.featured } : {}),
        ...(dto.active != null ? { active: dto.active } : {}),
      },
      include: { category: { select: { name: true, slug: true } } },
    });

    return { product };
  }

  async deactivateProduct(id: string) {
    const tenantId = await this.tenant.getTenantId();
    await this.prisma.storeProduct.updateMany({
      where: { id, tenantId },
      data: { active: false },
    });
    return { message: 'Product deactivated' };
  }

  async createCategory(dto: AdminCategoryDto) {
    const tenantId = await this.tenant.getTenantId();
    const slug = slugify(dto.name);

    const category = await this.prisma.storeCategory.create({
      data: {
        tenantId,
        name: dto.name,
        slug,
        description: dto.description,
        image: dto.image,
        sortOrder: dto.sortOrder ?? 0,
      },
    });

    return { category };
  }

  async updateCategory(id: string, dto: Partial<AdminCategoryDto>) {
    const tenantId = await this.tenant.getTenantId();
    const existing = await this.prisma.storeCategory.findFirst({
      where: { id, tenantId },
    });
    if (!existing) throw new NotFoundException('Category not found');

    const category = await this.prisma.storeCategory.update({
      where: { id },
      data: {
        ...(dto.name != null ? { name: dto.name, slug: slugify(dto.name) } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.image !== undefined ? { image: dto.image } : {}),
        ...(dto.sortOrder != null ? { sortOrder: dto.sortOrder } : {}),
      },
    });

    return { category };
  }
}
