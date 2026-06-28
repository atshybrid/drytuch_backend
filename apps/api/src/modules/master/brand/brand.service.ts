import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { parsePagination } from '@gumasta/common';
import { BrandRepository } from './repositories/brand.repository';
import { CreateBrandDto, UpdateBrandDto } from './dto/brand.dto';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

@Injectable()
export class BrandService {
  constructor(private readonly brandRepository: BrandRepository) {}

  async create(dto: CreateBrandDto, createdBy?: string) {
    const existing = await this.brandRepository.findByCode(dto.code.toUpperCase());
    if (existing) throw new ConflictException('Brand code already exists');

    return this.brandRepository.create({
      code: dto.code.toUpperCase(),
      name: dto.name,
      description: dto.description,
      isActive: dto.isActive ?? true,
      createdBy,
    });
  }

  async findAll(query: PaginationQueryDto) {
    const { page, limit, skip } = parsePagination(query.page, query.limit);
    const [data, total] = await Promise.all([
      this.brandRepository.findMany(skip, limit, query.search),
      this.brandRepository.count(query.search),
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
}
