import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../common/prisma/prisma.service';

@Injectable()
export class UomRepository {
  constructor(private readonly prisma: PrismaService) {}

  private notDeleted = { deletedAt: null };

  create(data: {
    code: string;
    name: string;
    symbol: string;
    type: 'WEIGHT' | 'VOLUME' | 'COUNT' | 'LENGTH' | 'AREA';
    isActive?: boolean;
    createdBy?: string;
  }) {
    return this.prisma.unitOfMeasure.create({ data });
  }

  findMany(skip: number, take: number, search?: string) {
    return this.prisma.unitOfMeasure.findMany({
      where: {
        ...this.notDeleted,
        ...(search && {
          OR: [
            { name: { contains: search, mode: 'insensitive' } },
            { code: { contains: search, mode: 'insensitive' } },
            { symbol: { contains: search, mode: 'insensitive' } },
          ],
        }),
      },
      skip,
      take,
      orderBy: { code: 'asc' },
    });
  }

  count(search?: string) {
    return this.prisma.unitOfMeasure.count({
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
    return this.prisma.unitOfMeasure.findFirst({
      where: { id, ...this.notDeleted },
      include: {
        conversionsFrom: { include: { toUom: true } },
        conversionsTo: { include: { fromUom: true } },
      },
    });
  }

  findByCode(code: string) {
    return this.prisma.unitOfMeasure.findFirst({ where: { code, ...this.notDeleted } });
  }

  update(id: string, data: object, updatedBy?: string) {
    return this.prisma.unitOfMeasure.update({ where: { id }, data: { ...data, updatedBy } });
  }

  softDelete(id: string, updatedBy?: string) {
    return this.prisma.unitOfMeasure.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false, updatedBy },
    });
  }

  createConversion(data: {
    fromUomId: string;
    toUomId: string;
    factor: number;
    createdBy?: string;
  }) {
    return this.prisma.uomConversion.create({ data });
  }

  findConversions(uomId: string) {
    return this.prisma.uomConversion.findMany({
      where: { OR: [{ fromUomId: uomId }, { toUomId: uomId }] },
      include: { fromUom: true, toUom: true },
    });
  }

  findAllConversions() {
    return this.prisma.uomConversion.findMany({
      include: { fromUom: true, toUom: true },
      orderBy: { createdAt: 'asc' },
    });
  }
}
