import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { parsePagination } from '@gumasta/common';
import { GstRepository } from './repositories/gst.repository';
import { CreateGstRateDto, UpdateGstRateDto } from './dto/gst.dto';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

@Injectable()
export class GstService {
  constructor(private readonly gstRepository: GstRepository) {}

  async create(dto: CreateGstRateDto, createdBy?: string) {
    const code = dto.code.toUpperCase();
    const existing = await this.gstRepository.findByCode(code);
    if (existing) throw new ConflictException('GST rate code already exists');

    return this.gstRepository.create({
      code,
      percentage: dto.percentage,
      description: dto.description,
      isActive: dto.isActive ?? true,
      createdBy,
    });
  }

  async findAll(query: PaginationQueryDto) {
    const { page, limit, skip } = parsePagination(query.page, query.limit);
    const [data, total] = await Promise.all([
      this.gstRepository.findMany(skip, limit, query.search),
      this.gstRepository.count(query.search),
    ]);
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async findOne(id: string) {
    const rate = await this.gstRepository.findById(id);
    if (!rate) throw new NotFoundException('GST rate not found');
    return rate;
  }

  async update(id: string, dto: UpdateGstRateDto, updatedBy?: string) {
    await this.findOne(id);
    return this.gstRepository.update(id, dto, updatedBy);
  }

  async remove(id: string, updatedBy?: string) {
    await this.findOne(id);
    return this.gstRepository.softDelete(id, updatedBy);
  }
}
