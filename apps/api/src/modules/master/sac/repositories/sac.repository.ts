import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../common/prisma/prisma.service';

@Injectable()
export class SacRepository {
  constructor(private readonly prisma: PrismaService) {}

  private notDeleted = { deletedAt: null };

  create(data: {
    code: string;
    description: string;
    gstRateId: string;
    isActive?: boolean;
    createdBy?: string;
  }) {
    return this.prisma.sacCode.create({ data });
  }

  findMany(skip: number, take: number, search?: string) {
    return this.prisma.sacCode.findMany({
      where: {
        ...this.notDeleted,
        ...(search && {
          OR: [
            { code: { contains: search, mode: 'insensitive' } },
            { description: { contains: search, mode: 'insensitive' } },
          ],
        }),
      },
      include: { gstRate: true },
      skip,
      take,
      orderBy: { code: 'asc' },
    });
  }

  count(search?: string) {
    return this.prisma.sacCode.count({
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
    return this.prisma.sacCode.findFirst({
      where: { id, ...this.notDeleted },
      include: { gstRate: true },
    });
  }

  findByCode(code: string) {
    return this.prisma.sacCode.findFirst({
      where: { code, ...this.notDeleted },
      include: { gstRate: true },
    });
  }

  update(id: string, data: object, updatedBy?: string) {
    return this.prisma.sacCode.update({
      where: { id },
      data: { ...data, updatedBy },
    });
  }

  softDelete(id: string, updatedBy?: string) {
    return this.prisma.sacCode.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false, updatedBy },
    });
  }
}
