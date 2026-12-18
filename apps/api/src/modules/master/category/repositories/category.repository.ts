import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../common/prisma/prisma.service';

@Injectable()
export class CategoryRepository {
  constructor(private readonly prisma: PrismaService) {}

  private notDeleted = { deletedAt: null };

  create(data: {
    industryId: string;
    parentId?: string;
    code: string;
    name: string;
    description?: string;
    level: number;
    isActive?: boolean;
    createdBy?: string;
  }) {
    return this.prisma.category.create({
      data,
      include: { industry: { select: { id: true, code: true, name: true } }, parent: true },
    });
  }

  findMany(
    skip: number,
    take: number,
    search?: string,
    parentId?: string | null,
    industryId?: string,
  ) {
    return this.prisma.category.findMany({
      where: this.buildWhere(search, parentId, industryId),
      include: {
        industry: { select: { id: true, code: true, name: true } },
        parent: true,
      },
      skip,
      take,
      orderBy: [{ level: 'asc' }, { name: 'asc' }],
    });
  }

  findAllFlat(search?: string, industryId?: string) {
    return this.prisma.category.findMany({
      where: {
        ...this.buildWhere(search, undefined, industryId),
        isActive: true,
      },
      include: { industry: { select: { id: true, code: true, name: true } } },
      orderBy: [{ level: 'asc' }, { name: 'asc' }],
    });
  }

  count(search?: string, parentId?: string | null, industryId?: string) {
    return this.prisma.category.count({
      where: this.buildWhere(search, parentId, industryId),
    });
  }

  findById(id: string) {
    return this.prisma.category.findFirst({
      where: { id, ...this.notDeleted },
      include: {
        industry: { select: { id: true, code: true, name: true } },
        parent: true,
        children: { where: this.notDeleted },
      },
    });
  }

  findByCode(industryId: string, code: string) {
    return this.prisma.category.findFirst({
      where: { industryId, code, ...this.notDeleted },
    });
  }

  findIndustryByCode(code: string) {
    return this.prisma.industry.findFirst({
      where: { code, deletedAt: null },
    });
  }

  update(id: string, data: object, updatedBy?: string) {
    return this.prisma.category.update({ where: { id }, data: { ...data, updatedBy } });
  }

  softDelete(id: string, updatedBy?: string) {
    return this.prisma.category.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false, updatedBy },
    });
  }

  countChildren(parentId: string) {
    return this.prisma.category.count({ where: { parentId, ...this.notDeleted } });
  }

  findAttributeFieldsByCategoryId(categoryId: string) {
    return this.prisma.categoryAttributeField.findMany({
      where: { categoryId, status: 'ACTIVE' },
      orderBy: { sortOrder: 'asc' },
    });
  }

  findAttributeFieldById(id: string) {
    return this.prisma.categoryAttributeField.findFirst({
      where: { id, status: 'ACTIVE' },
    });
  }

  findAttributeFieldByCode(categoryId: string, code: string) {
    return this.prisma.categoryAttributeField.findFirst({
      where: { categoryId, code, status: 'ACTIVE' },
    });
  }

  createAttributeField(data: {
    categoryId: string;
    code: string;
    name: string;
    fieldType: string;
    options?: string[] | null;
    isRequired?: boolean;
    sortOrder?: number;
  }) {
    return this.prisma.categoryAttributeField.create({
      data: {
        categoryId: data.categoryId,
        code: data.code,
        name: data.name,
        fieldType: data.fieldType as never,
        options: data.options ?? undefined,
        isRequired: data.isRequired ?? false,
        sortOrder: data.sortOrder ?? 0,
      },
    });
  }

  updateAttributeField(
    id: string,
    data: {
      name?: string;
      fieldType?: string;
      options?: string[] | null;
      isRequired?: boolean;
      sortOrder?: number;
    },
  ) {
    return this.prisma.categoryAttributeField.update({
      where: { id },
      data: {
        ...(data.name != null ? { name: data.name } : {}),
        ...(data.fieldType != null ? { fieldType: data.fieldType as never } : {}),
        ...(data.options !== undefined
          ? {
              options:
                data.options === null
                  ? undefined
                  : (data.options as unknown as object),
            }
          : {}),
        ...(data.isRequired != null ? { isRequired: data.isRequired } : {}),
        ...(data.sortOrder != null ? { sortOrder: data.sortOrder } : {}),
      },
    });
  }

  softDeleteAttributeField(id: string) {
    return this.prisma.categoryAttributeField.update({
      where: { id },
      data: { status: 'INACTIVE' },
    });
  }

  findByIdWithParent(id: string) {
    return this.prisma.category.findFirst({
      where: { id, ...this.notDeleted },
      include: { parent: true },
    });
  }

  private buildWhere(search?: string, parentId?: string | null, industryId?: string) {
    return {
      ...this.notDeleted,
      ...(industryId && { industryId }),
      ...(parentId !== undefined && { parentId }),
      ...(search && {
        OR: [
          { name: { contains: search, mode: 'insensitive' as const } },
          { code: { contains: search, mode: 'insensitive' as const } },
        ],
      }),
    };
  }
}
