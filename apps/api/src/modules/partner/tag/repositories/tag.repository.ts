import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../common/prisma/prisma.service';

@Injectable()
export class TagRepository {
  constructor(private readonly prisma: PrismaService) {}

  private notDeleted = { deletedAt: null };

  create(data: { tenantId: string; name: string; createdBy?: string }) {
    return this.prisma.businessPartnerTag.create({ data });
  }

  findMany(tenantId: string) {
    return this.prisma.businessPartnerTag.findMany({
      where: { tenantId, ...this.notDeleted },
      orderBy: { name: 'asc' },
    });
  }

  findById(id: string, tenantId: string) {
    return this.prisma.businessPartnerTag.findFirst({
      where: { id, tenantId, ...this.notDeleted },
    });
  }

  softDelete(id: string) {
    return this.prisma.businessPartnerTag.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }
}
