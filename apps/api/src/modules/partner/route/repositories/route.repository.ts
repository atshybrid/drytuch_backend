import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../common/prisma/prisma.service';

@Injectable()
export class RouteRepository {
  constructor(private readonly prisma: PrismaService) {}

  private notDeleted = { deletedAt: null };

  create(data: {
    tenantId: string;
    code: string;
    name: string;
    stateId: string;
    districtId: string;
    mandalId?: string;
    assignedSalesmanId?: string;
    isActive?: boolean;
    createdBy?: string;
  }) {
    return this.prisma.route.create({
      data,
      include: { state: true, district: true, mandal: true },
    });
  }

  findMany(tenantId: string, search?: string, districtId?: string) {
    return this.prisma.route.findMany({
      where: {
        tenantId,
        ...this.notDeleted,
        ...(districtId && { districtId }),
        ...(search && {
          OR: [
            { name: { contains: search, mode: 'insensitive' } },
            { code: { contains: search, mode: 'insensitive' } },
          ],
        }),
      },
      include: { state: true, district: true, mandal: true },
      orderBy: { name: 'asc' },
    });
  }

  findById(id: string, tenantId: string) {
    return this.prisma.route.findFirst({
      where: { id, tenantId, ...this.notDeleted },
      include: { state: true, district: true, mandal: true },
    });
  }

  update(id: string, data: object, updatedBy?: string) {
    return this.prisma.route.update({
      where: { id },
      data: { ...data, updatedBy },
      include: { state: true, district: true, mandal: true },
    });
  }

  softDelete(id: string, updatedBy?: string) {
    return this.prisma.route.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false, updatedBy },
    });
  }
}
