import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../common/prisma/prisma.service';

@Injectable()
export class BrandRepository {
  constructor(private readonly prisma: PrismaService) {}

  private notDeleted = { deletedAt: null };

  create(data: {
    code: string;
    name: string;
    description?: string;
    isActive?: boolean;
    createdBy?: string;
  }) {
    return this.prisma.brand.create({ data });
  }

  async linkIndustry(brandId: string, industryId: string, createdBy?: string) {
    return this.prisma.industryBrand.upsert({
      where: {
        industryId_brandId: { industryId, brandId },
      },
      create: { brandId, industryId, createdBy },
      update: {},
    });
  }

  async unlinkIndustry(brandId: string, industryId: string) {
    return this.prisma.industryBrand.deleteMany({
      where: { brandId, industryId },
    });
  }

  findMany(
    skip: number,
    take: number,
    search?: string,
    industryCode?: string,
  ) {
    return this.prisma.brand.findMany({
      where: {
        ...this.notDeleted,
        ...(industryCode
          ? {
              industryBrands: {
                some: { industry: { code: industryCode, deletedAt: null } },
              },
            }
          : {}),
        ...(search && {
          OR: [
            { name: { contains: search, mode: 'insensitive' } },
            { code: { contains: search, mode: 'insensitive' } },
          ],
        }),
      },
      include: {
        industryBrands: {
          include: { industry: { select: { id: true, code: true, name: true } } },
        },
      },
      skip,
      take,
      orderBy: { name: 'asc' },
    });
  }

  count(search?: string, industryCode?: string) {
    return this.prisma.brand.count({
      where: {
        ...this.notDeleted,
        ...(industryCode
          ? {
              industryBrands: {
                some: { industry: { code: industryCode, deletedAt: null } },
              },
            }
          : {}),
        ...(search && {
          OR: [
            { name: { contains: search, mode: 'insensitive' } },
            { code: { contains: search, mode: 'insensitive' } },
          ],
        }),
      },
    });
  }

  findById(id: string) {
    return this.prisma.brand.findFirst({
      where: { id, ...this.notDeleted },
      include: {
        industryBrands: {
          include: { industry: { select: { id: true, code: true, name: true } } },
        },
      },
    });
  }

  findByCode(code: string) {
    return this.prisma.brand.findFirst({ where: { code, ...this.notDeleted } });
  }

  update(id: string, data: object, updatedBy?: string) {
    return this.prisma.brand.update({ where: { id }, data: { ...data, updatedBy } });
  }

  softDelete(id: string, updatedBy?: string) {
    return this.prisma.brand.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false, updatedBy },
    });
  }
}
