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

  findMany(skip: number, take: number, search?: string) {
    return this.prisma.brand.findMany({
      where: {
        ...this.notDeleted,
        ...(search && {
          OR: [
            { name: { contains: search, mode: 'insensitive' } },
            { code: { contains: search, mode: 'insensitive' } },
          ],
        }),
      },
      skip,
      take,
      orderBy: { name: 'asc' },
    });
  }

  count(search?: string) {
    return this.prisma.brand.count({
      where: {
        ...this.notDeleted,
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
    return this.prisma.brand.findFirst({ where: { id, ...this.notDeleted } });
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
