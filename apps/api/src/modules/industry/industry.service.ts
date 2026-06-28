import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@gumasta/database';
import { parsePagination } from '@gumasta/common';
import { IndustryRepository } from './repositories/industry.repository';
import {
  CreateIndustryDto,
  UpdateIndustryDto,
  CreateIndustryFieldDto,
  UpsertIndustryModuleDto,
  IndustryPaginationDto,
} from './dto/industry.dto';

@Injectable()
export class IndustryService {
  constructor(private readonly industryRepository: IndustryRepository) {}

  async create(dto: CreateIndustryDto, createdBy?: string) {
    return this.industryRepository.createIndustry({ ...dto, createdBy });
  }

  async findAll(query: IndustryPaginationDto) {
    const { page, limit, skip } = parsePagination(query.page, query.limit);
    const [data, total] = await Promise.all([
      this.industryRepository.findIndustries(skip, limit, query.search),
      this.industryRepository.countIndustries(query.search),
    ]);
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async findOne(id: string) {
    const industry = await this.industryRepository.findIndustryById(id);
    if (!industry) throw new NotFoundException('Industry not found');
    return industry;
  }

  async findByCode(code: string) {
    const industry = await this.industryRepository.findIndustryByCode(code);
    if (!industry) throw new NotFoundException('Industry not found');
    return industry;
  }

  async update(id: string, dto: UpdateIndustryDto, updatedBy?: string) {
    await this.findOne(id);
    return this.industryRepository.updateIndustry(id, dto, updatedBy);
  }

  async remove(id: string, updatedBy?: string) {
    await this.findOne(id);
    return this.industryRepository.softDeleteIndustry(id, updatedBy);
  }

  async addField(industryId: string, dto: CreateIndustryFieldDto, createdBy?: string) {
    await this.findOne(industryId);
    return this.industryRepository.createIndustryField({
      industryId,
      name: dto.name,
      code: dto.code,
      fieldType: dto.fieldType,
      options: dto.options as Prisma.InputJsonValue | undefined,
      isRequired: dto.isRequired,
      sortOrder: dto.sortOrder,
      createdBy,
    });
  }

  async updateField(fieldId: string, dto: Partial<CreateIndustryFieldDto>, updatedBy?: string) {
    return this.industryRepository.updateIndustryField(fieldId, dto, updatedBy);
  }

  async removeField(fieldId: string, updatedBy?: string) {
    return this.industryRepository.softDeleteIndustryField(fieldId, updatedBy);
  }

  async upsertModule(industryId: string, dto: UpsertIndustryModuleDto, createdBy?: string) {
    await this.findOne(industryId);
    return this.industryRepository.upsertIndustryModule({
      industryId,
      moduleCode: dto.moduleCode,
      isEnabled: dto.isEnabled,
      config: dto.config as Prisma.InputJsonValue | undefined,
      createdBy,
    });
  }
}
