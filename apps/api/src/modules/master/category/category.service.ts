import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { UserType } from '@gumasta/database';
import { buildCategoryTree, parsePagination } from '@gumasta/common';
import { AuthenticatedUser } from '@gumasta/types';
import { CategoryRepository } from './repositories/category.repository';
import {
  CreateCategoryDto,
  UpdateCategoryDto,
  CategoryQueryDto,
  CreateCategoryAttributeFieldDto,
  UpdateCategoryAttributeFieldDto,
} from './dto/category.dto';

@Injectable()
export class CategoryService {
  constructor(private readonly categoryRepository: CategoryRepository) {}

  async create(dto: CreateCategoryDto, user: AuthenticatedUser) {
    const industryId = await this.resolveIndustryId(dto.industryId, user);
    const code = dto.code.toUpperCase();
    const existing = await this.categoryRepository.findByCode(industryId, code);
    if (existing) throw new ConflictException('Category code already exists for this industry');

    let level = 0;
    if (dto.parentId) {
      const parent = await this.categoryRepository.findById(dto.parentId);
      if (!parent) throw new NotFoundException('Parent category not found');
      if (parent.industryId !== industryId) {
        throw new BadRequestException('Parent category must belong to the same industry');
      }
      level = parent.level + 1;
    }

    return this.categoryRepository.create({
      industryId,
      parentId: dto.parentId,
      code,
      name: dto.name,
      description: dto.description,
      level,
      isActive: dto.isActive ?? true,
      createdBy: user.id,
    });
  }

  async findAll(query: CategoryQueryDto, user: AuthenticatedUser) {
    const industryId = await this.resolveIndustryFilter(query.industryCode, user);
    const { page, limit, skip } = parsePagination(query.page, query.limit);
    const parentFilter = query.parentId === 'root' ? null : query.parentId;
    const [data, total] = await Promise.all([
      this.categoryRepository.findMany(skip, limit, query.search, parentFilter, industryId),
      this.categoryRepository.count(query.search, parentFilter, industryId),
    ]);
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async findTree(search: string | undefined, industryCode: string | undefined, user: AuthenticatedUser) {
    const industryId = await this.resolveIndustryFilter(industryCode, user);
    const flat = await this.categoryRepository.findAllFlat(search, industryId);
    return buildCategoryTree(flat);
  }

  async findOne(id: string) {
    const category = await this.categoryRepository.findById(id);
    if (!category) throw new NotFoundException('Category not found');
    return category;
  }

  async findAttributeFields(categoryId: string) {
    let current = await this.categoryRepository.findByIdWithParent(categoryId);
    if (!current) throw new NotFoundException('Category not found');

    while (current) {
      const fields = await this.categoryRepository.findAttributeFieldsByCategoryId(current.id);
      if (fields.length) {
        return {
          categoryId: current.id,
          categoryCode: current.code,
          categoryName: current.name,
          inheritedFromParent: current.id !== categoryId,
          fields: fields.map((f: (typeof fields)[number]) => ({
            id: f.id,
            code: f.code,
            name: f.name,
            fieldType: f.fieldType,
            isRequired: f.isRequired,
            options: f.options,
            sortOrder: f.sortOrder,
          })),
        };
      }
      if (!current.parentId) break;
      current = await this.categoryRepository.findByIdWithParent(current.parentId);
      if (!current) break;
    }

    return {
      categoryId,
      categoryCode: null,
      categoryName: null,
      inheritedFromParent: false,
      fields: [],
    };
  }

  async listOwnAttributeFields(categoryId: string) {
    await this.findOne(categoryId);
    const fields = await this.categoryRepository.findAttributeFieldsByCategoryId(categoryId);
    return {
      categoryId,
      fields: fields.map((f) => ({
        id: f.id,
        code: f.code,
        name: f.name,
        fieldType: f.fieldType,
        isRequired: f.isRequired,
        options: f.options,
        sortOrder: f.sortOrder,
      })),
    };
  }

  async createAttributeField(categoryId: string, dto: CreateCategoryAttributeFieldDto) {
    await this.findOne(categoryId);
    const code = dto.code.trim();
    const existing = await this.categoryRepository.findAttributeFieldByCode(categoryId, code);
    if (existing) {
      throw new ConflictException(`Attribute field code "${code}" already exists on this category`);
    }
    return this.categoryRepository.createAttributeField({
      categoryId,
      code,
      name: dto.name.trim(),
      fieldType: dto.fieldType,
      options: dto.options ?? null,
      isRequired: dto.isRequired ?? false,
      sortOrder: dto.sortOrder ?? 0,
    });
  }

  async updateAttributeField(fieldId: string, dto: UpdateCategoryAttributeFieldDto) {
    const field = await this.categoryRepository.findAttributeFieldById(fieldId);
    if (!field) throw new NotFoundException('Attribute field not found');
    return this.categoryRepository.updateAttributeField(fieldId, {
      name: dto.name,
      fieldType: dto.fieldType,
      options: dto.options,
      isRequired: dto.isRequired,
      sortOrder: dto.sortOrder,
    });
  }

  async removeAttributeField(fieldId: string) {
    const field = await this.categoryRepository.findAttributeFieldById(fieldId);
    if (!field) throw new NotFoundException('Attribute field not found');
    return this.categoryRepository.softDeleteAttributeField(fieldId);
  }

  async update(id: string, dto: UpdateCategoryDto, updatedBy?: string) {
    await this.findOne(id);
    return this.categoryRepository.update(id, dto, updatedBy);
  }

  async remove(id: string, updatedBy?: string) {
    await this.findOne(id);
    const childCount = await this.categoryRepository.countChildren(id);
    if (childCount > 0) {
      throw new BadRequestException('Cannot delete category with child categories');
    }
    return this.categoryRepository.softDelete(id, updatedBy);
  }

  private async resolveIndustryFilter(
    industryCode: string | undefined,
    user: AuthenticatedUser,
  ): Promise<string | undefined> {
    if (industryCode) {
      const industry = await this.categoryRepository.findIndustryByCode(industryCode);
      if (!industry) throw new NotFoundException(`Industry ${industryCode} not found`);
      return industry.id;
    }
    if (user.userType === UserType.TENANT) {
      if (!user.industry?.id) {
        throw new BadRequestException('Tenant industry not found for category filter');
      }
      return user.industry.id;
    }
    return undefined;
  }

  private async resolveIndustryId(
    industryId: string | undefined,
    user: AuthenticatedUser,
  ): Promise<string> {
    if (industryId) return industryId;
    if (user.userType === UserType.TENANT && user.industry?.id) {
      return user.industry.id;
    }
    throw new BadRequestException('industryId is required for platform users');
  }
}
