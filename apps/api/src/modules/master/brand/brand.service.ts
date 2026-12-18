import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { parsePagination } from '@gumasta/common';
import { BrandRepository } from './repositories/brand.repository';
import { CreateBrandDto, UpdateBrandDto, BrandQueryDto } from './dto/brand.dto';
import { PrismaService } from '../../../common/prisma/prisma.service';

@Injectable()
export class BrandService {
  constructor(
    private readonly brandRepository: BrandRepository,
    private readonly prisma: PrismaService,
  ) {}

  async create(dto: CreateBrandDto, createdBy?: string) {
    const existing = await this.brandRepository.findByCode(dto.code.toUpperCase());
    if (existing) throw new ConflictException('Brand code already exists');

    const brand = await this.brandRepository.create({
      code: dto.code.toUpperCase(),
      name: dto.name,
      description: dto.description,
      isActive: dto.isActive ?? true,
      createdBy,
    });

    if (dto.industryId) {
      await this.brandRepository.linkIndustry(brand.id, dto.industryId, createdBy);
    }

    return this.brandRepository.findById(brand.id);
  }

  async findAll(query: BrandQueryDto) {
    const { page, limit, skip } = parsePagination(query.page, query.limit);
    const [data, total] = await Promise.all([
      this.brandRepository.findMany(skip, limit, query.search, query.industryCode),
      this.brandRepository.count(query.search, query.industryCode),
    ]);
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async findOne(id: string) {
    const brand = await this.brandRepository.findById(id);
    if (!brand) throw new NotFoundException('Brand not found');
    return brand;
  }

  async update(id: string, dto: UpdateBrandDto, updatedBy?: string) {
    await this.findOne(id);
    return this.brandRepository.update(id, dto, updatedBy);
  }

  async remove(id: string, updatedBy?: string) {
    await this.findOne(id);
    return this.brandRepository.softDelete(id, updatedBy);
  }

  async linkToIndustry(brandId: string, industryId: string, createdBy?: string) {
    await this.findOne(brandId);
    const industry = await this.prisma.industry.findFirst({
      where: { id: industryId, deletedAt: null },
    });
    if (!industry) throw new NotFoundException('Industry not found');
    await this.brandRepository.linkIndustry(brandId, industryId, createdBy);
    return this.findOne(brandId);
  }

  async unlinkFromIndustry(brandId: string, industryId: string) {
    await this.findOne(brandId);
    await this.brandRepository.unlinkIndustry(brandId, industryId);
    return this.findOne(brandId);
  }
}
