import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../common/prisma/prisma.service';

@Injectable()
export class GstRepository {
  constructor(private readonly prisma: PrismaService) {}

  private notDeleted = { deletedAt: null };

  create(data: {
    code: string;
    percentage: number;
    description?: string;
    isActive?: boolean;
    createdBy?: string;
  }) {
    return this.prisma.gstRate.create({ data });
  }

  findMany(skip: number, take: number, search?: string) {
    return this.prisma.gstRate.findMany({
      where: {
        ...this.notDeleted,
        ...(search && {
          OR: [
            { code: { contains: search, mode: 'insensitive' } },
            { description: { contains: search, mode: 'insensitive' } },
          ],
        }),
      },
      skip,
      take,
      orderBy: { percentage: 'asc' },
    });
  }

  count(search?: string) {
    return this.prisma.gstRate.count({
      where: {
        ...this.notDeleted,
        ...(search && {
          OR: [
            { code: { contains: search, mode: 'insensitive' } },
            { description: { contains: search, mode: 'insensitive' } },
          ],
        }),
      },
    });
  }

  findById(id: string) {
    return this.prisma.gstRate.findFirst({ where: { id, ...this.notDeleted } });
  }

  findByCode(code: string) {
    return this.prisma.gstRate.findFirst({ where: { code, ...this.notDeleted } });
  }

  update(id: string, data: object, updatedBy?: string) {
    return this.prisma.gstRate.update({ where: { id }, data: { ...data, updatedBy } });
  }

  softDelete(id: string, updatedBy?: string) {
    return this.prisma.gstRate.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false, updatedBy },
    });
  }
}
