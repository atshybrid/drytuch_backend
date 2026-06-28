import { Injectable } from '@nestjs/common';
import { Prisma, IndustryFieldType } from '@gumasta/database';
import { PrismaService } from '../../../common/prisma/prisma.service';

@Injectable()
export class IndustryRepository {
  constructor(private readonly prisma: PrismaService) {}

  private notDeleted = { deletedAt: null };

  createIndustry(data: {
    name: string;
    code: string;
    description?: string;
    createdBy?: string;
  }) {
    return this.prisma.industry.create({ data });
  }

  findIndustries(skip: number, take: number, search?: string) {
    return this.prisma.industry.findMany({
      where: {
        ...this.notDeleted,
        ...(search && {
          OR: [
            { name: { contains: search, mode: 'insensitive' } },
            { code: { contains: search, mode: 'insensitive' } },
          ],
        }),
      },
      include: {
        industryFields: { where: this.notDeleted, orderBy: { sortOrder: 'asc' } },
        industryModules: { where: this.notDeleted },
        _count: { select: { tenants: true } },
      },
      skip,
      take,
      orderBy: { name: 'asc' },
    });
  }

  countIndustries(search?: string) {
    return this.prisma.industry.count({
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

  findIndustryById(id: string) {
    return this.prisma.industry.findFirst({
      where: { id, ...this.notDeleted },
      include: {
        industryFields: { where: this.notDeleted, orderBy: { sortOrder: 'asc' } },
        industryModules: { where: this.notDeleted },
      },
    });
  }

  findIndustryByCode(code: string) {
    return this.prisma.industry.findFirst({
      where: { code, ...this.notDeleted },
      include: {
        industryFields: { where: this.notDeleted, orderBy: { sortOrder: 'asc' } },
        industryModules: { where: this.notDeleted },
      },
    });
  }

  updateIndustry(id: string, data: object, updatedBy?: string) {
    return this.prisma.industry.update({
      where: { id },
      data: { ...data, updatedBy },
    });
  }

  softDeleteIndustry(id: string, updatedBy?: string) {
    return this.prisma.industry.update({
      where: { id },
      data: { deletedAt: new Date(), updatedBy },
    });
  }

  // Industry Fields
  createIndustryField(data: {
    industryId: string;
    name: string;
    code: string;
    fieldType: IndustryFieldType;
    options?: Prisma.InputJsonValue;
    isRequired?: boolean;
    sortOrder?: number;
    createdBy?: string;
  }) {
    return this.prisma.industryField.create({ data });
  }

  updateIndustryField(id: string, data: object, updatedBy?: string) {
    return this.prisma.industryField.update({
      where: { id },
      data: { ...data, updatedBy },
    });
  }

  softDeleteIndustryField(id: string, updatedBy?: string) {
    return this.prisma.industryField.update({
      where: { id },
      data: { deletedAt: new Date(), updatedBy },
    });
  }

  // Industry Modules
  upsertIndustryModule(data: {
    industryId: string;
    moduleCode: string;
    isEnabled?: boolean;
    config?: Prisma.InputJsonValue;
    createdBy?: string;
  }) {
    return this.prisma.industryModule.upsert({
      where: {
        industryId_moduleCode: {
          industryId: data.industryId,
          moduleCode: data.moduleCode,
        },
      },
      update: {
        isEnabled: data.isEnabled,
        config: data.config,
      },
      create: {
        industryId: data.industryId,
        moduleCode: data.moduleCode,
        isEnabled: data.isEnabled ?? true,
        config: data.config,
        createdBy: data.createdBy,
      },
    });
  }
}
